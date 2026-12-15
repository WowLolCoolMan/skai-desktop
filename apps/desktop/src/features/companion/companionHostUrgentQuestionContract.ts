/**
 * Proposed Host-to-Companion contract for one urgent question from a blocked
 * project run. This module is deliberately not wired to the renderer or Host.
 * A well-shaped JSON object is not proof of Host origin: production callers
 * must receive this through a dedicated authenticated Agent Host method and
 * supply fresh Host-owned grant/task snapshots to the evaluator.
 */

export const COMPANION_URGENT_QUESTION_TTL_MS = 60_000;
const MAX_CLOCK_SKEW_MS = 5_000;

export type HostUrgentQuestionEnvelopeV1 = {
  version: 1;
  type: "task.urgent_question";
  eventId: string;
  runId: string;
  projectId: string;
  projectGrant: { grantId: string; revision: number };
  task: { id: string; projectId: string; status: "blocked"; revision: number; requiresApproval: false };
  decision: { id: string; outcome: "blocked"; reasonCode: string; reason: string };
  question: { text: string; urgency: "urgent"; requiresUserResponse: true };
  createdAt: string;
  expiresAt: string;
};

export type CompanionUrgentQuestionHostSnapshot = {
  activeProjectGrant: { projectId: string; grantId: string; revision: number } | null;
  currentTask: { id: string; projectId: string; status: string; revision: number; requiresApproval: boolean } | null;
};

export type CompanionUrgentQuestionContext = CompanionUrgentQuestionHostSnapshot & {
  enabled: boolean;
  doNotDisturb: boolean;
  now: Date;
};

export type CompanionUrgentQuestionOffer = {
  kind: "conversation-offer";
  idempotencyKey: string;
  eventId: string;
  runId: string;
  taskId: string;
  projectId: string;
  projectGrantId: string;
  decisionId: string;
  reasonCode: string;
  reason: string;
  question: string;
  expiresAt: number;
};

export type CompanionUrgentQuestionResult =
  | { kind: "offer"; offer: CompanionUrgentQuestionOffer }
  | { kind: "suppressed"; reason: "disabled" | "do-not-disturb" }
  | { kind: "rejected"; reason: "invalid-envelope" | "unsupported-event" | "not-urgent-question" | "approval-required" | "expired" | "grant-not-current" | "task-not-current" | "duplicate" };

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength && !/[\u0000-\u001f\u007f]/.test(value);
}

function positiveRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function parseEnvelope(value: unknown): HostUrgentQuestionEnvelopeV1 | null {
  if (!isRecord(value)) return null;
  if (value.version !== 1 || value.type !== "task.urgent_question") return null;
  const grant = value.projectGrant;
  const task = value.task;
  const decision = value.decision;
  const question = value.question;
  if (!isRecord(grant) || !isRecord(task) || !isRecord(decision) || !isRecord(question)) return null;
  if (!boundedString(value.eventId, 160) || !boundedString(value.runId, 160) || !boundedString(value.projectId, 160)) return null;
  if (!boundedString(grant.grantId, 160) || !positiveRevision(grant.revision)) return null;
  if (!boundedString(task.id, 160) || !boundedString(task.projectId, 160) || task.status !== "blocked" || !positiveRevision(task.revision) || task.requiresApproval !== false) return null;
  if (!boundedString(decision.id, 160) || decision.outcome !== "blocked" || !boundedString(decision.reasonCode, 80) || !boundedString(decision.reason, 400)) return null;
  if (!boundedString(question.text, 500) || question.urgency !== "urgent" || question.requiresUserResponse !== true) return null;
  if (!boundedString(value.createdAt, 64) || !boundedString(value.expiresAt, 64)) return null;
  if (task.id !== value.runId || task.projectId !== value.projectId) return null;
  return value as unknown as HostUrgentQuestionEnvelopeV1;
}

/**
 * Pure structural and current-state gate. The returned object only describes
 * a possible conversation offer; it has no callback capable of calling,
 * approving, resuming, scheduling, or mutating a task.
 */
export function evaluateHostUrgentQuestion(
  raw: unknown,
  context: CompanionUrgentQuestionContext,
): CompanionUrgentQuestionResult {
  if (!context.enabled) return { kind: "suppressed", reason: "disabled" };
  if (context.doNotDisturb) return { kind: "suppressed", reason: "do-not-disturb" };
  if (!isRecord(raw)) return { kind: "rejected", reason: "invalid-envelope" };
  if (raw.type !== "task.urgent_question") return { kind: "rejected", reason: "unsupported-event" };
  const task = raw.task;
  const decision = raw.decision;
  const question = raw.question;
  if (isRecord(task) && task.requiresApproval === true) return { kind: "rejected", reason: "approval-required" };
  if (!isRecord(question) || question.urgency !== "urgent" || question.requiresUserResponse !== true) {
    return { kind: "rejected", reason: "not-urgent-question" };
  }
  if (!isRecord(task) || task.status !== "blocked" || !isRecord(decision) || decision.outcome !== "blocked") {
    return { kind: "rejected", reason: "invalid-envelope" };
  }

  const envelope = parseEnvelope(raw);
  if (!envelope) return { kind: "rejected", reason: "invalid-envelope" };
  const now = context.now.getTime();
  const createdAt = Date.parse(envelope.createdAt);
  const expiresAt = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(now) || !Number.isFinite(createdAt) || !Number.isFinite(expiresAt)
      || createdAt > now + MAX_CLOCK_SKEW_MS
      || expiresAt <= now
      || expiresAt <= createdAt
      || expiresAt - createdAt > COMPANION_URGENT_QUESTION_TTL_MS) {
    return { kind: "rejected", reason: "expired" };
  }

  const grant = context.activeProjectGrant;
  if (!grant || grant.projectId !== envelope.projectId || grant.grantId !== envelope.projectGrant.grantId
      || grant.revision !== envelope.projectGrant.revision) {
    return { kind: "rejected", reason: "grant-not-current" };
  }
  const currentTask = context.currentTask;
  if (!currentTask || currentTask.id !== envelope.task.id || currentTask.projectId !== envelope.projectId
      || currentTask.status !== "blocked" || currentTask.requiresApproval
      || currentTask.revision !== envelope.task.revision) {
    return { kind: "rejected", reason: "task-not-current" };
  }

  return {
    kind: "offer",
    offer: {
      kind: "conversation-offer",
      idempotencyKey: `${envelope.projectId}:${envelope.task.id}:${envelope.decision.id}`,
      eventId: envelope.eventId,
      runId: envelope.runId,
      taskId: envelope.task.id,
      projectId: envelope.projectId,
      projectGrantId: envelope.projectGrant.grantId,
      decisionId: envelope.decision.id,
      reasonCode: envelope.decision.reasonCode,
      reason: envelope.decision.reason,
      question: envelope.question.text.trim(),
      expiresAt,
    },
  };
}

/** In-memory duplicate guard; it only returns offers and has no action side effects. */
export function createHostUrgentQuestionInbox() {
  const seen = new Set<string>();
  return {
    observe(raw: unknown, context: CompanionUrgentQuestionContext): CompanionUrgentQuestionResult {
      const result = evaluateHostUrgentQuestion(raw, context);
      if (result.kind !== "offer") return result;
      if (seen.has(result.offer.idempotencyKey)) return { kind: "rejected", reason: "duplicate" };
      seen.add(result.offer.idempotencyKey);
      return result;
    },
  };
}
