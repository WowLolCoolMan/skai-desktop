import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createCompanionBlockerCalls, type BlockerCallEnd, type CompanionBlockerReadback } from "../apps/desktop/src/features/companion/companionBlockerCalls.ts";
import type { HostUrgentQuestionEnvelopeV1 } from "../apps/desktop/src/features/companion/companionHostUrgentQuestionContract.ts";
import { currentCompanionTextQuestion, grantedCompanionHistory, isCurrentCompanionProjectRead, type CompanionProjectActivity, type OpenedCompanionQuestion } from "../apps/desktop/src/features/companion/companionProjectTextAccess.ts";

const openedAt = Date.UTC(2026, 11, 16, 23, 40);
const project = "private-fixture-repo";
const run = "fixture-run";
const threadId = "fixture-coding-thread";
const question = "Should the CSV export use headers or preserve the fixture as-is?";

function harness(companionName: string | null = null) {
  let displayNameReads = 0;
  let now = openedAt + 6000;
  let lookupLag = 0;
  const hangups: { id: number; reason: BlockerCallEnd }[] = [];
  const readback: CompanionBlockerReadback = {
    checkedAt: now,
    activeProjectGrant: { projectId: project, grantId: "fixture-grant", revision: 4 },
    currentTask: { id: run, projectId: project, status: "blocked", revision: 7, requiresApproval: false },
    preference: { optedIn: true, doNotDisturb: false, outsideQuietHours: true, localVoice: "ready", userBusyElsewhere: true },
    thread: { id: threadId, projectId: project, latestRunId: run, activeSince: openedAt - 30000, lastProgressAt: openedAt - 1000, progressCount: 4 },
    question: { id: "fixture-question", text: question, status: "unresolved", reasonCode: "needs-user-direction", blockedSince: openedAt },
  };
  const notice: HostUrgentQuestionEnvelopeV1 = {
    version: 1, type: "task.urgent_question", eventId: "fixture-offer-event", projectId: project, runId: run,
    projectGrant: { grantId: "fixture-grant", revision: 4 },
    task: { id: run, projectId: project, status: "blocked", revision: 7, requiresApproval: false },
    decision: { id: "fixture-question", outcome: "blocked", reasonCode: "needs-user-direction", reason: "CSV header decision pending" },
    question: { text: question, urgency: "urgent", requiresUserResponse: true },
    createdAt: new Date(openedAt).toISOString(), expiresAt: new Date(openedAt + 60000).toISOString(),
  };

  const controller = createCompanionBlockerCalls({
    now: () => now,
    readCurrent: (origin) => origin.projectId === readback.thread.projectId && origin.threadId === readback.thread.id
      ? { ...readback, checkedAt: now - lookupLag } : null,
    resolveCompanionDisplayName: () => { displayNameReads++; return companionName; },
    onHangup: ({ type, id, reason }) => { assert.equal(type, "companion-call-stopped"); hangups.push({ id, reason }); },
  });
  const offer = () => {
    const result = controller.observe(notice, threadId);
    assert.ok(result);
    return result;
  };
  const accept = () => {
    const opened = controller.accept(offer().id);
    assert.ok(opened);
    return opened;
  };
  return { controller, notice, readback, offer, accept, hangups, get displayNameReads() { return displayNameReads; }, elapse(ms: number) { now += ms; }, lag(ms: number) { lookupLag = ms; } };
}

test("no offer without explicit opt-in, quiet-hours/DND clearance, voice readiness and being elsewhere", () => {
  for (const patch of [
    { optedIn: false }, { doNotDisturb: true }, { outsideQuietHours: false },
    { localVoice: "unavailable" as const }, { userBusyElsewhere: false },
  ]) {
    const h = harness();
    Object.assign(h.readback.preference, patch);
    assert.equal(h.controller.observe(h.notice, threadId), null);
    assert.equal(h.hangups.length, 0);
  }
});

