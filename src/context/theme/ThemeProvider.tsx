import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

// useEffect fires after the browser paints; useLayoutEffect fires synchronously
// before it. The mount correction below must run before paint so it never
// visibly overrides what the pre-paint <head> script already applied to
// document.documentElement (SSR has no window, so fall back to useEffect there
// to avoid React's "useLayoutEffect does nothing on the server" warning).
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export type Theme = "auto" | "light" | "dark";

export interface ThemeContextType {
  theme: Theme;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = "theme";
const COOKIE_KEY = "ms-theme";

// Registrable parent domain so the theme cookie is shared across sibling
// subdomains (account.mirrorstack.ai + apps.mirrorstack.ai → .mirrorstack.ai,
// admin.acme.com + apps.acme.com → .acme.com). Strip the leftmost label; keep
// the cookie host-only for localhost, bare IPs, and single-label hosts (dev),
// where a Domain attribute is invalid or rejected.
export function parentDomain(
  host: string = window.location.hostname,
): string | undefined {
  if (host === "localhost" || /^[0-9.]+$/.test(host) || !host.includes(".")) {
    return undefined;
  }
  const parts = host.split(".");
  if (parts.length <= 2) return host; // apex, e.g. mirrorstack.ai
  return parts.slice(1).join("."); // apps.mirrorstack.ai → mirrorstack.ai
}

function setCookie(theme: Theme) {
  const domain = parentDomain();
  if (domain) {
    // Expire any legacy host-only cookie first so it cannot shadow the shared,
    // parent-domain cookie in document.cookie reads.
    document.cookie = `${COOKIE_KEY}=; path=/; max-age=0; SameSite=Lax`;
  }
  const domainAttr = domain ? `; Domain=${domain}` : "";
  document.cookie = `${COOKIE_KEY}=${theme}; path=/; max-age=31536000; SameSite=Lax${domainAttr}`;
}

function getCookie(): string | null {
  return document.cookie.match(new RegExp(`(?:^|; )${COOKIE_KEY}=(\\w+)`))?.[1] ?? null;
}

// A browser that blocks storage (blocked site data, sandboxed frame) THROWS on
// access. The theme then lives in memory only; it must never take the page down.
function readStored(): string | null {
  try {
    return getCookie() ?? localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function persist(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Blocked or full. The cookie below is still tried.
  }
  try {
    setCookie(theme);
  } catch {
    // Blocked. The theme lasts as long as the page does.
  }
}

function getMediaDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyClass(resolved: "light" | "dark") {
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

function resolve(theme: Theme): "light" | "dark" {
  if (theme === "auto") return getMediaDark() ? "dark" : "light";
  return theme;
}

function normalize(raw: string | null | undefined): Theme {
  if (raw === "system") return "auto";
  if (raw === "light" || raw === "dark" || raw === "auto") return raw;
  return "auto";
}

export interface ThemeProviderProps {
  children: ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>("auto");
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light");
  // The choice for this page, for when storage cannot be read back.
  const themeRef = useRef<Theme>("auto");

  const setTheme = useCallback((next: Theme) => {
    themeRef.current = next;
    setThemeState(next);
    persist(next);
    const resolved = resolve(next);
    setResolvedTheme(resolved);
    applyClass(resolved);
  }, []);

  useIsomorphicLayoutEffect(() => {
    const stored = normalize(readStored());
    themeRef.current = stored;
    setThemeState(stored);
    persist(stored);
    const resolved = resolve(stored);
    setResolvedTheme(resolved);
    applyClass(resolved);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(STORAGE_KEY);
      } catch {
        // Blocked: fall through to the in-memory choice.
      }
      if (normalize(saved ?? themeRef.current) === "auto") {
        const resolved = mq.matches ? "dark" : "light";
        setResolvedTheme(resolved);
        applyClass(resolved);
      }
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
