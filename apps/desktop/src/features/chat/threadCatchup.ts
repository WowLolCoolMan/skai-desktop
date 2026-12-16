import type { DesktopConversation, DesktopTask } from "../../../shared/contracts";

type Scope = Readonly<{ conversationId: string | null; projectId: string | null }>;
type LoadedThread = Pick<DesktopConversation, "id" | "projectId" | "messages" | "personaId" | "personaIds" | "isPersonaGroup">;
type ThreadTask = Pick<DesktopTask, "id" | "title" | "projectId" | "conversationId" | "status" | "requiresApproval" | "updatedAt">;
type TaskState = "attention" | "awaitingApproval" | "active" | "proposed" | "queued" | "completed" | "closed" | "unknown";
type CatchupSummary = Readonly<{ userMessages: number; assistantReplies: number; taskCount: number;
  tasksByState: Record<TaskState, number>; recentTasks: ReadonlyArray<{ title: string; state: TaskState }>;
}>;
type CatchupResult = { version: 1; state: "ready"; summary: CatchupSummary } | { version: 1; state: "unavailable" };

function countState(task: ThreadTask): TaskState {
  switch (task.status) {
    case "failed": case "blocked": return "attention";
    case "awaiting_approval": return "awaitingApproval";
    case "proposed": return task.requiresApproval ? "awaitingApproval" : "proposed";
    case "running": case "verifying": return "active";
    case "queued": return "queued";
    case "completed": return "completed";
    case "cancelled": case "denied": return "closed";
    default: return "unknown";
  }
}

function safeTitle(title: string): string {
  return title.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/gu, " ").trim().slice(0, 120) || "Untitled task";
}
function observedTime(value: string): number {
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : Number.NEGATIVE_INFINITY;
}
function ordinal(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Local snapshot only. Caller must pass the actual saved record, not current UI IDs
 * glued onto transient/streaming messages from another conversation. Render as text;
 * do not send summary or source data as a prompt or append it to persistent chat. */
export function summarizeCurrentThread(scope: Scope, saved: LoadedThread | null, taskRecords: readonly ThreadTask[]): CatchupResult {
  if (!scope.conversationId || !saved || saved.id !== scope.conversationId ||
      (saved.projectId ?? null) !== scope.projectId || saved.personaId || saved.isPersonaGroup ||
      (saved.personaIds?.length ?? 0) !== 0) return { version: 1, state: "unavailable" };

  let userMessages = 0, assistantReplies = 0;
  for (const { role } of saved.messages) {
    if (role === "user") userMessages++;
    if (role === "assistant") assistantReplies++;
  }
  const pick = new Map<string, {title:string; state:TaskState; time:number}>();
  for (const task of taskRecords) {
    if (!task.id || task.conversationId !== saved.id || (task.projectId ?? null) !== scope.projectId) continue;
    const next = { title: safeTitle(task.title), state: countState(task), time: observedTime(task.updatedAt) };
    const old = pick.get(task.id);
    // A conflicting same-time snapshot is unknown, not a fabricated completion.
    if (!old || next.time > old.time) pick.set(task.id, next);
    else if (next.time === old.time) pick.set(task.id, {
      title: ordinal(next.title, old.title) < 0 ? next.title : old.title,
      state: old.state === next.state ? old.state : "unknown",
      time: old.time,
    });
  }
  const tasksByState: Record<TaskState, number> = { attention:0, awaitingApproval:0, active:0, proposed:0, queued:0, completed:0, closed:0, unknown:0 };
  for (const item of pick.values()) tasksByState[item.state]++;
  const recentTasks = [...pick]
    .sort(([idA,a],[idB,b]) => a.time === b.time ? ordinal(idA,idB) : a.time > b.time ? -1 : 1)
    .slice(0, 5).map(([, {title,state}]) => ({title,state}));
  return { version: 1, state: "ready", summary: { userMessages, assistantReplies, taskCount:pick.size, tasksByState, recentTasks } };
}
