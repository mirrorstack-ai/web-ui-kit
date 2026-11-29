/** Pure helpers behind VideoPlayer: kept free of React and the DOM so they test without either. */

/** The speed menu's steps, and what Shift+< / Shift+> walk through. */
export const VIDEO_PLAYER_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export const SKIP_SEC = 10;
export const ARROW_SEC = 5;
export const VOLUME_STEP = 0.05;

export type HotkeyAction =
  | { type: "toggle" }
  | { type: "seek"; delta: number }
  | { type: "seekTo"; fraction: number | "start" | "end" }
  | { type: "volume"; delta: number }
  | { type: "mute" }
  | { type: "fullscreen" }
  | { type: "captions" }
  | { type: "speed"; dir: 1 | -1 };

/** What a key does on the player; `null` means the player leaves the key alone. */
export function hotkeyAction(key: string): HotkeyAction | null {
  switch (key) {
    case " ":
    case "k":
      return { type: "toggle" };
    case "ArrowLeft":
      return { type: "seek", delta: -ARROW_SEC };
    case "ArrowRight":
      return { type: "seek", delta: ARROW_SEC };
    case "j":
      return { type: "seek", delta: -SKIP_SEC };
    case "l":
      return { type: "seek", delta: SKIP_SEC };
    case "ArrowUp":
      return { type: "volume", delta: VOLUME_STEP };
    case "ArrowDown":
      return { type: "volume", delta: -VOLUME_STEP };
    case "Home":
      return { type: "seekTo", fraction: "start" };
    case "End":
      return { type: "seekTo", fraction: "end" };
    case "m":
      return { type: "mute" };
    case "f":
      return { type: "fullscreen" };
    case "c":
      return { type: "captions" };
    case "<":
      return { type: "speed", dir: -1 };
    case ">":
      return { type: "speed", dir: 1 };
    default:
      if (/^[0-9]$/.test(key)) return { type: "seekTo", fraction: Number(key) / 10 };
      return null;
  }
}

/** `1:05`, or `1:02:03` past an hour. Non-finite or negative input reads `0:00`. */
export function formatTime(sec: number): string {
  const s = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi);
}

/** `4K` from 2160 up, otherwise `<height>p`. */
export function formatQualityLabel(height: number): string {
  return height >= 2160 ? "4K" : `${height}p`;
}

/** The next speed a step lands on, clamped to the ends of the menu. An off-menu rate steps from normal. */
export function stepSpeed(rate: number, dir: 1 | -1): number {
  const speeds = VIDEO_PLAYER_SPEEDS as readonly number[];
  const i = speeds.indexOf(rate);
  return speeds[clamp((i === -1 ? 2 : i) + dir, 0, speeds.length - 1)];
}

/** Milliseconds until an attempt's `expiresAt` (ISO), or `null` when absent/unparseable. Negative = already expired. */
export function msUntilExpiry(expiresAt: string | undefined, now: number): number | null {
  if (!expiresAt) return null;
  const at = Date.parse(expiresAt);
  return Number.isNaN(at) ? null : at - now;
}

/** The section containing `sec`, or `undefined`. A start is inclusive, an end exclusive. */
export function sectionAt<T extends { startSec: number; endSec: number }>(
  sections: readonly T[],
  sec: number,
): T | undefined {
  return sections.find((s) => sec >= s.startSec && sec < s.endSec);
}

/**
 * Should the keyboard handler leave this key to another control? Space/Enter on a focused control
 * outside the stage (a button in the host's own markup) belongs to that control.
 */
export function keyOwnedElsewhere(target: EventTarget | null, stage: HTMLElement, key: string): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.closest) return false;
  const control = el.closest("button, a, input, select, textarea, [role='button'], [role='menuitem']");
  if (control && !stage.contains(control) && (key === " " || key === "Enter")) return true;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}