test("only an authenticated-source-shaped question matching the fresh exact blocked run and thread could offer", () => {
  const h = harness();
  assert.equal(h.controller.observe(h.notice, "other-thread"), null);
  assert.equal(h.controller.observe({ ...h.notice, runId: "other-run" }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, projectId: "other-project" }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, projectGrant: { ...h.notice.projectGrant, revision: 3 } }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, question: { ...h.notice.question, text: "unrelated task" } }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, decision: { ...h.notice.decision, reasonCode: "approval-required" } }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, task: { ...h.notice.task, requiresApproval: true } }, threadId), null);
  assert.equal(h.controller.observe({ ...h.notice, decision: { ...h.notice.decision, id: "different-question" } }, threadId), null);
  h.readback.currentTask!.revision++;
  assert.equal(h.controller.observe(h.notice, threadId), null);
  h.readback.currentTask!.revision--;
  h.lag(5001);
  assert.equal(h.controller.observe(h.notice, threadId), null);
  h.lag(0);
  assert.ok(h.offer());
});

test("don't interrupt for status noise, a fresh flake, or an idle thread", () => {
  const h = harness();
  h.elapse(-1001);
  assert.equal(h.controller.observe(h.notice, threadId), null, "debounce a new blocker");
  h.elapse(1001);
  h.readback.thread.progressCount = 1;
  assert.equal(h.controller.observe(h.notice, threadId), null);
  h.readback.thread.progressCount = 4;
  h.readback.thread.activeSince = openedAt - 19000;
  assert.equal(h.controller.observe(h.notice, threadId), null);
  h.readback.thread.activeSince = openedAt - 100000;
  h.readback.thread.lastProgressAt = openedAt - 46000;
  assert.equal(h.controller.observe(h.notice, threadId), null);
  h.readback.thread.lastProgressAt = openedAt - 1000;
  assert.ok(h.offer());
});

test("preview contains no project, thread, task, reason or question; no implicit acceptance", () => {
  const h = harness();
  const offered = h.offer();
  assert.deepEqual(Object.keys(offered), ["id", "expiresAt", "kind"]);
  assert.doesNotMatch(JSON.stringify(offered), /CSV|fixture|header/i);
  assert.equal(h.hangups.length, 0);
  assert.equal(h.controller.accept(offered.id + 1), null);
  assert.deepEqual(h.controller.accept(offered.id), { id: offered.id, question, companionDisplayName: null });
  assert.equal(h.controller.accept(offered.id), null);
  assert.equal(h.controller.tick(), null);
});

test("decline consumes the exact offer; duplicate events and immediate next blockers don't ring", () => {
  const h = harness();
  const offered = h.offer();
  assert.equal(h.controller.decline(offered.id + 1), false);
  assert.equal(h.controller.decline(offered.id), true);
  assert.equal(h.controller.decline(offered.id), false);
  assert.equal(h.controller.observe({ ...h.notice, eventId: "resent" }, threadId), null);
  h.readback.question.id = "next-question";
  const second = { ...h.notice, eventId: "next", decision: { ...h.notice.decision, id: "next-question" } };
  assert.equal(h.controller.observe(second, threadId), null);
  h.elapse(60000);
  h.readback.question.blockedSince += 60000;
  h.readback.thread.activeSince += 60000;
  h.readback.thread.lastProgressAt += 60000;
  const next = h.controller.observe({ ...second, createdAt: new Date(openedAt + 60000).toISOString(),
    expiresAt: new Date(openedAt + 120000).toISOString() }, threadId);
  assert.ok(next && next.id !== offered.id, "one new genuine blocker is eligible after cooldown");
  assert.equal(h.hangups.length, 0, "unaccepted offer was never a voice session");
});

test("stale, expired, and DND offers cannot be accepted or revived", () => {
  const h = harness();
  const offered = h.offer();
  h.readback.preference.doNotDisturb = true;
  assert.equal(h.controller.accept(offered.id), null);
  h.readback.preference.doNotDisturb = false;
  assert.equal(h.controller.observe(h.notice, threadId), null);
  const old = harness();
  const oldOffer = old.offer();
  old.elapse(55000);
  assert.equal(old.controller.accept(oldOffer.id), null);
  assert.equal(old.controller.observe(old.notice, threadId), null);
});

test("a positive fresh read at Answer prevents changed run, context, or elapsed snapshot", () => {
  for (const change of [
    (h: ReturnType<typeof harness>) => { h.readback.thread.latestRunId = "successor"; },
    (h: ReturnType<typeof harness>) => { h.readback.question.text = "Other question"; },
    (h: ReturnType<typeof harness>) => { h.lag(6000); },
  ]) {
    const h = harness(); const offered = h.offer(); change(h);
    assert.equal(h.controller.accept(offered.id), null);
    assert.equal(h.hangups.length, 0);
  }
});

