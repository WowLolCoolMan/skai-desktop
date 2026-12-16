export type ChatRunActivityEvent = {
  id: string;
  kind: "status" | "summary" | "tool";
  text: string;
};

export type ChatRunActivity = {
  operationId: string;
  userMessageIndex: number;
  provider: string;
  model: string;
  startedAt: string;
  status: "waiting" | "streaming" | "completed" | "stopped" | "failed";
  events: ChatRunActivityEvent[];
  error?: string;
};

export type ChatRunActivityAction =
  | { type: "start"; activity: ChatRunActivity }
  | { type: "progress"; operationId: string; activityType?: "status" | "summary" | "tool"; text?: string; hasReplyDelta?: boolean; reset?: boolean }
  | { type: "finish"; operationId: string; status: "completed" | "stopped" | "failed"; error?: string };

const MAX_RUNS_PER_THREAD = 16;
const MAX_EVENTS_PER_RUN = 24;
const MAX_ACTIVITY_TEXT = 4_000;

export function chatRunActivityScopeKey(workspaceTabId: string, conversationId: string | null) {
  return JSON.stringify([workspaceTabId || "workspace", conversationId ?? "draft"]);
}

function appendEvent(events: ChatRunActivityEvent[], kind: ChatRunActivityEvent["kind"], text: string) {
  const clean = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!clean) return events;
  if (kind === "status" && events.at(-1)?.kind === "status" && events.at(-1)?.text === clean) return events;
  if (kind === "summary" && events.some((event) => event.kind === "summary")) {
    const previous = events.filter((event) => event.kind === "summary").map((event) => event.text).join("");
    const joined = `${previous}${previous && !/\s$/.test(previous) && !/^\s/.test(clean) ? " " : ""}${clean}`.slice(0, MAX_ACTIVITY_TEXT);
    const next = events.filter((event) => event.kind !== "summary");
    return [...next, { id: `summary-${events.length}`, kind, text: joined }].slice(-MAX_EVENTS_PER_RUN);
  }
  return [...events, { id: `${kind}-${events.length}-${Date.now()}`, kind, text: clean.slice(0, MAX_ACTIVITY_TEXT) }].slice(-MAX_EVENTS_PER_RUN);
}

export function reduceChatRunActivities(current: ChatRunActivity[], action: ChatRunActivityAction): ChatRunActivity[] {
  if (action.type === "start") return [...current.filter((item) => item.operationId !== action.activity.operationId), action.activity].slice(-MAX_RUNS_PER_THREAD);
  const index = current.findIndex((item) => item.operationId === action.operationId);
  if (index < 0) return current;
  const existing = current[index];
  let updated: ChatRunActivity;
  if (existing.status === "completed" || existing.status === "stopped" || existing.status === "failed") return current;
  if (action.type === "finish") {
    updated = { ...existing, status: action.status, ...(action.error ? { error: action.error.slice(0, 800) } : {}) };
  } else {
    let events = action.reset ? existing.events.filter((event) => event.kind === "status") : existing.events;
    if (action.activityType && action.text) events = appendEvent(events, action.activityType, action.text);
    const status = action.hasReplyDelta ? "streaming" : action.activityType === "status" && /streaming its reply/i.test(action.text ?? "") ? "streaming" : existing.status;
    updated = { ...existing, status, events };
  }
  return current.map((item, itemIndex) => itemIndex === index ? updated : item);
}
