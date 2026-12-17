import assert from "node:assert/strict";
import {
  createSupportVoiceCallSession,
  createValidatedLocalSupportVoiceAdapter,
  type PreparedSupportVoiceGreeting,
  type SupportVoiceLocalAdapter,
  type SupportVoicePlayback,
  type SupportVoiceRing,
} from "../apps/desktop/src/features/personas/supportVoiceCallSession.ts";
import type { SupportVoiceCallEvent } from "../apps/desktop/src/features/personas/supportVoiceCallController.ts";

class FakeClock {
  now = 0;
  private nextId = 1;
  private timers = new Map<number, { at: number; callback: () => void }>();
  setTimeout = (callback: () => void, delayMs: number) => {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + delayMs, callback });
    return id;
  };
  clearTimeout = (handle: unknown) => { this.timers.delete(handle as number); };
  tick = (durationMs: number) => {
    const target = this.now + durationMs;
    while (true) {
      const due = [...this.timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.now = due[1].at;
      this.timers.delete(due[0]);
      due[1].callback();
    }
    this.now = target;
  };
}

class Deferred<T> {
  readonly promise: Promise<T>;
  resolve!: (value: T) => void;
  reject!: (error: unknown) => void;
  constructor() {
    this.promise = new Promise<T>((resolve, reject) => { this.resolve = resolve; this.reject = reject; });
  }
}

const flush = async () => { await new Promise<void>(resolve => setImmediate(resolve)); };
const ready = ["mic", "moonshine", "model", "speaker"] as const;

function syntheticAdapter({ stallGreeting = false, stallPickup = false } = {}) {
  const events: string[] = [];
  const prepares: Deferred<readonly ["mic", "moonshine", "model", "speaker"]>[] = [];
  const greetings: Array<{ started: Deferred<void>; completed: Deferred<void>; cancelled: number; disposed: number }> = [];
  const pickups: Array<{ gate: Deferred<void>; signal: AbortSignal }> = [];
  const buffers: Array<{ gate: Deferred<PreparedSupportVoiceGreeting>; value: PreparedSupportVoiceGreeting; signal: AbortSignal; disposed: number }> = [];
  let micStarts = 0;
  let cancelled = 0;
  let disposed = 0;
  const adapter: SupportVoiceLocalAdapter = {
    prepare: async () => {
      const deferred = new Deferred<readonly ["mic", "moonshine", "model", "speaker"]>();
      prepares.push(deferred);
      return deferred.promise;
    },
    startRing: () => {
      events.push("ring.start");
      let active = true;
      const resource: SupportVoiceRing = {
        stop: () => { if (active) { active = false; events.push("ring.stop"); } },
        dispose: () => { active = false; events.push("ring.dispose"); },
      };
      return resource;
    },
    playPickupCue: (_token, signal) => {
      events.push("pickup");
      const gate = new Deferred<void>();
      pickups.push({ gate, signal });
      if (!stallPickup) gate.resolve();
      return gate.promise;
    },
    prepareGreeting: (_text, _token, signal) => {
      const gate = new Deferred<PreparedSupportVoiceGreeting>();
      const value: PreparedSupportVoiceGreeting = {
        play: () => {
          events.push("greeting.play");
          const started = new Deferred<void>();
          const completed = new Deferred<void>();
          const item = { started, completed, cancelled: 0, disposed: 0 };
          greetings.push(item);
          started.resolve();
          return {
            started: started.promise,
            completed: completed.promise,
            cancel: () => { item.cancelled += 1; },
            dispose: () => { item.disposed += 1; },
          } satisfies SupportVoicePlayback;
        },
        dispose: () => { buffer.disposed += 1; },
      };
      const buffer = { gate, value, signal, disposed: 0 };
      buffers.push(buffer);
      if (!stallGreeting) gate.resolve(value);
      return gate.promise;
    },
    startMicrophone: () => { micStarts += 1; events.push("mic.start"); },
    cancel: () => { cancelled += 1; },
    dispose: () => { disposed += 1; },
  };
  return { adapter, events, prepares, buffers, pickups, greetings, get micStarts() { return micStarts; }, get cancelled() { return cancelled; }, get disposed() { return disposed; } };
}