test("one explicit answer + one separate draft review, with no automatic task or approval action", () => {
  const h = harness(); const accepted = h.accept();
  h.readback.preference.userBusyElsewhere = false; // User opened the call.
  assert.equal(h.controller.captureAnswer(accepted.id, "Use headers in the sample."), true);
  assert.equal(h.controller.keepTaskDraft(accepted.id, "Add a harmless CSV fixture later.", "keep-as-draft"), true);
  assert.equal(h.controller.keepTaskDraft(accepted.id, "Add a harmless CSV fixture later.", "keep-as-draft"), false);
  assert.equal(h.controller.confirmAnswerForAttachment(accepted.id, "attach-reviewed-note"), null, "capture is not review");
  const review = h.controller.done(accepted.id);
  assert.ok(review);
  assert.equal(review.question, question);
  assert.deepEqual(review.taskDrafts, ["Add a harmless CSV fixture later."]);
  assert.deepEqual(h.hangups, [{ id: accepted.id, reason: "done" }]);
  const attachment = h.controller.confirmAnswerForAttachment(review.id, "attach-reviewed-note");
  assert.deepEqual(attachment, {
    kind: "reviewed-answer-note",
    scope: { projectId: project, threadId, runId: run, grantId: "fixture-grant", grantRevision: 4, taskRevision: 7, questionId: "fixture-question" },
    answer: "Use headers in the sample.",
  });
  assert.equal(h.controller.confirmAnswerForAttachment(review.id, "attach-reviewed-note"), null);
});

test("draft-only is not task execution; invalid choice and repeated/oversized drafts are ignored", () => {
  const h = harness(); const { id } = h.accept();
  assert.equal(h.controller.keepTaskDraft(id, "Add test", "perform-now" as "keep-as-draft"), false);
  assert.equal(h.controller.keepTaskDraft(id, "x".repeat(1001), "keep-as-draft"), false);
  for (const task of ["Test empty CSV", "Test a comma", "Test quoted fields"]) assert.equal(h.controller.keepTaskDraft(id, task, "keep-as-draft"), true);
  assert.equal(h.controller.keepTaskDraft(id, "Do this as well", "keep-as-draft"), false);
  assert.deepEqual(h.controller.done(id)?.taskDrafts, ["Test empty CSV", "Test a comma", "Test quoted fields"]);
  assert.equal(h.controller.confirmAnswerForAttachment(id, "attach-reviewed-note"), null);
  assert.equal(h.controller.discardReview(id), true);
  assert.equal(h.controller.discardReview(id), false);
});

test("external resolution ends only the matching active call, without publishing captured speech", () => {
  const h = harness(); const { id } = h.accept();
  assert.equal(h.controller.captureAnswer(id, "Include the header."), true);
  h.readback.question.status = "resolved";
  h.readback.currentTask!.status = "running";
  h.readback.currentTask!.revision++;
  h.controller.tick(); h.controller.tick();
  assert.deepEqual(h.hangups, [{ id, reason: "resolved" }]);
  assert.equal(h.controller.done(id), null);
  assert.equal(h.controller.confirmAnswerForAttachment(id, "attach-reviewed-note"), null);
});

test("authoritative run replacement invalidates a private review before attachment", () => {
  const h = harness(); const { id } = h.accept();
  h.controller.captureAnswer(id, "Use headers.");
  assert.ok(h.controller.done(id));
  h.readback.thread.latestRunId = "different-run";
  assert.equal(h.controller.confirmAnswerForAttachment(id, "attach-reviewed-note"), null);
  assert.equal(h.controller.captureAnswer(id, "A late reply."), false);
});

test("DND and interruption while speaking end once and discard the unreviewed answer and drafts", () => {
  for (const dnd of [true, false]) {
    const h = harness(); const { id } = h.accept();
    h.controller.captureAnswer(id, "Use headers.");
    h.controller.keepTaskDraft(id, "Additional harmless test.", "keep-as-draft");
    if (dnd) {
      h.readback.preference.doNotDisturb = true;
      h.controller.tick();
    } else assert.equal(h.controller.interrupt(id), true);
    assert.equal(h.controller.interrupt(id), false);
    assert.equal(h.controller.done(id), null);
    assert.equal(h.controller.confirmAnswerForAttachment(id, "attach-reviewed-note"), null);
    assert.deepEqual(h.hangups, [{ id, reason: dnd ? "unavailable" : "interrupted" }]);
  }
});

