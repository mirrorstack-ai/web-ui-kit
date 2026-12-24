import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type {
  AgentSidebarMessageFeedback,
  AgentMessageSegment,
} from "@/components/ui/agent/messages/AgentSidebarMessage";
import type {
  AgentSidebarMultiQuestionAnswer,
  AgentSidebarQuestion,
} from "@/components/ui/agent/asks/AgentSidebarMultiQuestion";
import type { AgentSidebarPlanStep } from "@/components/ui/agent/plans/AgentSidebarPlanCard";
import type { AgentToolCall } from "@/components/ui/agent/messages/AgentSidebarToolCall";
import type { AgentSidebarInputModel } from "@/components/ui/agent/sidebar/AgentSidebarInput";
import type {
  AgentApiMessage,
  AgentAskEvent,
  AgentAskQuestion,
  AgentChatClient,
  AgentConversation,
  AgentDoneMeta,
  AgentMessageMeta,
  AgentModelsResponse,
  AgentPlanEvent,
  AgentStreamHandlers,
  AgentToolEventStatus,
  AgentToolMessageMeta,
} from "./client";
import {
  groupConversationsByRecency,
  type ConversationHistoryGroup,
  type RecencyLabels,
} from "./history";
import { KNOWN_AGENT_CODES, clampRetryAfterSeconds } from "./errorMessages";

/** Sidebar-renderable chat message — assignable to the kit's
 *  AgentSidebarMessage union (text bubbles + tool-call rows). */
export type AgentChatMessage =
  | { id: string; role: "user"; content: string }
  | {
      id: string;
      role: "agent";
      content: string;
      /** Ordered text/tool segments captured during streaming so tool calls
       *  render interleaved with the response text (text → tool → more text)
       *  instead of hoisted above the reply. `content` mirrors the text runs
       *  for copy/replay. Absent on replayed rows (the server stores one text
       *  blob; their tool calls are separate `role:"tool"` messages). */
      segments?: AgentMessageSegment[];
      streaming?: boolean;
      feedback?: AgentSidebarMessageFeedback;
    }
  | { id: string; role: "tool"; tool: AgentToolCall }
  | {
      id: string; role: "agent"; kind: "multi-question"; askId: string; title: string;
      /** React key, fixed for the card's life: `id` changes when `done` assigns the stored row,
       *  and a key that follows it would remount the card and drop typed text. */
      clientKey: string;
      description?: string; questions: AgentSidebarQuestion[]; status: "pending" | "submitted";
      /** The user's answers, shown read-only once submitted. */
      answers?: Record<string, AgentSidebarMultiQuestionAnswer>;
    }
  | {
      id: string; role: "agent"; kind: "plan"; planId: string; version: number; hash?: string; state: string;
      confirmPath: string; steps: AgentSidebarPlanStep[];
    };

type AgentTextMessage = Extract<AgentChatMessage, { role: "agent"; content: string }>;
type AgentAskMessage = Extract<AgentChatMessage, { kind: "multi-question" }>;

/** A plain agent bubble — not an ask or plan card. */
const isAgentText = (m: AgentChatMessage): m is AgentTextMessage =>
  m.role === "agent" && !("kind" in m);

/** Localizable strings the hook bakes into derived data. EN defaults. */
export interface UseAgentChatLabels {
  /** Bucket labels for the history dropdown's recency groups. */
  history?: Partial<RecencyLabels>;
  /** Hint on a disabled entry in the model picker. */
  modelDisabledHint?: string;
  /** What the picker's prices mean. Default "per 1M tokens, fee included". */
  modelPriceUnit?: string;
}

export interface UseAgentChatOptions {
  /** Conversation scope: app UUID, or null for account-level chats. */
  appId: string | null;
  /**
   * Reset key — when it changes, the thread, queue scope, and model pick
   * reset. Hosts whose route segment may lag behind the resolved appId
   * (slug → UUID) should pass the ROUTE ref so the resolution settling
   * doesn't wipe an active thread. Defaults to `appId`.
   */
  scopeKey?: string | null;
  /**
   * Resolve the scope right before a send. Defaults to `() => appId`;
   * hosts that route by slug can override to resolve slug → UUID on a cold
   * send before their app query settles, so the conversation can't be
   * misfiled as account-scoped.
   */
  resolveScope?: () => Promise<string | null>;
  /** Gate all fetching (e.g. on the session being ready). Default true. */
  enabled?: boolean;
  labels?: UseAgentChatLabels;
  /**
   * Host confirm for one plan step (decision X1: the model never writes; the host runs the
   * confirm / passkey step-up). The hook never marks a step approved itself: it calls this and
   * shows the step as approved only after the returned promise resolves, and only while the card
   * still holds the plan version that was confirmed (`version` + `hash` say which one the user saw,
   * so the host binds its confirm to it). Absent (PROPOSED):
   * `approvePlanStep` is undefined and the card renders no approve control.
   */
  confirmPlanStep?: (planId: string, stepId: string, version: number, hash: string | undefined) => Promise<void>;
}