async function keepsRingingWhileGreetingStalls() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter({ stallGreeting: true, stallPickup: true });
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock });
  session.start();
  synthetic.prepares[0].resolve(ready);
  await flush();
  clock.tick(0);
  await flush();
  assert.equal(session.controller.state, "connecting", "engine readiness alone must not pick up before the greeting is playable");
  assert.deepEqual(synthetic.events, ["ring.start"]);
  assert.equal(synthetic.micStarts, 0);
  const firstBuffer = synthetic.buffers[0];
  firstBuffer.gate.resolve(firstBuffer.value);
  await flush();
  clock.tick(0);
  await flush();
  assert.equal(session.controller.state, "picked-up");
  assert.deepEqual(synthetic.events, ["ring.start", "ring.stop", "ring.dispose", "pickup"]);
  assert.equal(synthetic.micStarts, 0);
  synthetic.pickups[0].gate.resolve();
  await flush();
  assert.equal(session.controller.state, "greeting");
  assert.equal(synthetic.micStarts, 0);
  synthetic.greetings[0].completed.resolve();
  await flush();
  assert.equal(session.controller.state, "listening");
  assert.deepEqual(synthetic.events.slice(-3), ["pickup", "greeting.play", "mic.start"]);
  session.end();
}

async function stalledBufferTimeoutAndLateReadiness() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter({ stallGreeting: true });
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock, timeoutMs: 1_000 });
  const first = session.start();
  synthetic.prepares[0].resolve(ready);
  await flush();
  clock.tick(1_000);
  await flush();
  assert.equal(session.controller.state, "failed");
  assert.deepEqual(synthetic.events, ["ring.start", "ring.stop", "ring.dispose"]);
  const stale = synthetic.buffers[0];
  assert.equal(stale.signal.aborted, true);
  assert.ok(session.retry() > first);
  stale.gate.resolve(stale.value);
  synthetic.prepares[1].resolve(ready);
  await flush();
  clock.tick(0);
  assert.equal(stale.disposed, 1);
  assert.equal(session.controller.state, "connecting");
  assert.equal(synthetic.pickups.length, 0);
  const current = synthetic.buffers[1];
  current.gate.reject(new Error("Synthetic decode failure"));
  await flush();
  assert.equal(session.controller.state, "failed");
  assert.equal(synthetic.events.filter(event => event === "ring.stop").length, 2);
  assert.equal(synthetic.micStarts, 0);
}

async function cancelledPickupCannotStartGreetingOnRetry() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter({ stallPickup: true });
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock });
  const first = session.start();
  assert.equal(session.start(), first, "repeated Call must keep the active token");
  assert.equal(session.retry(), first, "retry while Connecting must not supersede preparation");
  assert.equal(synthetic.prepares.length, 1);
  synthetic.prepares[0].resolve(ready);
  await flush();
  clock.tick(0);
  assert.equal(session.controller.state, "picked-up");
  session.cancel();
  assert.equal(synthetic.pickups[0].signal.aborted, true);
  assert.ok(session.retry() > first);
  synthetic.pickups[0].gate.resolve();
  await flush();
  assert.equal(synthetic.greetings.length, 0);
  assert.equal(synthetic.micStarts, 0);
  assert.equal(session.controller.state, "connecting");
  session.cancel();
}

async function coldWarmPlaybackGate() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const events: SupportVoiceCallEvent[] = [];
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock, onEvent: event => events.push(event) });
  const token = session.start();
  assert.equal(session.controller.state, "connecting");
  assert.equal(synthetic.prepares.length, 1);
  synthetic.prepares[0].resolve(["mic", "moonshine", "model", "speaker"]);
  await flush();
  assert.equal(session.controller.state, "connecting", "readiness must still yield a Connecting render tick");
  clock.tick(0);
  await flush();
  assert.equal(session.controller.state, "greeting");
  assert.equal(synthetic.micStarts, 0);
  synthetic.greetings[0].completed.resolve();
  await flush();
  assert.equal(session.controller.state, "listening");
  assert.equal(synthetic.micStarts, 1);
  assert.equal(synthetic.greetings[0].disposed, 1);
  assert.deepEqual(events.map(event => event.type).filter(type => ["ring.stop", "pickup.cue", "greeting.request", "mic.start"].includes(type)), ["ring.stop", "pickup.cue", "greeting.request", "mic.start"]);
  assert.equal(token, session.controller.token);
}

