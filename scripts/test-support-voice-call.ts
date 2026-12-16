import assert from "node:assert/strict";
import { createSupportVoiceCallController, type SupportVoiceCallEvent } from "../apps/desktop/src/features/personas/supportVoiceCallController.ts";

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
      const due = [...this.timers.entries()]
        .filter(([, timer]) => timer.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.now = due[1].at;
      this.timers.delete(due[0]);
      due[1].callback();
    }
    this.now = target;
  };
  get size() { return this.timers.size; }
}

const ready = (controller: ReturnType<typeof createSupportVoiceCallController>, token: number) => {
  for (const kind of ["mic", "moonshine", "model", "speaker", "greeting-buffer"] as const) controller.markReady(kind, token);
};

function coldStart() {
  const clock = new FakeClock();
  const events: SupportVoiceCallEvent[] = [];
  const controller = createSupportVoiceCallController({ clock, onEvent: event => events.push(event) });
  const token = controller.start();
  assert.equal(controller.state, "connecting");
  assert.equal(controller.canCapture, false);
  assert.deepEqual(events.map(event => event.type), ["state", "ring.start"]);
  clock.tick(5_000);
  assert.equal(controller.state, "connecting");
  ready(controller, token);
  assert.equal(controller.state, "connecting", "warm readiness must wait for a render tick");
  clock.tick(0);
  assert.equal(controller.state, "picked-up");
  assert.deepEqual(events.map(event => event.type), ["state", "ring.start", "ring.stop", "state", "pickup.cue", "greeting.request"]);
  controller.greetingStarted(token);
  assert.equal(controller.state, "greeting");
  assert.equal(controller.canCapture, false);
  controller.greetingEnded(token);
  assert.equal(controller.state, "starting-capture");
  assert.equal(controller.canCapture, false);
  controller.captureReady(token);
  assert.equal(controller.state, "listening");
  assert.equal(controller.canCapture, true);
  assert.equal(events.at(-2)?.type, "mic.start");
  assert.equal(clock.size, 0);
}

function cancelAndStaleCallback() {
  const clock = new FakeClock();
  const events: SupportVoiceCallEvent[] = [];
  const controller = createSupportVoiceCallController({ clock, onEvent: event => events.push(event) });
  const first = controller.start();
  controller.cancel();
  assert.equal(controller.state, "cancelled");
  ready(controller, first);
  clock.tick(0);
  assert.equal(controller.state, "cancelled");
  const second = controller.retry();
  assert.ok(second > first);
  controller.greetingEnded(first);
  assert.equal(controller.state, "connecting");
  assert.equal(events.filter(event => event.type === "pickup.cue").length, 0);
}

function timeoutAndRetry() {
  const clock = new FakeClock();
  const events: SupportVoiceCallEvent[] = [];
  const controller = createSupportVoiceCallController({ clock, timeoutMs: 15_000, onEvent: event => events.push(event) });
  const first = controller.start();
  clock.tick(15_000);
  assert.equal(controller.state, "failed");
  assert.equal(events.at(-2)?.type, "timeout");
  assert.equal(clock.size, 0);
  const second = controller.retry();
  assert.ok(second > first);
  controller.markReady("mic", first);
  assert.equal(controller.state, "connecting");
  assert.equal(controller.token, second);
}

function mutedSoundsAndEndDuringGreeting() {
  const clock = new FakeClock();
  const events: SupportVoiceCallEvent[] = [];
  const controller = createSupportVoiceCallController({ clock, onEvent: event => events.push(event) });
  const token = controller.start();
  controller.setCallSoundsEnabled(false);
  ready(controller, token);
  clock.tick(0);
  assert.equal(controller.state, "picked-up");
  assert.equal(events.filter(event => event.type === "ring.stop").length, 1, "muting during Connecting must stop the active ring");
  assert.equal(events.filter(event => event.type === "pickup.cue").length, 0);
  controller.greetingStarted(token);
  controller.end();
  controller.greetingEnded(token);
  assert.equal(controller.state, "ended");
  assert.equal(controller.canCapture, false);
  assert.equal(events.filter(event => event.type === "mic.start").length, 0);
}

coldStart();
cancelAndStaleCallback();
timeoutAndRetry();
mutedSoundsAndEndDuringGreeting();
console.log("support voice call controller tests passed: cold/warm gate -> cancel/stale -> timeout/retry -> mute/end");