/** Structured detail behind the last failed send/load's `error` code. The
 *  server fields (api-client-shared#90) are read structurally — web-ui-kit
 *  does not import that package, see client.ts. The server's free-text
 *  message is deliberately NOT exposed: render from `code` through
 *  `agentErrorMessage` / `AgentErrorNotice` (per-locale copy). `status` and
 *  `retryAfterSeconds` are absent for client-made codes and for mid-stream
 *  SSE errors (the wire frame carries neither). */
export interface AgentChatErrorInfo {
  code: string;
  /** HTTP status of the refused request, when known. */
  status?: number;
  /** Seconds to wait before retrying; finite, > 0, capped at 24 h. */
  retryAfterSeconds?: number;
}

export interface UseAgentChatResult {
  messages: AgentChatMessage[];
  /** Error code of the last failed send/load, null when healthy. */
  error: string | null;
  /** Full detail behind `error` — same code, plus server message and wait
   *  time when the server sent them. Null exactly when `error` is null. */
  errorInfo: AgentChatErrorInfo | null;
  send: (message: string) => void;
  /** Thumbs up/down on an agent reply — optimistic, rolls back on failure.
   *  null clears the rating (the kit sends null on re-clicking the active
   *  thumb). */
  rateMessage: (messageId: string, rating: AgentSidebarMessageFeedback) => void;
  /** Redo an agent reply in place: the old bubble becomes the streaming
   *  placeholder for the fresh answer. */
  rerunMessage: (messageId: string) => void;
  /** Date-grouped past conversations for the header history dropdown. */
  history: ConversationHistoryGroup[] | undefined;
  selectConversation: (id: string) => void;
  /** Retitle a past conversation — optimistic in history, rolls back on
   *  failure. Empty titles are ignored. */
  renameConversation: (id: string, title: string) => void;
  /** Permanently delete a past conversation — optimistic (the history row
   *  vanishes now), rolls back on failure. Clears the open thread when the
   *  deleted id is the active conversation. */
  deleteConversation: (id: string) => void;
  /** Roster for the input's model picker — undefined hides the picker
   *  (e.g. /v1/models not deployed yet). */
  models: AgentSidebarInputModel[] | undefined;
  /** The user's explicit pick, else the server default — undefined only
   *  while the roster is unknown. */
  selectedModelId: string | undefined;
  selectModel: (id: string) => void;
  /** Answer a pending question card: submitted at once, the turn continues, rolls back on a
   *  connect failure. A submitted card is ignored. */
  submitAsk: (messageId: string, answers: Record<string, AgentSidebarMultiQuestionAnswer>) => void;
  /** Approve a draft/edit_text plan step through the host's `confirmPlanStep`; the step turns
   *  approved only after it resolves, and stays as it was when it rejects. undefined when the host
   *  gave no `confirmPlanStep`: show no button. */
  approvePlanStep: ((messageId: string, stepId: string) => void) | undefined;
}

/** In-flight agent reply placeholder — swapped for the persisted message id
 *  on the SSE done event. */
const PENDING_ID = "__pending__";

const DEFAULT_HISTORY_LABELS: RecencyLabels = {
  today: "Today",
  yesterday: "Yesterday",
  thisWeek: "This week",
  earlier: "Earlier",
};
const DEFAULT_MODEL_DISABLED_HINT = "Currently unavailable";
const DEFAULT_MODEL_PRICE_UNIT = "per 1M tokens, fee included";

// $/MTok for the picker's detail column: integers bare ("$1/$5"),
// fractions at exactly two decimals ("$1.50/$9").
const formatPrice = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

// Drop tool segments still running when the stream died — they never resolve,
// and only resolved calls persist server-side, so leaving them would strand an
// eternal spinner inside the finalized reply.
function settleSegments(
  segments: AgentMessageSegment[] | undefined,
): AgentMessageSegment[] | undefined {
  if (!segments) return undefined;
  const kept = segments.filter(
    (s) => s.type !== "tool" || s.tool.status !== "started",
  );
  return kept.length > 0 ? kept : undefined;
}

// Settle a stale pending reply before appending new turns: keep whatever
// text/resolved tool calls already streamed in (finalized as a local message),
// drop it if nothing landed. Top-level `started` tool rows (replay/legacy
// shape) are dropped for the same reason.
function settlePending(list: AgentChatMessage[]): AgentChatMessage[] {
  return list.flatMap((m) => {
    if (m.role === "tool" && m.tool.status === "started") return [];
    if (m.id !== PENDING_ID) return [m];
    if (isAgentText(m)) {
      const segments = settleSegments(m.segments);
      if (m.content || segments) {
        return [
          {
            id: `local-${crypto.randomUUID()}`,
            role: "agent" as const,
            content: m.content,
            ...(segments ? { segments } : {}),
          },
        ];
      }
    }
    return [];
  });
}