test("at most one repeat, silence doesn't create an answer, and even periodic input hits a hard timeout", () => {
  const h = harness(); const { id } = h.accept();
  assert.equal(h.controller.repeat(id), null);
  h.elapse(8000);
  assert.equal(h.controller.repeat(id), question);
  assert.equal(h.controller.repeat(id), null);
  h.elapse(17000);
  assert.equal(h.controller.done(id), null);
  assert.deepEqual(h.hangups, [{ id, reason: "silence" }]);
  const extended = harness(); const call = extended.accept();
  for (let i = 0; i < 4; i++) {
    extended.elapse(20000);
    assert.equal(extended.controller.captureAnswer(call.id, "Still deciding."), true);
  }
  extended.elapse(10000); extended.controller.tick();
  assert.deepEqual(extended.hangups, [{ id: call.id, reason: "timeout" }]);
  assert.equal(extended.controller.confirmAnswerForAttachment(call.id, "attach-reviewed-note"), null);
});

test("a backward clock does not extend ring or call authority", () => {
  const h = harness(); const { id } = h.accept();
  h.elapse(-1);
  h.controller.tick();
  assert.deepEqual(h.hangups, [{ id, reason: "unavailable" }]);
});

test("existing mounted-page source is a private text preview, not a native call or remote action", () => {
  const page = readFileSync(new URL("../apps/desktop/src/features/companion/CompanionPage.tsx", import.meta.url), "utf8");
  const card = page.slice(page.indexOf("{visibleIncomingCall &&"), page.indexOf('<div className="companion-layout">'));
  assert.match(card, /TEXT ONLY/);
  assert.match(card, /Open question/);
  assert.doesNotMatch(card, /{(?:incomingCall|offer)\.(?:projectName|taskTitle|question)|INCOMING COMPANION CALL/);
  const answer = page.slice(page.indexOf("const answerIncomingCall"), page.indexOf("const dismissIncomingCall"));
  assert.match(answer, /currentQuestion\(incomingCall\)/);
  assert.match(answer, /setTab\("chat"\)/);
  assert.doesNotMatch(answer, /skaiAgent|sendChat|tasks\.|setMessages|VoiceAdapter|BlockerCalls/);
});

test("a resolved Companion name is read only for the accepted private session, never for the preview", () => {
  const h = harness("Juniper");
  const preview = h.offer();
  assert.equal(h.displayNameReads, 0);
  assert.doesNotMatch(JSON.stringify(preview), /Juniper/);
  assert.equal(h.controller.accept(preview.id + 1), null);
  assert.equal(h.displayNameReads, 0);
  assert.equal(h.controller.accept(preview.id)?.companionDisplayName, "Juniper");
  assert.equal(h.displayNameReads, 1);
  const unusable = harness("\u202eFake speaker").accept();
  assert.equal(unusable.companionDisplayName, null);
});

function privateTextFixture() {
  const notice: OpenedCompanionQuestion = {
    accessEpoch: 2, eventId: "project-event", runId: run, projectId: project, blockerId: "project-blocker",
    projectName: "Private example project", taskTitle: "CSV fixture", question,
    createdAt: openedAt, expiresAt: openedAt + 60_000,
  };
  const activity: CompanionProjectActivity = {
    projectId: project, accessEpoch: 2, events: [
      { actor: "fixture", eventId: notice.eventId, runId: run, sequence: 5, type: "task.urgent_question",
        timestamp: new Date(openedAt).toISOString(), payload: { question, urgency: "urgent", requiresUserResponse: "true" } },
    ],
  };
  const context: Parameters<typeof currentCompanionTextQuestion>[1] = {
    access: { trackedProjectId: project, grantedProjectIds: [project, "other"], accessEpoch: 2 },
    tasks: [{ id: run, projectId: project, status: "blocked", requiresApproval: false }],
    noticesAllowed: true, now: openedAt + 7_000, activity,
  };
  return { notice, context, activity };
}

test("a shown question is hidden on the first render without its grant, and legacy notices fail closed", () => {
  const { notice, context } = privateTextFixture();
  assert.equal(currentCompanionTextQuestion(notice, context), notice);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, access: { ...context.access, grantedProjectIds: ["other"] } }), null);
  assert.equal(currentCompanionTextQuestion({ projectName: "Old secret", taskTitle: "Old title", question }, context), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, noticesAllowed: false }), null);
});

