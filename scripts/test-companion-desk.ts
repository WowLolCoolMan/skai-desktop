import assert from "node:assert/strict";
import test from "node:test";
import { companionProjectThreads } from "../apps/desktop/src/features/companion/companionDeskThreadChoices.ts";
import {
  companionPlanCopy, createCompanionDeskStore, deskThreadIsAllowed, DESK_TEXT_LIMIT,
  type CompanionThreadRef, type DeskAction,
} from "../apps/desktop/src/features/companion/companionDeskStore.ts";

const one = { projectId: "project-a", threadId: "thread-1" } as const;
const two = { projectId: "project-b", threadId: "thread-1" } as const;
const current = (source: CompanionThreadRef) => [one, two].some((item) => item.projectId === source.projectId && item.threadId === source.threadId);
function fixture() {
  let seq = 0;
  const store = createCompanionDeskStore({ nextId: () => `synthetic-${++seq}`, now: () => new Date(1_700_000_000_000 + seq * 1000).toISOString() });
  return { store, run: (action: DeskAction) => store.dispatch(action, current) };
}
const share = (overrides: Partial<Extract<DeskAction, { type: "share-lesson" }>> = {}): Extract<DeskAction, { type: "share-lesson" }> => ({
  type: "share-lesson", source: one, kind: "mistake", prompt: "Check the placeholder.",
  outcome: "The fixture was still empty.", lesson: "Check the result before saying it is done.", explicitlyReviewed: true, ...overrides,
});

test("defaults off; opt-in, pause, resume, off and a fresh session have distinct observable states", () => {
  const { store, run } = fixture();
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications++; });
  assert.deepEqual(store.getSnapshot(), { mode: "off", notes: [], workNotes: [], lessons: [], plans: [], activity: [] });
  assert.equal(run({ type: "set-mode", mode: "paused" }), "not-allowed");
  for (const mode of ["ready", "paused", "ready", "off", "ready"] as const) {
    assert.equal(run({ type: "set-mode", mode }), "ok");
    assert.equal(store.getSnapshot().mode, mode);
  }
  assert.equal(notifications, 5);
  unsubscribe();
  assert.equal(run({ type: "set-mode", mode: "paused" }), "ok");
  assert.equal(notifications, 5, "unmount unsubscribes");
  assert.equal(fixture().store.getSnapshot().mode, "off", "restart cannot resume");
});

test("catalog returns only the granted standard project’s thread title and ID, never contents", () => {
  const rejectRead = () => { throw new Error("private content read"); };
  const ordinary = { id: "thread-1", title: "Allowed title", projectId: "project-a", archived: false,
    get messages() { return rejectRead(); }, get attachments() { return rejectRead(); } };
  const personal = { id: "private", projectId: null, archived: false, get title() { return rejectRead(); } };
  const unrelated = { id: "elsewhere", projectId: "project-b", archived: false, get title() { return rejectRead(); } };
  const support = { id: "not-personal", projectId: "project-a", archived: false, personaSourceMode: "local-support", get title() { return rejectRead(); } };
  const personaGroup = { id: "group", projectId: "project-a", archived: false, isPersonaGroup: true, get title() { return rejectRead(); } };
  const archived = { id: "old", projectId: "project-a", archived: true, get title() { return rejectRead(); } };
  const deniedCatalog = new Proxy([ordinary], { get: rejectRead });
  assert.deepEqual(companionProjectThreads(deniedCatalog, "project-a", ["project-b"]), []);
  assert.deepEqual(companionProjectThreads(deniedCatalog, "project-a", "contains-project-a-but-is-not-a-grant-list" as unknown as string[]), []);
  assert.deepEqual(companionProjectThreads([personal, unrelated, support, personaGroup, archived, ordinary], "project-a", ["project-a", "project-b"]), [{ id: "thread-1", title: "Allowed title" }]);
});

test("share needs explicit review, the exact pair and a current grant", () => {
  const { store, run } = fixture();
  assert.equal(run(share({ explicitlyReviewed: false })), "review-required");
  assert.equal(run(share({ source: { projectId: one.projectId, threadId: "not-selected" } })), "not-allowed");
  assert.equal(run(share({ source: { projectId: "personal", threadId: one.threadId } })), "not-allowed");
  assert.equal(store.dispatch(share(), (ref) => ref.projectId === two.projectId), "not-allowed");
  assert.equal(deskThreadIsAllowed(one, () => { throw new Error("unavailable catalog"); }), false);
  assert.deepEqual(store.getSnapshot().activity, []);
  assert.equal(run(share()), "ok");
  assert.equal(store.getSnapshot().lessons[0].evidence, "user-reported");
});