// SSE tool frames name calls "<module_slug>__<tool>" (api-platform sseTool).
// Module slugs can't contain "__", so the first separator splits correctly
// even when the tool segment itself contains underscores.
function parseToolWireName(name: string): { moduleSlug: string; tool: string } {
  const i = name.indexOf("__");
  if (i === -1) return { moduleSlug: "", tool: name };
  return { moduleSlug: name.slice(0, i), tool: name.slice(i + 2) };
}

// Apply one tool lifecycle frame to the streaming reply's ordered segments,
// preserving stream order so tool calls render interleaved with the response
// text. "started" appends a running tool segment AFTER whatever text streamed
// so far; "done"/"error" resolve the OLDEST matching running segment in place
// (frames carry no call id — wire name + order is the join key). A resolution
// with no running counterpart (shouldn't happen, but the wire allows it) is
// appended as an already-resolved segment.
function applyToolToSegments(
  segments: AgentMessageSegment[],
  name: string,
  status: AgentToolEventStatus,
): AgentMessageSegment[] {
  const { moduleSlug, tool } = parseToolWireName(name);
  if (status !== "started") {
    const idx = segments.findIndex(
      (s) =>
        s.type === "tool" &&
        s.tool.status === "started" &&
        s.tool.moduleSlug === moduleSlug &&
        s.tool.tool === tool,
    );
    if (idx !== -1) {
      return segments.map((s, i) =>
        i === idx && s.type === "tool" ? { ...s, tool: { ...s.tool, status } } : s,
      );
    }
  }
  return [
    ...segments,
    {
      type: "tool",
      id: `tool-${crypto.randomUUID()}`,
      tool: { moduleSlug, tool, status },
    },
  ];
}

// Route a tool frame into the pending reply bubble's segments. Falls back to a
// no-op when the bubble has gone (e.g. settled by an error) — a stray frame
// must not resurrect a finished reply.
function applyToolEvent(
  list: AgentChatMessage[],
  name: string,
  status: AgentToolEventStatus,
): AgentChatMessage[] {
  return list.map((m) =>
    m.id === PENDING_ID && isAgentText(m)
      ? { ...m, segments: applyToolToSegments(m.segments ?? [], name, status) }
      : m,
  );
}

// Wire question -> the kit's question union. Choice questions the server sent
// without a style pick cards when any option has a description, else segmented.
function toSidebarQuestion(q: AgentAskQuestion): AgentSidebarQuestion {
  const base = { id: q.id, label: q.label, description: q.description };
  const str = typeof q.defaultValue === "string" ? q.defaultValue : undefined;
  if (q.type === "toggle") return { ...base, type: "toggle", defaultValue: q.defaultValue === true };
  if (q.type === "text") {
    return { ...base, type: "text", multiline: q.multiline, placeholder: q.placeholder, defaultValue: str };
  }
  const options = q.options ?? [];
  return {
    ...base, type: "choice", multiple: q.multiple, options,
    style: q.style ?? (options.some((o) => o.description) ? "cards" : "segmented"),
    defaultValue: Array.isArray(q.defaultValue) ? q.defaultValue : str,
  };
}

function askMessage(
  id: string,
  ask: AgentAskEvent,
  status: AgentAskMessage["status"],
  answers?: AgentAskMessage["answers"],
): AgentAskMessage {
  return {
    id, clientKey: `ask:${ask.ask_id}`, role: "agent", kind: "multi-question", askId: ask.ask_id, title: ask.title,
    description: ask.description, questions: ask.questions.map(toSidebarQuestion), status,
    ...(answers ? { answers } : {}),
  };
}

// An ask card streamed this turn carries this id until `done` names its row.
const ASK_PENDING_PREFIX = "__ask__:";
const isPendingAsk = (m: AgentChatMessage): m is AgentAskMessage =>
  "askId" in m && m.id.startsWith(ASK_PENDING_PREFIX);
// Cards land above the in-flight reply bubble so the bubble stays last.
function insertBeforePending(list: AgentChatMessage[], row: AgentChatMessage) {
  const i = list.findIndex((m) => m.id === PENDING_ID);
  return i === -1 ? [...list, row] : [...list.slice(0, i), row, ...list.slice(i)];
}

function planMessage(plan: AgentPlanEvent): AgentChatMessage {
  return {
    id: `plan:${plan.plan_id}`, role: "agent", kind: "plan", planId: plan.plan_id,
    version: plan.version, hash: plan.hash, state: plan.state, confirmPath: plan.confirm_path,
    steps: plan.steps.map(({ id, kind, title, category, state, targets }) => ({
      id, kind, title, category, state, ...(Array.isArray(targets) ? { targets } : {}),
    })),
  };
}

// A plan frame for a plan already on screen updates that row in place.
function applyPlanEvent(list: AgentChatMessage[], plan: AgentPlanEvent): AgentChatMessage[] {
  const row = planMessage(plan);
  return list.some((m) => m.id === row.id)
    ? list.map((m) => (m.id === row.id ? row : m))
    : insertBeforePending(list, row);
}