test("old project reads and questions cannot resurface after a switch or revoke-and-regrant", () => {
  const { notice, context, activity } = privateTextFixture();
  const seen = { projectId: project, accessEpoch: 2 };
  const switchProject = { ...context.access, trackedProjectId: "other", accessEpoch: 3 };
  const regrant = { ...context.access, accessEpoch: 4 };
  assert.equal(isCurrentCompanionProjectRead(seen, context.access), true);
  assert.equal(isCurrentCompanionProjectRead(seen, switchProject), false);
  assert.equal(isCurrentCompanionProjectRead(seen, regrant), false);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, access: switchProject }), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, access: regrant }), null);
  const previousActivityNewNotice = { ...notice, accessEpoch: 4 };
  assert.equal(currentCompanionTextQuestion(previousActivityNewNotice, { ...context, access: regrant }), null);
  assert.equal(currentCompanionTextQuestion(previousActivityNewNotice, { ...context, access: regrant, activity: { ...activity, accessEpoch: 4 } }), previousActivityNewNotice);
});

test("missing, siblings, replaced, and expired question sources are not shown", () => {
  const { notice, context, activity } = privateTextFixture();
  assert.equal(currentCompanionTextQuestion(notice, { ...context, activity: null }), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, activity: { ...activity, projectId: "other" } }), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, now: notice.expiresAt }), null);
  assert.equal(currentCompanionTextQuestion({ ...notice, runId: "unrelated" }, context), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, tasks: [{
    id: run, projectId: project, status: "completed", requiresApproval: false,
  }] }), null);
  assert.equal(currentCompanionTextQuestion(notice, { ...context, activity: { ...activity, events: [
    ...activity.events, { ...activity.events[0], eventId: "replacement", sequence: 6 },
  ] } }), null);
});

test("revoked and partial project history cannot be displayed, persisted, or become chat context again", () => {
  const privateChat = { text: "Private local chat" };
  const oldProject = { text: "Revoked project summary", sourceProjectId: project, sourceRunId: run };
  const otherProject = { text: "Approved other", sourceProjectId: "other", sourceRunId: "its-run" };
  const legacy = { text: "Unbound summary", sourceRunId: run };
  const legacyProject = { text: "Partial project summary", sourceProjectId: "other" };
  const sanitized = grantedCompanionHistory([privateChat, oldProject, otherProject, legacy, legacyProject], ["other"]);
  assert.deepEqual(sanitized, [privateChat, otherProject]);
  assert.deepEqual(grantedCompanionHistory(sanitized, ["other", project]), [privateChat, otherProject]);
});

test("page gates private Chat at render, discards it on scope change, and guards late journal completions", () => {
  const page = readFileSync(new URL("../apps/desktop/src/features/companion/CompanionPage.tsx", import.meta.url), "utf8");
  assert.match(page, /const visibleIncomingChatNotice = currentQuestion\(incomingChatNotice\)/);
  assert.match(page, /\{visibleIncomingChatNotice &&/);
  assert.doesNotMatch(page, /\{incomingChatNotice &&/);
  assert.match(page, /incomingChatNotice && !visibleIncomingChatNotice\) setIncomingChatNotice\(null\)/);
  const accessChange = page.slice(page.indexOf("const invalidateTrackedActivity"), page.indexOf("return <main"));
  assert.match(accessChange, /projectAccessEpoch\.current\+\+;[\s\S]*requestEpoch\.current\+\+;[\s\S]*setIncomingChatNotice\(null\)/);
  assert.match(accessChange, /if \(!allowed\)[\s\S]*invalidateTrackedActivity\(\)/);
  const loading = page.slice(page.indexOf("const loadActivity"), page.indexOf("const sendDraft"));
  assert.match(loading, /if \(!stillCurrent\(\)\) return;[\s\S]*result\?\.projectId !== projectId[\s\S]*setActivity\(\{ \.\.\.read/);
  assert.match(loading, /await loadActivity\(run\.projectId\)[\s\S]*if \(!refreshedEvents \|\| !isCurrentCompanionProjectRead\(read, readAccess\(\)\)\) return/);
  assert.match(page, /writeJson\(CHAT_KEY, visibleMessages\.slice/);
  assert.match(page, /const nextMessages = \[\.\.\.visibleMessages, userMessage\]/);
});