async function cancelTimeoutMuteAndStaleCompletion() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock, timeoutMs: 1_000 });
  const first = session.start();
  session.setCallSoundsEnabled(false);
  assert.equal(synthetic.events.includes("ring.start"), true);
  assert.equal(synthetic.events.includes("ring.stop"), true);
  session.cancel();
  synthetic.prepares[0].resolve(["mic", "moonshine", "model", "speaker"]);
  await flush();
  clock.tick(0);
  assert.equal(session.controller.state, "cancelled");
  assert.equal(synthetic.greetings.length, 0);
  const second = session.retry();
  assert.ok(second > first);
  clock.tick(1_000);
  await flush();
  assert.equal(session.controller.state, "failed");
  assert.ok(synthetic.cancelled > 0);
  assert.equal(synthetic.greetings.length, 0);
  assert.equal(synthetic.disposed, 0, "session remains retryable after timeout; adapter disposal belongs to final dispose");
}

async function oldTokenCompletionCannotOpenMic() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock });
  const first = session.start();
  synthetic.prepares[0].resolve(["mic", "moonshine", "model", "speaker"]);
  await flush();
  clock.tick(0);
  await flush();
  assert.equal(session.controller.state, "greeting");
  const oldGreeting = synthetic.greetings[0];
  session.cancel();
  const second = session.retry();
  synthetic.prepares[1].resolve(["mic", "moonshine", "model", "speaker"]);
  await flush();
  clock.tick(0);
  await flush();
  oldGreeting.completed.resolve();
  await flush();
  assert.equal(session.controller.token, second);
  assert.equal(session.controller.state, "greeting");
  assert.equal(synthetic.micStarts, 0);
  assert.equal(synthetic.greetings[1].disposed, 0, "a stale completion must never dispose the new call's playback");
  synthetic.greetings[1].completed.resolve();
  await flush();
  assert.equal(synthetic.micStarts, 1);
  assert.ok(first < second);
}

async function startedGreetingMustCompleteBeforeItsOwnDeadline() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const pendingGreetingTimers: Array<() => void> = [];
  const events: SupportVoiceCallEvent[] = [];
  const greetingTimeoutMs = 100;
  const session = createSupportVoiceCallSession({
    adapter: synthetic.adapter,
    clock: {
      setTimeout: (callback, ms) => {
        if (ms === greetingTimeoutMs) pendingGreetingTimers.push(callback);
        return clock.setTimeout(callback, ms);
      },
      clearTimeout: clock.clearTimeout,
    },
    timeoutMs: 1_000,
    greetingTimeoutMs,
    onEvent: event => events.push(event),
  });
  const warmAndStart = async () => {
    const token = session.start();
    clock.tick(500);
    synthetic.prepares.at(-1)!.resolve(ready);
    await flush();
    clock.tick(0);
    await flush();
    assert.equal(session.controller.state, "greeting");
    return token;
  };

  const first = await warmAndStart();
  const oldGreeting = synthetic.greetings[0];
  clock.tick(greetingTimeoutMs - 1);
  assert.equal(session.controller.state, "greeting", "playback gets its own budget after the speaker starts");
  clock.tick(1);
  await flush();
  assert.equal(session.controller.state, "failed", "a started greeting without completion must time out");
  assert.deepEqual(events.filter(event => event.type === "error"), [
    { type: "error", token: first, message: "Local greeting playback did not finish in time." },
  ]);
  assert.equal(oldGreeting.cancelled, 1);
  assert.equal(oldGreeting.disposed, 1);
  assert.equal(synthetic.micStarts, 0);

  const second = await warmAndStart();
  assert.ok(second > first);
  // Simulate a dequeued callback that outlives clearTimeout and the old playback.
  pendingGreetingTimers[0]();
  oldGreeting.completed.resolve();
  await flush();
  assert.equal(session.controller.state, "greeting", "old deadline and completion cannot change the new call");
  assert.equal(synthetic.greetings[1].disposed, 0);
  assert.equal(synthetic.micStarts, 0);
  clock.tick(greetingTimeoutMs - 1);
  synthetic.greetings[1].completed.resolve();
  await flush();
  assert.equal(session.controller.state, "listening");
  assert.equal(synthetic.micStarts, 1);
  clock.tick(greetingTimeoutMs);
  assert.equal(session.controller.state, "listening", "successful playback clears its deadline before capture");
  assert.equal(events.filter(event => event.type === "error").length, 1);
  session.end();
  session.dispose();
}