// Map one persisted replay row to its sidebar representation (or nothing).
function replayMessage(m: AgentApiMessage): AgentChatMessage[] {
  if (m.role === "user") return [{ id: m.id, role: "user", content: m.content }];
  if (m.role === "tool") {
    // Persisted rows are resolved calls only (content empty, meta carries
    // the call) — error text doubles as the status flag.
    const meta = (m.meta ?? undefined) as AgentToolMessageMeta | undefined;
    if (!meta?.module_slug || !meta.tool) return [];
    return [
      {
        id: m.id,
        role: "tool",
        tool: {
          moduleSlug: meta.module_slug,
          tool: meta.tool,
          status: meta.error ? "error" : "done",
          error: meta.error || undefined,
          durationMs: meta.duration_ms,
          args: meta.args,
          result: meta.result,
        },
      },
    ];
  }
  if (m.role !== "agent") return [];
  if (m.plan) {
    // Only a plan still awaiting confirmation is rebuilt (same row id as the live frame, so a
    // later frame updates it); a settled plan has nothing left to confirm here.
    const p = m.plan;
    if (p.state !== "proposed" || typeof p.plan_id !== "string" || !Array.isArray(p.steps)) return [];
    return [planMessage(p)];
  }
  if (m.ask) {
    // The card (title, questions) rides in meta.ask; `m.ask` carries id, status, answers.
    const card = (m.meta as { ask?: Partial<AgentAskEvent> } | undefined)?.ask;
    if (!card?.title || !Array.isArray(card.questions)) return [];
    const answered = m.ask.status === "answered";
    const ask = { ...(card as AgentAskEvent), ask_id: m.ask.ask_id };
    return [askMessage(m.id, ask, answered ? "submitted" : "pending", answered ? m.ask.answers : undefined)];
  }
  const meta = (m.meta ?? undefined) as AgentMessageMeta | undefined;
  // A rerun keeps the replaced reply server-side (stamped superseded_by) —
  // the open thread shows only the live answer.
  if (meta?.superseded_by) return [];
  return [{ id: m.id, role: "agent", content: m.content, feedback: meta?.feedback }];
}

// Append a text delta to the reply's ordered segments: extend the trailing
// text run, or open a new one when the last segment is a tool (so text after a
// tool call lands below it, not merged into the pre-tool prose).
function appendTextSegment(
  segments: AgentMessageSegment[] | undefined,
  text: string,
): AgentMessageSegment[] {
  const segs = segments ?? [];
  const last = segs[segs.length - 1];
  if (last?.type === "text") {
    return [...segs.slice(0, -1), { type: "text", text: last.text + text }];
  }
  return [...segs, { type: "text", text }];
}

// Read a rejected send/rerun/load's error fields structurally
// (api-client-shared#90 names: status, code, retryAfterSeconds — the kit
// doesn't import that package, see client.ts). The server `serverMessage` is
// never read (see AgentChatErrorInfo). A code is adopted only when it is a
// snake_case string AND the error carries a numeric HTTP `status` (a server
// answered) or the code is a known agent code. A Node/DOM code (ECONNRESET),
// a status-less client code ("network_error", "timeout") or a plain
// network/parse error falls back to the client-made code.
const SERVER_CODE = /^[a-z][a-z0-9_]{0,63}$/;
function readThrownErrorInfo(err: unknown, fallback = "send_failed"): AgentChatErrorInfo {
  if (err && typeof err === "object") {
    const e = err as { code?: unknown; status?: unknown; retryAfterSeconds?: unknown };
    if (
      typeof e.code === "string" &&
      SERVER_CODE.test(e.code) &&
      (typeof e.status === "number" || KNOWN_AGENT_CODES.has(e.code))
    ) {
      const wait = clampRetryAfterSeconds(e.retryAfterSeconds);
      return {
        code: e.code,
        ...(typeof e.status === "number" ? { status: e.status } : {}),
        ...(wait !== undefined ? { retryAfterSeconds: wait } : {}),
      };
    }
  }
  return { code: fallback };
}