test("preview shares only the two source IDs and texts exactly reviewed; no thread or attachment spread", () => {
  const { store, run } = fixture();
  const source = { ...one, get privateHistory() { throw new Error("history read"); } };
  const action = { ...share({ source, prompt: "  Curated excerpt  " }), get attachments() { throw new Error("attachment read"); } };
  assert.equal(run(action), "ok");
  const item = store.getSnapshot().lessons[0];
  assert.deepEqual(Object.keys(item).sort(), ["at", "evidence", "id", "kind", "lesson", "outcome", "prompt", "source"]);
  assert.equal(item.prompt, "Curated excerpt");
  assert.deepEqual(item.source, one);
  assert.equal(store.getSnapshot().activity[0].kind, "share-lesson");
  assert.doesNotMatch(JSON.stringify(store.getSnapshot().activity), /Curated|project-a|thread-1/);
});

test("rejects oversized, blank, malformed and obvious sensitive input without a write or activity", () => {
  const { store, run } = fixture();
  assert.equal(run({ type: "add-note", text: " " }), "invalid-text");
  assert.equal(run(share({ outcome: "x".repeat(DESK_TEXT_LIMIT + 1) })), "invalid-text");
  assert.equal(run(share({ lesson: "bad" + String.fromCharCode(0) })), "invalid-text");
  assert.equal(run(share({ prompt: "api key = invented" })), "possible-secret");
  assert.equal(run(share({ outcome: "example https://fixture:invented@invalid.example" })), "possible-secret");
  assert.equal(run({ type: "add-note", text: "password: synthetic-only" }), "possible-secret");
  assert.deepEqual(store.getSnapshot().notes, []);
  assert.deepEqual(store.getSnapshot().lessons, []);
  assert.deepEqual(store.getSnapshot().activity, []);
});

test("writes outward Companion journal receipts only while opted in, without copying lesson text", () => {
  const { store, run } = fixture();
  assert.equal(run(share({ prompt: "invented exact words" })), "ok");
  assert.deepEqual(store.getSnapshot().workNotes, []);
  run({ type: "set-mode", mode: "ready" });
  const lesson = store.getSnapshot().lessons[0];
  assert.equal(run({ type: "draft-plan", lessonId: lesson.id }), "ok");
  const draft = store.getSnapshot().plans[0];
  assert.deepEqual(Object.keys(store.getSnapshot().workNotes[0]).sort(), ["at", "id", "kind", "projectId"]);
  assert.equal(store.getSnapshot().workNotes[0].kind, "prepared-draft");
  run({ type: "set-mode", mode: "paused" });
  assert.equal(run({ type: "decide-plan", id: draft.id, decision: "approved", reviewedExactPlan: true }), "ok");
  assert.equal(store.getSnapshot().workNotes.length, 1);
  run({ type: "set-mode", mode: "ready" });
  assert.equal(run(share({ source: two })), "ok");
  assert.equal(store.getSnapshot().workNotes.length, 2);
  assert.equal(store.getSnapshot().workNotes[0].kind, "reviewed-lesson");
  assert.doesNotMatch(JSON.stringify(store.getSnapshot().workNotes), /invented exact words|placeholder/);
});

test("proposals bind to the immutable draft and project, never mutate an actual task or permission", () => {
  const { store, run } = fixture();
  run(share());
  const lesson = store.getSnapshot().lessons[0];
  assert.match(companionPlanCopy(lesson.kind).title, /what went wrong/);
  assert.equal(store.dispatch({ type: "draft-plan", lessonId: lesson.id }, () => false), "not-allowed");
  assert.equal(run({ type: "draft-plan", lessonId: lesson.id }), "ok");
  assert.equal(run({ type: "draft-plan", lessonId: lesson.id }), "already-drafted");
  const draft = store.getSnapshot().plans[0];
  assert.equal(draft.decision, "draft");
  assert.equal(run({ type: "decide-plan", id: "not-the-current-draft", decision: "approved", reviewedExactPlan: true }), "not-found");
  assert.equal(run({ type: "decide-plan", id: draft.id, decision: "approved", reviewedExactPlan: false }), "review-required");
  const approval = { type: "decide-plan", id: draft.id, decision: "approved", reviewedExactPlan: true } as const;
  assert.equal(store.dispatch(approval, () => false), "not-allowed");
  assert.equal(run(approval), "ok");
  assert.equal(run(approval), "not-found");
  assert.equal(run({ ...approval, decision: "declined" }), "not-found");
  assert.deepEqual(Object.keys(store.getSnapshot().plans[0]).sort(), ["at", "decidedAt", "decision", "id", "kind", "lessonId"]);
  assert.equal(store.getSnapshot().plans[0].decision, "approved");
});