async function cancelDuringGreetingStopsStreamingBeforeMic() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const events: SupportVoiceCallEvent[] = [];
  const session = createSupportVoiceCallSession({ adapter: synthetic.adapter, clock, greetingTimeoutMs: 25, onEvent: event => events.push(event) });
  session.start();
  synthetic.prepares[0].resolve(["mic", "moonshine", "model", "speaker"]);
  await flush();
  clock.tick(0);
  await flush();
  assert.equal(session.controller.state, "greeting");
  const greeting = synthetic.greetings[0];
  session.cancel();
  assert.equal(session.controller.state, "cancelled");
  assert.equal(greeting.cancelled, 1, "cancelling during greeting must cancel local playback");
  greeting.completed.resolve();
  await flush();
  assert.equal(session.controller.state, "cancelled");
  assert.equal(synthetic.micStarts, 0, "a cancelled greeting must never open the microphone");
  assert.ok(events.some(event => event.type === "speech.cancel"), "cancellation must emit a speech cancel event");
  clock.tick(25);
  assert.equal(session.controller.state, "cancelled");
  assert.equal(events.filter(event => event.type === "error").length, 0, "cancel clears the greeting deadline rather than reporting a timeout");
}

function absentLocalDependencyFailsVisibly() {
  assert.throws(() => createValidatedLocalSupportVoiceAdapter({}), /Local Support voice is unavailable/);
}

await coldWarmPlaybackGate();
await cancelTimeoutMuteAndStaleCompletion();
await oldTokenCompletionCannotOpenMic();
await startedGreetingMustCompleteBeforeItsOwnDeadline();
await cancelDuringGreetingStopsStreamingBeforeMic();
await keepsRingingWhileGreetingStalls();
await stalledBufferTimeoutAndLateReadiness();
await cancelledPickupCannotStartGreetingOnRetry();
absentLocalDependencyFailsVisibly();
console.log("support voice session passed: playable buffer gate, single pickup, greeting completion deadline, timeout and decode failure, cancellation, stale callback isolation, and microphone gating");

async function captureAcknowledgementBoundary() {
  const clock = new FakeClock();
  const synthetic = syntheticAdapter();
  const pending: Array<{ gate: Deferred<void>; signal: AbortSignal }> = [];
  let failImmediately = false;
  synthetic.adapter.startMicrophone = (_token, signal) => {
    if (failImmediately) throw new Error("fixture could not start local capture");
    const gate = new Deferred<void>();
    pending.push({ gate, signal });
    return gate.promise;
  };
  const errors: string[] = [];
  const session = createSupportVoiceCallSession({
    adapter: synthetic.adapter, clock, captureTimeoutMs: 25,
    onEvent: event => { if (event.type === "error") errors.push(event.message); },
  });
  const throughGreeting = async (attempt: number, begin: () => number) => {
    const token = begin();
    assert.equal(pending.length, attempt, "no passive capture during prepare");
    synthetic.prepares.at(-1)!.resolve(ready);
    await flush();
    clock.tick(0);
    await flush();
    assert.equal(session.controller.state, "greeting");
    assert.equal(pending.length, attempt, "no capture before greeting ends");
    synthetic.greetings.at(-1)!.completed.resolve();
    await flush();
    return token;
  };
  assert.equal(pending.length, 0, "constructing the session does not start capture");
  const first = await throughGreeting(0, session.start);
  assert.equal(session.controller.canCapture, false, "must not advertise listening before capture acknowledges");
  assert.equal(session.controller.state, "starting-capture");
  assert.equal(session.start(), first, "double click does not start another session while capture starts");
  session.end();
  assert.equal(pending[0].signal.aborted, true);
  pending[0].gate.resolve();
  await flush();
  assert.equal(session.controller.state, "ended", "late success after end remains ended");

  await throughGreeting(1, session.retry);
  clock.tick(25);
  assert.equal(session.controller.state, "failed", "capture startup has its own deadline");
  assert.match(errors.at(-1)!, /did not start in time/);
  assert.equal(pending[1].signal.aborted, true);

  await throughGreeting(2, session.retry);
  pending[1].gate.resolve();
  await flush();
  assert.equal(session.controller.state, "starting-capture", "previous attempt cannot mark the new call ready");
  pending[2].gate.resolve();
  await flush();
  assert.equal(session.controller.state, "listening");
  assert.equal(session.controller.canCapture, true);
  clock.tick(25);
  assert.equal(session.controller.state, "listening", "capture deadline is cleared on acknowledgement");
  session.end();

  failImmediately = true;
  await throughGreeting(3, session.retry);
  assert.equal(session.controller.state, "failed");
  assert.match(errors.at(-1)!, /could not start local capture/);
  assert.equal(session.controller.canCapture, false);
  session.dispose();
  console.log("capture ack regression passed: passive guard, active start dedupe, late end/retry, capture deadline, successful ack, immediate failure");
}

await captureAcknowledgementBoundary();