// Build the four SSE handlers shared by send and rerunMessage. Both paths
// push deltas into the PENDING_ID bubble (as ordered segments + flat content),
// interleave tool rows, swap the bubble for the persisted id on done, and
// settle+error on failure.
function makeStreamHandlers(
  setMessages: Dispatch<SetStateAction<AgentChatMessage[]>>,
  setError: Dispatch<SetStateAction<string | null>>,
  setErrorInfo: Dispatch<SetStateAction<AgentChatErrorInfo | null>>,
): AgentStreamHandlers {
  return {
    onDelta: (text) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.id === PENDING_ID && isAgentText(m)
            ? {
                ...m,
                content: m.content + text,
                segments: appendTextSegment(m.segments, text),
              }
            : m,
        ),
      ),
    onTool: (name, status) => setMessages((prev) => applyToolEvent(prev, name, status)),
    onAsk: (ask) =>
      setMessages((prev) =>
        insertBeforePending(prev, askMessage(`${ASK_PENDING_PREFIX}${ask.ask_id}`, ask, "pending")),
      ),
    onPlan: (plan) => setMessages((prev) => applyPlanEvent(prev, plan)),
    onDone: (messageId, meta) =>
      setMessages((prev) => {
        // A turn that streamed ask cards ends with `done`: EVERY card leaves the pending id (a
        // left-over prefix would be taken by the next turn's done). A card takes its own stored
        // row from meta.ask_message_ids; else the one the turn ended on takes `message_id` and
        // an earlier one a local id. The reply bubble keeps only text that really streamed.
        const cards = prev.filter(isPendingAsk);
        const last = cards[cards.length - 1];
        const storedId = (c: AgentAskMessage) =>
          meta?.ask_message_ids?.[c.askId] ?? (c === last ? messageId : `local-${crypto.randomUUID()}`);
        return prev.flatMap((m): AgentChatMessage[] => {
          if (isPendingAsk(m)) return [{ ...m, id: storedId(m) }];
          if (m.id !== PENDING_ID || !isAgentText(m)) return [m];
          if (cards.length > 0) return m.content ? [{ id: `local-${crypto.randomUUID()}`, role: "agent", content: m.content }] : [];
          const segments = m.segments?.length ? { segments: m.segments } : {};
          return [{ id: messageId, role: "agent", content: m.content, ...segments }];
        });
      }),
    onError: (code) => {
      // The SSE error frame carries no message — unlike a connect-time
      // rejection, there's nothing beyond the code to surface.
      setError(code);
      setErrorInfo({ code });
      setMessages((prev) => settlePending(prev));
    },
  };
}

/**
 * Headless agent-chat state machine for the sidebar surfaces: lazy
 * conversation creation, SSE reply/rerun streaming with tool-call rows,
 * history (date-grouped), replay loading, feedback, rename, and model
 * selection. Backend-agnostic — the transport is injected (`client`); see
 * AgentChatClient for the surface api-client-shared's `agent` module
 * provides. Hosts own i18n (labels via options) and routing (scope via
 * options); the hook never reads either.
 *
 * `client` and `resolveScope` are read through refs — their identities may
 * change per render without retriggering fetches.
 */