test("decline works without checking approval; deletion requires a new explicit draft and review", () => {
  const { store, run } = fixture();
  run(share({ kind: "worked" }));
  const lessonId = store.getSnapshot().lessons[0].id;
  run({ type: "draft-plan", lessonId });
  const first = store.getSnapshot().plans[0];
  assert.equal(run({ type: "decide-plan", id: first.id, decision: "declined", reviewedExactPlan: false }), "ok");
  assert.equal(store.getSnapshot().plans[0].decision, "declined");
  assert.equal(run({ type: "delete-plan", id: first.id }), "ok");
  assert.equal(run({ type: "draft-plan", lessonId }), "ok");
  const second = store.getSnapshot().plans[0];
  assert.notEqual(first.id, second.id);
  assert.equal(run({ type: "decide-plan", id: first.id, decision: "approved", reviewedExactPlan: true }), "not-found");
  assert.equal(second.decision, "draft");
});

test("one project revoke purges its notes, lessons and approvals without deleting another project", () => {
  const { store, run } = fixture();
  run({ type: "set-mode", mode: "ready" });
  run({ type: "add-note", text: "General synthetic note" });
  run(share({ prompt: "never keep project A" }));
  run(share({ source: two, prompt: "project B note" }));
  const [itemB, itemA] = store.getSnapshot().lessons;
  run({ type: "draft-plan", lessonId: itemA.id });
  const planA = store.getSnapshot().plans[0];
  run({ type: "decide-plan", id: planA.id, decision: "approved", reviewedExactPlan: true });
  run({ type: "draft-plan", lessonId: itemB.id });
  store.revokeProject(one.projectId);
  const snapshot = store.getSnapshot();
  assert.deepEqual(snapshot.lessons.map(({ id }) => id), [itemB.id]);
  assert.deepEqual(snapshot.plans.map(({ lessonId }) => lessonId), [itemB.id]);
  assert(snapshot.workNotes.every((note) => note.projectId === two.projectId));
  assert.doesNotMatch(JSON.stringify(snapshot), /never keep project A|project-a/);
  assert.equal(snapshot.notes[0].text, "General synthetic note");
  assert.equal(run({ type: "decide-plan", id: planA.id, decision: "approved", reviewedExactPlan: true }), "not-found");
});

test("data deletes do not copy removed text into activity; clear resets each surface", () => {
  const { store, run } = fixture();
  run({ type: "set-mode", mode: "ready" });
  run({ type: "add-note", text: "Delete sentinel" });
  run(share());
  const lesson = store.getSnapshot().lessons[0];
  run({ type: "draft-plan", lessonId: lesson.id });
  const note = store.getSnapshot().notes[0];
  const workNote = store.getSnapshot().workNotes[0];
  assert.equal(run({ type: "delete-note", id: note.id }), "ok");
  assert.equal(run({ type: "delete-work-note", id: workNote.id }), "ok");
  assert.equal(run({ type: "delete-lesson", id: lesson.id }), "ok");
  assert.deepEqual(store.getSnapshot().plans, []);
  assert(!store.getSnapshot().workNotes.some(({ id }) => id === workNote.id));
  assert.doesNotMatch(JSON.stringify(store.getSnapshot()), /Delete sentinel|Check the placeholder/);
  run({ type: "clear-activity" });
  assert.deepEqual(store.getSnapshot().activity, []);
  run({ type: "reset" });
  assert.deepEqual(store.getSnapshot(), fixture().store.getSnapshot());
});

test("logs and Companion work notes have a bounded rolling history; manual notes are kept when full", () => {
  const { store, run } = fixture();
  run({ type: "set-mode", mode: "ready" });
  for (let i = 0; i < 24; i++) {
    assert.equal(run(share({ prompt: `synthetic prompt ${i}` })), "ok");
    assert.equal(run({ type: "add-note", text: `synthetic note ${i}` }), "ok");
  }
  assert.equal(store.getSnapshot().workNotes.length, 12);
  assert.equal(store.getSnapshot().activity.length, 40);
  assert.equal(run(share()), "limit");
  assert.equal(run({ type: "add-note", text: "One too many" }), "limit");
  assert.equal(store.getSnapshot().notes.at(-1)?.text, "synthetic note 0");
});
