import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createActiveSupportReminder, SUPPORT_REMINDER_MS } from "../apps/desktop/src/features/support/activeSupportReminder.ts";

const extension = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === "./activeSupportReminder" ? specifier + ".ts" : specifier, context);
  },
});
const { createSupportSessionStore } = await import("../apps/desktop/src/features/support/supportSessionStore.ts");
extension.deregister();
const interval = SUPPORT_REMINDER_MS;

function fakeClock() {
  let time = 0;
  const jobs = new Map();
  const cancelled = [];
  let key = 0;
  return {
    clock: {
      now: () => time,
      schedule(callback, delay) {
        const ticket = ++key;
        jobs.set(ticket, { callback, due: time + delay });
        return () => { if (jobs.has(ticket)) cancelled.push(jobs.get(ticket).callback); jobs.delete(ticket); };
      },
    },
    get size() { return jobs.size; },
    advance(ms) {
      time += ms;
      for (const [id, job] of [...jobs]) if (job.due <= time) { jobs.delete(id); job.callback(); }
    },
    wakeCancelled() { cancelled.splice(0).forEach(callback => callback()); },
  };
}

test("only foreground chat counts; each 30-minute cadence survives dismiss and repeated focus events", () => {
  const f = fakeClock(), changes = [];
  const reminder = createActiveSupportReminder(f.clock, value => changes.push(value));
  f.advance(interval * 2);
  assert.deepEqual(changes, []);
  reminder.setActive(true);
  f.advance(interval - 1000);
  reminder.setActive(false);
  f.advance(interval * 3);
  f.wakeCancelled();
  assert.equal(f.size, 0);
  assert.deepEqual(changes, []);
  reminder.setActive(true);
  reminder.setActive(true);
  assert.equal(f.size, 1);
  f.advance(999);
  assert.deepEqual(changes, []);
  f.advance(1);
  assert.deepEqual(changes, [true]);
  f.advance(29 * 60_000);
  reminder.dismiss();
  f.advance(59_999);
  assert.deepEqual(changes, [true, false]);
  f.advance(1);
  assert.deepEqual(changes, [true, false, true]);
});

test("a late wake crossing multiple intervals neither stacks warnings nor changes the cadence", () => {
  const f = fakeClock(), changes = [];
  const reminder = createActiveSupportReminder(f.clock, value => changes.push(value));
  reminder.setActive(true);
  f.advance(interval * 4 + 5);
  assert.deepEqual(changes, [true]);
  assert.equal(f.size, 1);
  f.advance(interval);
  assert.deepEqual(changes, [true]);
  reminder.dismiss();
  f.advance(interval - 6);
  assert.deepEqual(changes, [true, false]);
  f.advance(1);
  assert.deepEqual(changes, [true, false, true]);
  reminder.reset();
  f.wakeCancelled();
  f.advance(interval * 4);
  assert.equal(f.size, 0);
  assert.deepEqual(changes, [true, false, true, false]);
});

const route = { model: "fixture-model", provider: "Local API", endpoint: "http://127.0.0.1:40212/v1" };
test("support snapshots are scoped per workspace; discarded and reset replies cannot leak into another conversation", () => {
  const f = fakeClock(), s = createSupportSessionStore(f.clock), otherWorkspace = createSupportSessionStore(f.clock);
  s.add("a", route); s.add("b", route);
  s.setDraft("a", "fixture draft");
  const a = s.beginReply("a");
  assert.equal(s.beginReply("b"), null);
  s.discard("a");
  const b = s.beginReply("b");
  s.finishReply(a, { messages: [{ role: "assistant", content: "stale fixture" }] });
  assert.equal(s.getSnapshot().pending.token, b);
  assert.deepEqual(s.getSnapshot().sessions[0].messages, []);
  assert.deepEqual(otherWorkspace.getSnapshot().sessions, []);
  s.clear();
  s.finishReply(b, { messages: [{ role: "assistant", content: "discarded fixture" }] });
  assert.deepEqual(s.getSnapshot(), { sessions: [], pending: null, reminderVisible: false, optIn: null, action: null });
});

test("failure restores only its session draft, and never overwrites newer text", () => {
  const s = createSupportSessionStore(fakeClock().clock);
  s.add("a", route); s.add("b", route);
  s.setDraft("b", "separate fixture draft");
  const a = s.beginReply("a");
  s.setDraft("a", "new fixture draft");
  s.finishReply(a, { error: "synthetic refusal", attemptedText: "old fixture draft" });
  assert.equal(s.getSnapshot().sessions[1].draft, "new fixture draft");
  assert.equal(s.getSnapshot().sessions[0].draft, "separate fixture draft");
  assert.equal(s.getSnapshot().sessions[0].error, null);
  const b = s.beginReply("b");
  s.finishReply(b, { error: "synthetic refusal", attemptedText: "separate fixture draft" });
  assert.equal(s.getSnapshot().sessions[0].draft, "separate fixture draft");
});
