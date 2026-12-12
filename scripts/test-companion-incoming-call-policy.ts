import assert from "node:assert/strict";
import {
  createCompanionIncomingCallPolicy,
  isWithinQuietHours,
  type CompanionIncomingCallSettings,
  type CompanionIncomingCallSignal,
} from "../apps/desktop/src/features/companion/companionIncomingCallPolicy.ts";

const now = new Date("2026-12-11T15:00:00");
const baseSettings: CompanionIncomingCallSettings = {
  enabled: true,
  doNotDisturb: false,
  grantedProjectIds: ["project-a"],
  quietHours: { enabled: false, start: "22:00", end: "08:00" },
};
const signal = (overrides: Partial<CompanionIncomingCallSignal> = {}): CompanionIncomingCallSignal => ({
  eventId: "event-1",
  runId: "run-1",
  projectId: "project-a",
  eventType: "task.urgent_question",
  timestamp: new Date(now.getTime() - 1_000).toISOString(),
  payload: { urgency: "urgent", requiresUserResponse: "true", question: "Which option should the task use?" },
  task: { id: "run-1", projectId: "project-a", title: "Update the sample app", status: "blocked" },
  ...overrides,
});

function disabledAndUntrustedSignalsStayQuiet() {
  const policy = createCompanionIncomingCallPolicy();
  assert.equal(policy.observe(signal(), { ...baseSettings, enabled: false }, "Toy Project", now), null, "incoming calls default off");
  assert.equal(policy.observe(signal(), { ...baseSettings, grantedProjectIds: [] }, "Toy Project", now), null, "ungranted projects cannot ring");
  assert.equal(policy.observe(signal(), { ...baseSettings, doNotDisturb: true }, "Toy Project", now), null, "DND suppresses offers");
  assert.equal(policy.observe(signal(), { ...baseSettings, quietHours: { enabled: true, start: "14:00", end: "16:00" } }, "Toy Project", now), null, "quiet hours suppress offers");
  assert.equal(policy.observe(signal({ eventType: "task.blocked" }), baseSettings, "Toy Project", now), null, "ordinary blocked events are not urgent user questions");
  assert.equal(policy.observe(signal({ payload: { urgency: "normal", requiresUserResponse: "true", question: "Should I continue?" } }), baseSettings, "Toy Project", now), null, "urgency must be explicitly urgent");
  assert.equal(policy.observe(signal({ task: { id: "run-1", projectId: "project-a", title: "Approval task", status: "awaiting_approval", requiresApproval: true } }), baseSettings, "Toy Project", now), null, "approval requests are not incoming call questions");
  assert.equal(policy.observe(signal({ task: { id: "run-1", projectId: "project-a", title: "Blocked but approval gated", status: "blocked", requiresApproval: true } }), baseSettings, "Toy Project", now), null, "approval-gated work cannot ring");
}

function offerIsInlineDeduplicatedAndAnswerOnlyOpensConversation() {
  const policy = createCompanionIncomingCallPolicy();
  const first = policy.observe(signal(), baseSettings, "Toy Project", now);
  assert.ok(first);
  assert.equal(first.projectName, "Toy Project");
  assert.equal(first.question, "Which option should the task use?");
  assert.equal(first.expiresAt - first.createdAt, 60_000);
  const duplicate = policy.observe(signal({ eventId: "event-2", timestamp: new Date(now.getTime() - 500).toISOString() }), baseSettings, "Toy Project", now);
  assert.equal(duplicate?.blockerId, first.blockerId, "a repeated event for one blocked run keeps one card");
  assert.equal(duplicate?.eventId, first.eventId, "repeated observations do not replace the active card");
  const answer = policy.answer();
  assert.deepEqual(answer, { action: "open-conversation", projectId: "project-a", runId: "run-1", question: "Which option should the task use?" });
  assert.equal("approve" in (answer ?? {}), false);
  assert.equal("taskAction" in (answer ?? {}), false);
  assert.equal(policy.observe(signal({ eventId: "event-3" }), baseSettings, "Toy Project", now), null, "answered blocker is not offered again");
}

function dismissAndTimeoutDoNotLeaveRepeatOffers() {
  const policy = createCompanionIncomingCallPolicy(5_000);
  assert.ok(policy.observe(signal(), baseSettings, "Toy Project", now));
  assert.equal(policy.dismiss(), true);
  assert.equal(policy.current, null);
  assert.equal(policy.observe(signal({ eventId: "repeat" }), baseSettings, "Toy Project", now), null);

  const timeoutPolicy = createCompanionIncomingCallPolicy(5_000);
  const offer = timeoutPolicy.observe(signal(), baseSettings, "Toy Project", now);
  assert.ok(offer);
  assert.equal(timeoutPolicy.expire(offer.expiresAt - 1), false);
  assert.equal(timeoutPolicy.expire(offer.expiresAt), true);
  assert.equal(timeoutPolicy.current, null);
  assert.equal(timeoutPolicy.observe(signal({ eventId: "late-repeat" }), baseSettings, "Toy Project", now), null);
}

function eventAgeAndQuietHourBoundariesAreDeterministic() {
  const policy = createCompanionIncomingCallPolicy(60_000);
  assert.equal(policy.observe(signal({ timestamp: new Date(now.getTime() - 60_000).toISOString() }), baseSettings, "Toy Project", now), null, "already-expired blocker question is not offered");
  assert.equal(isWithinQuietHours("22:00", "08:00", new Date("2026-12-11T23:30:00")), true);
  assert.equal(isWithinQuietHours("22:00", "08:00", new Date("2026-12-11T07:30:00")), true);
  assert.equal(isWithinQuietHours("22:00", "08:00", new Date("2026-12-11T12:30:00")), false);
  assert.equal(isWithinQuietHours("bad", "08:00", now), false, "invalid schedule does not silently create an all-day block");
}

disabledAndUntrustedSignalsStayQuiet();
offerIsInlineDeduplicatedAndAnswerOnlyOpensConversation();
dismissAndTimeoutDoNotLeaveRepeatOffers();
eventAgeAndQuietHourBoundariesAreDeterministic();
console.log("Companion incoming-call policy passed: opt-in/grant/DND/quiet-hours gates, urgent blocked-question signal, approval exclusion, inline dedupe, conversation-only answer, dismiss, and timeout");