export function useAgentChat(
  client: AgentChatClient,
  options: UseAgentChatOptions,
): UseAgentChatResult {
  const { appId, enabled = true, labels } = options;
  const scopeKey = options.scopeKey !== undefined ? options.scopeKey : appId;

  // Injected collaborators ride refs so unstable identities (inline object
  // literals at the call site) don't churn effects or callbacks.
  const clientRef = useRef(client);
  clientRef.current = client;
  const appIdRef = useRef(appId);
  appIdRef.current = appId;
  const resolveScopeRef = useRef(options.resolveScope);
  resolveScopeRef.current = options.resolveScope;

  const [messages, setMessages] = useState<AgentChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorInfo, setErrorInfo] = useState<AgentChatErrorInfo | null>(null);
  // User's explicit pick; undefined = unpinned (platform default applies).
  const [userModelId, setUserModelId] = useState<string | undefined>(undefined);
  const [roster, setRoster] = useState<AgentModelsResponse | undefined>(undefined);
  const [conversations, setConversations] = useState<AgentConversation[] | undefined>(undefined);

  const abortRef = useRef<AbortController | null>(null);
  // Guards stale selectConversation loads racing a newer selection.
  const loadSeq = useRef(0);
  // The open conversation — a ref, not state: nothing renders it, and send
  // must read it synchronously so rapid sends can't double-create.
  const conversationIdRef = useRef<string | null>(null);
  // In-flight lazy create, shared so concurrent sends land in ONE conversation.
  const createConversationRef = useRef<Promise<string> | null>(null);
  // Bumped on scope change (route switch / history selection) so a stale
  // in-flight create can't adopt its conversation into the new scope.
  const scopeEpoch = useRef(0);
  // Guards stale conversation-list responses racing a newer refresh.
  const conversationsSeq = useRef(0);

  // ---- Model roster (graceful: fetch failure → undefined → picker hidden) ----
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    clientRef.current
      .fetchAgentModels()
      .then((res) => {
        if (!cancelled) setRoster(res);
      })
      .catch(() => {
        // Roster endpoint absent/unreachable — keep the picker hidden.
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const models = useMemo<AgentSidebarInputModel[] | undefined>(
    () =>
      roster?.items.map((m) => {
        const detail =
          Number.isFinite(m.price_in) && Number.isFinite(m.price_out)
            ? `$${formatPrice(m.price_in)}/$${formatPrice(m.price_out)}`
            : undefined;
        return {
          id: m.id,
          label: m.label,
          detail,
          detailUnit: detail && (labels?.modelPriceUnit ?? DEFAULT_MODEL_PRICE_UNIT),
          disabled: !m.enabled,
          disabledHint: m.enabled
            ? undefined
            : (labels?.modelDisabledHint ?? DEFAULT_MODEL_DISABLED_HINT),
        };
      }),
    [roster, labels?.modelDisabledHint, labels?.modelPriceUnit],
  );

  // ---- History (newest first; the server's default first page is the only
  //      one its Redis read-through cache serves, and it's sized for this
  //      dropdown — don't ask for more) ----
  const refreshConversations = useCallback(() => {
    const seq = ++conversationsSeq.current;
    clientRef.current
      .listConversations({ appId: appIdRef.current })
      .then((page) => {
        if (conversationsSeq.current === seq) setConversations(page.items);
      })
      .catch((err) => {
        console.error("agent: list conversations failed", err);
      });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    setConversations(undefined);
    refreshConversations();
  }, [enabled, appId, refreshConversations]);

  const historyLabels = labels?.history;
  const history = useMemo<ConversationHistoryGroup[] | undefined>(() => {
    if (!conversations || conversations.length === 0) return undefined;
    return groupConversationsByRecency(conversations, {
      ...DEFAULT_HISTORY_LABELS,
      ...historyLabels,
    });
  }, [conversations, historyLabels]);

  // ---- Scope switch: navigating between apps (or out of one) resets the
  //      thread. Keyed on scopeKey, not the resolved appId — a host's
  //      slug → UUID resolution settling must not wipe an active thread. ----
  useEffect(() => {
    abortRef.current?.abort();
    loadSeq.current++;
    scopeEpoch.current++;
    conversationIdRef.current = null;
    createConversationRef.current = null;
    setMessages([]);
    setError(null);
    setErrorInfo(null);
    setUserModelId(undefined);
  }, [scopeKey]);

  // Cancel any in-flight stream on unmount.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Lazy-create on first send, deduped through a shared in-flight promise so
  // rapid sends can't create duplicate/orphan conversations.
  const ensureConversation = useCallback(
    (scopeId: string | null): Promise<string> => {
      if (conversationIdRef.current) return Promise.resolve(conversationIdRef.current);
      if (!createConversationRef.current) {
        const epoch = scopeEpoch.current;
        createConversationRef.current = clientRef.current
          .createConversation({
            appId: scopeId,
            // Only an explicit pick pins a model — otherwise the server
            // applies the platform default (cheapest enabled roster entry).
            ...(userModelId ? { model: userModelId } : {}),
          })
          .then((conv) => {
            if (scopeEpoch.current === epoch) conversationIdRef.current = conv.id;
            return conv.id;
          })
          .finally(() => {
            createConversationRef.current = null;
          });
      }
      return createConversationRef.current;
    },
    [userModelId],
  );

  const send = useCallback(
    (raw: string) => {
      // Hosts gate `enabled` on the session being ready — a send before
      // that would create a conversation against an unauthenticated client.
      if (!enabled) return;
      const content = raw.trim();
      if (!content) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      loadSeq.current++;
      setError(null);
      setErrorInfo(null);

      setMessages((prev) => [
        ...settlePending(prev),
        { id: `local-${crypto.randomUUID()}`, role: "user", content },
        { id: PENDING_ID, role: "agent", content: "", streaming: true },
      ]);

      void (async () => {
        try {
          const scopeId = resolveScopeRef.current
            ? await resolveScopeRef.current()
            : appIdRef.current;
          const convId = await ensureConversation(scopeId);
          if (controller.signal.aborted) return;

          await clientRef.current.streamAgentReply(
            convId,
            content,
            makeStreamHandlers(setMessages, setError, setErrorInfo),
            controller.signal,
          );
        } catch (err) {
          if (controller.signal.aborted) return;
          const info = readThrownErrorInfo(err);
          // code/status only — the thrown error may carry server text.
          console.error("agent: send failed", info.code, info.status);
          setError(info.code);
          setErrorInfo(info);
          setMessages((prev) => settlePending(prev));
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
          // First message auto-titles the conversation; updatedAt reorders
          // it. Skip when aborted (scope switch / superseding send) — the
          // refresh would hit the OLD scope and race the new one's list.
          if (!controller.signal.aborted) refreshConversations();
        }
      })();
    },
    [enabled, ensureConversation, refreshConversations],
  );

  const selectConversation = useCallback(
    (id: string) => {
      abortRef.current?.abort();
      const seq = ++loadSeq.current;
      scopeEpoch.current++;
      conversationIdRef.current = id;
      setError(null);
      setErrorInfo(null);
      setMessages([]);
      // Adopt the conversation's pinned model so the picker reflects it.
      const conv = conversations?.find((c) => c.id === id);
      setUserModelId(conv?.model ?? undefined);

      void clientRef.current
        .listConversationMessages(id)
        .then((items) => {
          if (loadSeq.current !== seq) return;
          setMessages(items.flatMap(replayMessage));
        })
        .catch((err) => {
          if (loadSeq.current !== seq) return;
          const info = readThrownErrorInfo(err, "load_failed");
          console.error("agent: load conversation failed", info.code, info.status);
          setError(info.code);
          setErrorInfo(info);
        });
    },
    [conversations],
  );

  const renameConversation = useCallback(
    (id: string, rawTitle: string) => {
      const title = rawTitle.trim();
      if (!title) return;

      // Optimistic: snapshot the prior title for rollback, then retitle the
      // history row now. The snapshot is read from state (not inside the
      // updater) so it can't depend on updater invocation count.
      const prevTitle = conversations?.find((c) => c.id === id)?.title;
      setConversations((prev) => prev?.map((c) => (c.id === id ? { ...c, title } : c)));

      clientRef.current.renameConversation(id, title).catch((err) => {
        console.error("agent: rename failed", err);
        setConversations((prev) =>
          prev?.map((c) =>
            c.id === id && prevTitle !== undefined ? { ...c, title: prevTitle } : c,
          ),
        );
      });
    },
    [conversations],
  );

  const deleteConversation = useCallback(
    (id: string) => {
      // Optimistic: snapshot the removed row AND its position for rollback, then
      // drop it now so the history entry vanishes immediately. The snapshot is
      // read from state (not inside the updater) so it can't depend on updater
      // invocation count.
      const removedIndex = conversations?.findIndex((c) => c.id === id) ?? -1;
      const removedRow = removedIndex >= 0 ? conversations?.[removedIndex] : undefined;
      setConversations((prev) => prev?.filter((c) => c.id !== id));

      // Deleting the OPEN conversation must clear the thread too — otherwise a
      // freshly-deleted conversation keeps rendering its messages and the next
      // send would resurrect it under the dead id. Abort any in-flight stream
      // and null the ref so the next send lazy-creates a fresh conversation.
      if (conversationIdRef.current === id) {
        abortRef.current?.abort();
        conversationIdRef.current = null;
        createConversationRef.current = null;
        setMessages([]);
      }

      clientRef.current.deleteConversation(id).catch((err) => {
        console.error("agent: delete failed", err);
        // Restore the removed row on failure with a MERGE updater (mirrors
        // renameConversation's rollback) so any conversation created between the
        // optimistic drop and this failure is preserved rather than clobbered.
        // Re-insert at the original index to keep history order stable. The
        // cleared thread is not re-loaded (the host can reselect the
        // conversation to reopen it).
        setConversations((prev) => {
          if (!removedRow || prev?.some((c) => c.id === id)) return prev;
          const next = [...(prev ?? [])];
          next.splice(Math.min(removedIndex, next.length), 0, removedRow);
          return next;
        });
      });
    },
    [conversations],
  );

  const rateMessage = useCallback(
    (messageId: string, rating: AgentSidebarMessageFeedback) => {
      const convId = conversationIdRef.current;
      if (!convId) return;

      // Optimistic: snapshot the prior rating for rollback, then flip the
      // thumb now. The snapshot is read from state (not inside the updater)
      // so it can't depend on updater invocation count.
      const target = messages.find((m) => m.id === messageId);
      const prevFeedback = target && isAgentText(target) ? target.feedback : undefined;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && isAgentText(m) ? { ...m, feedback: rating ?? undefined } : m,
        ),
      );

      clientRef.current.patchMessageFeedback(convId, messageId, rating).catch((err) => {
        console.error("agent: feedback patch failed", err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId && isAgentText(m) ? { ...m, feedback: prevFeedback } : m,
          ),
        );
      });
    },
    [messages],
  );

  const rerunMessage = useCallback(
    (messageId: string) => {
      const convId = conversationIdRef.current;
      if (!convId) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      loadSeq.current++;
      setError(null);
      setErrorInfo(null);

      // The old reply becomes the streaming placeholder — the server
      // supersedes it in place, so the thread position stays.
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId && isAgentText(m)
            ? { id: PENDING_ID, role: "agent", content: "", streaming: true }
            : m,
        ),
      );

      void (async () => {
        try {
          await clientRef.current.streamAgentRerun(
            convId,
            messageId,
            makeStreamHandlers(setMessages, setError, setErrorInfo),
            controller.signal,
          );
        } catch (err) {
          if (controller.signal.aborted) return;
          // 409 message_superseded: another rerun already replaced this
          // reply — reload the thread instead of erroring.
          if ((err as Error & { status?: number }).status === 409) {
            selectConversation(convId);
            return;
          }
          const info = readThrownErrorInfo(err);
          console.error("agent: rerun failed", info.code, info.status);
          setError(info.code);
          setErrorInfo(info);
          setMessages((prev) => settlePending(prev));
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
          // The rerun bumps the conversation's updatedAt — reorder history.
          // Skip when aborted, same as send.
          if (!controller.signal.aborted) refreshConversations();
        }
      })();
    },
    [refreshConversations, selectConversation],
  );

  // Cards answered or being answered: a ref, so a double click in one tick sends once.
  const answeringRef = useRef(new Set<string>());

  const submitAsk = useCallback(
    (messageId: string, answers: Record<string, AgentSidebarMultiQuestionAnswer>) => {
      const convId = conversationIdRef.current;
      const card = messages.find((m): m is AgentAskMessage => m.id === messageId && "askId" in m);
      const stream = clientRef.current.streamAgentAskAnswer;
      if (!convId || !card || card.status !== "pending" || !stream) return;
      // A `local-` id means done carried no stored row for this card (an earlier ask of a
      // multi-ask turn, no ask_message_ids map); an `__ask__:` id means done has not named its row
      // yet (or never came). The server cannot tie the answer to a stored row, so send nothing.
      if (messageId.startsWith("local-") || messageId.startsWith(ASK_PENDING_PREFIX)) {
        setError("ask_unlinked");
        return;
      }
      if (answeringRef.current.has(messageId)) return;
      answeringRef.current.add(messageId);

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      loadSeq.current++;
      setError(null);
      setErrorInfo(null);

      const setCard = (patch: Partial<AgentAskMessage>) =>
        setMessages((prev) => prev.map((m) => (m.id === messageId && "askId" in m ? { ...m, ...patch } : m)));
      // Optimistic: submitted now, the continuing turn streams under it.
      setMessages((prev) => [
        ...settlePending(prev).map((m) =>
          m.id === messageId && "askId" in m ? { ...m, status: "submitted" as const, answers } : m,
        ),
        { id: PENDING_ID, role: "agent", content: "", streaming: true },
      ]);

      void (async () => {
        try {
          await stream.call(
            clientRef.current, convId, card.askId, answers, makeStreamHandlers(setMessages, setError, setErrorInfo), controller.signal,
          );
        } catch (err) {
          if (controller.signal.aborted) return;
          answeringRef.current.delete(messageId);
          // 409 ask_already_answered: another tab answered — reload the thread.
          if ((err as Error & { status?: number }).status === 409) return selectConversation(convId);
          const info = readThrownErrorInfo(err);
          console.error("agent: ask answer failed", info.code, info.status);
          setError(info.code);
          setErrorInfo(info);
          setMessages((prev) => settlePending(prev));
          setCard({ status: "pending", answers: undefined });
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
          if (!controller.signal.aborted) refreshConversations();
        }
      })();
    },
    [messages, refreshConversations, selectConversation],
  );

  // Steps with a confirm in flight: a ref, so a double click in one tick confirms once.
  const confirmingRef = useRef(new Set<string>());
  const confirmPlanStepRef = useRef(options.confirmPlanStep);
  confirmPlanStepRef.current = options.confirmPlanStep;
  const canApprovePlanStep = !!options.confirmPlanStep;
  const approvePlanStep = useCallback(
    (messageId: string, stepId: string) => {
      const confirm = confirmPlanStepRef.current;
      const row = messages.find((m) => m.id === messageId && "planId" in m);
      if (!confirm || !row || !("planId" in row) || !row.steps.some((s) => s.id === stepId)) return;
      const inFlight = `${row.planId}:${stepId}`;
      if (confirmingRef.current.has(inFlight)) return;
      confirmingRef.current.add(inFlight);
      // A newer frame may have replaced the row (new version / steps) while the host's confirm
      // was pending: the confirm covers only the version the user saw, so write nothing then.
      const setStep = (state: string) =>
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId && "planId" in m && m.version === row.version && m.hash === row.hash
              ? { ...m, steps: m.steps.map((s) => (s.id === stepId ? { ...s, state } : s)) }
              : m,
          ),
        );
      // X1: approved only after the host's confirm succeeds; a failure leaves the step as it was.
      confirm(row.planId, stepId, row.version, row.hash).then(
        () => setStep("approved"),
        (err) => console.error("agent: confirm step failed", err),
      ).finally(() => confirmingRef.current.delete(inFlight));
    },
    [messages],
  );

  const selectModel = useCallback(
    (id: string) => {
      const prev = userModelId;
      setUserModelId(id);
      const convId = conversationIdRef.current;
      if (convId) {
        // Re-pin the open conversation; next sends use the new model. On
        // failure, revert (unless a newer pick superseded this one) so the
        // picker never advertises a model the conversation isn't pinned to.
        clientRef.current.patchConversationModel(convId, id).catch((err) => {
          console.error("agent: model patch failed", err);
          setUserModelId((curr) => (curr === id ? prev : curr));
        });
      }
    },
    [userModelId],
  );

  return {
    messages,
    error,
    errorInfo,
    send,
    rateMessage,
    rerunMessage,
    history,
    selectConversation,
    renameConversation,
    deleteConversation,
    models,
    // The pick when the user made one, else the server default — never
    // let the consumer guess (a first-enabled fallback can advertise a
    // model the server won't actually reply with).
    selectedModelId: userModelId ?? roster?.default_model_id,
    selectModel,
    submitAsk,
    approvePlanStep: canApprovePlanStep ? approvePlanStep : undefined,
  };
}
