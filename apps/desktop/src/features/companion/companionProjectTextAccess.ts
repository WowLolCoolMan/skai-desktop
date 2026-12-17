import type { DesktopProjectActivityEvent, DesktopTask } from "../../../shared/contracts";
import { COMPANION_INCOMING_CALL_TTL_MS, type CompanionIncomingCallOffer } from "./companionIncomingCallPolicy";

export type CompanionProjectRead = Readonly<{ projectId: string; accessEpoch: number }>;
export type CompanionProjectActivity = CompanionProjectRead & Readonly<{ events: DesktopProjectActivityEvent[] }>;
export type OpenedCompanionQuestion = Readonly<CompanionIncomingCallOffer & { accessEpoch: number }>;
export type CompanionProjectAccess = Readonly<{
  trackedProjectId: string | null;
  accessEpoch: number;
  grantedProjectIds: readonly string[];
}>;

export function isCurrentCompanionProjectRead(read: CompanionProjectRead | null, access: CompanionProjectAccess) {
  return read !== null && typeof read.projectId === "string" && read.projectId.length > 0
    && read.projectId === access.trackedProjectId && access.grantedProjectIds.includes(read.projectId)
    && Number.isSafeInteger(read.accessEpoch) && read.accessEpoch === access.accessEpoch;
}

/** Reject a legacy text blob or a newer/sibling event. The question is display-only. */
export function currentCompanionTextQuestion(value: unknown, context: {
  access: CompanionProjectAccess;
  activity: CompanionProjectActivity | null;
  tasks: ReadonlyArray<Pick<DesktopTask, "id" | "projectId" | "status" | "requiresApproval">>;
  noticesAllowed: boolean;
  now: number;
}): OpenedCompanionQuestion | null {
  if (!context.noticesAllowed || !Number.isFinite(context.now) || !value || typeof value !== "object") return null;
  const notice = value as OpenedCompanionQuestion;
  if (!isCurrentCompanionProjectRead(notice, context.access) || !context.activity
      || !isCurrentCompanionProjectRead(context.activity, context.access)
      || typeof notice.runId !== "string" || !notice.runId || typeof notice.eventId !== "string" || !notice.eventId
      || typeof notice.projectName !== "string" || typeof notice.taskTitle !== "string"
      || typeof notice.question !== "string" || !notice.question.trim() || notice.question.length > 500
      || !Number.isFinite(notice.expiresAt) || notice.expiresAt <= context.now) return null;
  if (!context.tasks.some((task) => task.projectId === notice.projectId && task.id === notice.runId
      && task.status.toLowerCase() === "blocked" && task.requiresApproval !== true)) return null;
  const latest = context.activity.events.reduce<DesktopProjectActivityEvent | undefined>((newest, event) => {
    if (event.runId !== notice.runId || event.type !== "task.urgent_question" || !Number.isSafeInteger(event.sequence)) return newest;
    return !newest || event.sequence > newest.sequence ? event : newest;
  }, undefined);
  return latest?.eventId === notice.eventId && latest.payload?.urgency === "urgent"
    && latest.payload.requiresUserResponse === "true" && typeof latest.payload.question === "string"
    && latest.payload.question.trim() === notice.question && Date.parse(latest.timestamp) === notice.createdAt
    && notice.expiresAt <= notice.createdAt + COMPANION_INCOMING_CALL_TTL_MS ? notice : null;
}

type HistoryItem = { sourceProjectId?: unknown; sourceRunId?: unknown };
export function grantedCompanionHistory<T extends object>(messages: readonly T[], granted: readonly string[]): T[] {
  return messages.filter((message) => {
    if (!message || typeof message !== "object") return false;
    if (!("sourceProjectId" in message) && !("sourceRunId" in message)) return true;
    const source = message as HistoryItem;
    return typeof source.sourceProjectId === "string" && source.sourceProjectId.length > 0
      && typeof source.sourceRunId === "string" && source.sourceRunId.length > 0 && granted.includes(source.sourceProjectId);
  });
}
