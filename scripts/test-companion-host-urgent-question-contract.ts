import assert from "node:assert/strict";
import {
  createHostUrgentQuestionInbox,
  evaluateHostUrgentQuestion,
  type CompanionUrgentQuestionContext,
  type HostUrgentQuestionEnvelopeV1,
} from "../apps/desktop/src/features/companion/companionHostUrgentQuestionContract.ts";

const now = new Date("2026-12-11T17:00:00.000Z");
const envelope: HostUrgentQuestionEnvelopeV1 = {
  version: 1,
  type: "task.urgent_question",
  eventId: "event-synthetic-1",
  runId: "task-synthetic-1",
  projectId: "project-synthetic-1",
  projectGrant: { grantId: "grant-synthetic-1", revision: 4 },
  task: { id: "task-synthetic-1", projectId: "project-synthetic-1", status: "blocked", revision: 7, requiresApproval: false },
  decision: { id: "decision-synthetic-1", outcome: "blocked", reasonCode: "missing-choice", reason: "The run is blocked because it needs a user decision." },
  question: { text: "Which sample format should the run use?", urgency: "urgent", requiresUserResponse: true },
  createdAt: new Date(now.getTime() - 1_000).toISOString(),
  expiresAt: new Date(now.getTime() + 20_000).toISOString(),
};

const context: CompanionUrgentQuestionContext = {
  enabled: true,
  doNotDisturb: false,
  activeProjectGrant: { projectId: envelope.projectId, grantId: envelope.projectGrant.grantId, revision: envelope.projectGrant.revision },
  currentTask: { id: envelope.task.id, projectId: envelope.projectId, status: "blocked", revision: envelope.task.revision, requiresApproval: false },
  now,
};

function validEnvelopeProducesOnlyAConversationOffer() {
  const result = evaluateHostUrgentQuestion(envelope, context);
  assert.equal(result.kind, "offer");
  if (result.kind !== "offer") return;
  assert.deepEqual(result.offer, {
    kind: "conversation-offer",
    idempotencyKey: "project-synthetic-1:task-synthetic-1:decision-synthetic-1",
    eventId: "event-synthetic-1",
    runId: "task-synthetic-1",
    taskId: "task-synthetic-1",
    projectId: "project-synthetic-1",
    projectGrantId: "grant-synthetic-1",
    decisionId: "decision-synthetic-1",
    reasonCode: "missing-choice",
    reason: "The run is blocked because it needs a user decision.",
    question: "Which sample format should the run use?",
    expiresAt: Date.parse(envelope.expiresAt),
  });
  assert.equal("approve" in result.offer, false);
  assert.equal("resume" in result.offer, false);
  assert.equal("queueAction" in result.offer, false);
}

function duplicateAndExpiryAreRejected() {
  const inbox = createHostUrgentQuestionInbox();
  assert.equal(inbox.observe(envelope, context).kind, "offer");
  const replay = { ...envelope, eventId: "event-synthetic-duplicate" };
  assert.deepEqual(inbox.observe(replay, context), { kind: "rejected", reason: "duplicate" }, "new event IDs for the same blocked decision remain idempotent");
  const expired = { ...envelope, expiresAt: new Date(now.getTime()).toISOString() };
  assert.deepEqual(evaluateHostUrgentQuestion(expired, context), { kind: "rejected", reason: "expired" });
  const overlongTtl = { ...envelope, expiresAt: new Date(now.getTime() + 61_000).toISOString() };
  assert.deepEqual(evaluateHostUrgentQuestion(overlongTtl, context), { kind: "rejected", reason: "expired" });
}

function currentGrantAndTaskMustStillMatch() {
  assert.deepEqual(evaluateHostUrgentQuestion(envelope, {
    ...context,
    activeProjectGrant: null,
  }), { kind: "rejected", reason: "grant-not-current" }, "revoked grant cannot produce an offer");
  assert.deepEqual(evaluateHostUrgentQuestion(envelope, {
    ...context,
    activeProjectGrant: { ...context.activeProjectGrant!, revision: 5 },
  }), { kind: "rejected", reason: "grant-not-current" }, "a changed grant revision invalidates stale events");
  assert.deepEqual(evaluateHostUrgentQuestion(envelope, {
    ...context,
    currentTask: { ...context.currentTask!, status: "running" },
  }), { kind: "rejected", reason: "task-not-current" }, "a no-longer-blocked task cannot produce an offer");
}

function falseUrgencyAndApprovalRemainSeparate() {
  const falseUrgency = { ...envelope, question: { ...envelope.question, urgency: "normal" } };
  assert.deepEqual(evaluateHostUrgentQuestion(falseUrgency, context), { kind: "rejected", reason: "not-urgent-question" });
  const approvalEvent = { ...envelope, type: "permission.approval.requested" };
  assert.deepEqual(evaluateHostUrgentQuestion(approvalEvent, context), { kind: "rejected", reason: "unsupported-event" });
  const approvalTask = { ...envelope, task: { ...envelope.task, requiresApproval: true } };
  assert.deepEqual(evaluateHostUrgentQuestion(approvalTask, context), { kind: "rejected", reason: "approval-required" });
  const nonBlockedDecision = { ...envelope, decision: { ...envelope.decision, outcome: "approval" } };
  assert.deepEqual(evaluateHostUrgentQuestion(nonBlockedDecision, context), { kind: "rejected", reason: "invalid-envelope" });
}

function optInAndDndOnlySuppressOffers() {
  assert.deepEqual(evaluateHostUrgentQuestion(envelope, { ...context, enabled: false }), { kind: "suppressed", reason: "disabled" });
  assert.deepEqual(evaluateHostUrgentQuestion(envelope, { ...context, doNotDisturb: true }), { kind: "suppressed", reason: "do-not-disturb" });
  // The pure result has no task/scheduler callback; DND cannot mutate the job or disable outbound call state.
  assert.deepEqual(context.currentTask, { id: envelope.task.id, projectId: envelope.projectId, status: "blocked", revision: envelope.task.revision, requiresApproval: false });
}

validEnvelopeProducesOnlyAConversationOffer();
duplicateAndExpiryAreRejected();
currentGrantAndTaskMustStillMatch();
falseUrgencyAndApprovalRemainSeparate();
optInAndDndOnlySuppressOffers();
console.log("Host urgent-question contract passed: scoped grant/task snapshots, real blocked decision, DND/opt-in, idempotency, expiry, revocation, urgency and approval separation, no action side effects");
