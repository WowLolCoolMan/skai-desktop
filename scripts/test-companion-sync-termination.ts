import assert from "node:assert/strict";
import test from "node:test";
import { createCompanionCallSession, type CompanionCallSession } from "../apps/desktop/src/features/companion/companionCallSession.ts";
import {
  createSupportVoiceCallSession, type SupportVoiceCallSession, type SupportVoiceLocalAdapter,
} from "../apps/desktop/src/features/personas/supportVoiceCallSession.ts";
import type { SupportVoiceCallEvent } from "../apps/desktop/src/features/personas/supportVoiceCallController.ts";

const flush = () => new Promise<void>(resolve => setImmediate(resolve));
type Stop = "end" | "cancel";
const leaseId = "fixture-lease";
const terminalState = (stop: Stop) => stop === "end" ? "ended" : "cancelled";

function fixture() {
  const timers = new Map<() => void, number>();
  const clock = {
    setTimeout(callback: () => void, delay: number) { timers.set(callback, delay); return callback; },
    clearTimeout(handle: unknown) { timers.delete(handle as () => void); },
  };
  const pickupTick = () => {
    for (const [callback, delay] of [...timers]) {
      if (delay !== 0) continue;
      timers.delete(callback);
      callback();
    }
  };
  const operations: string[] = [];
  const released: string[] = [];
  let endPlayback!: () => void;
  const completed = new Promise<void>(resolve => { endPlayback = resolve; });
  const adapter: SupportVoiceLocalAdapter = {
    async prepare(_token, signal) { operations.push("prepare:" + signal.aborted); return ["mic", "moonshine", "model", "speaker"]; },
    startRing(_token, signal) {
      // Record even an already-aborted signal: the caller must not start this resource.
      operations.push("ring:" + signal.aborted);
      return { stop() { operations.push("ring-stop"); }, dispose() { operations.push("ring-dispose"); } };
    },
    async playPickupCue() { operations.push("cue"); },
    async prepareGreeting() {
      operations.push("buffer");
      return { dispose() {}, play() {
        operations.push("play");
        return {
          started: Promise.resolve(), completed,
          cancel() { operations.push("play-cancel"); }, dispose() { operations.push("play-dispose"); },
        };
      } };
    },
    startMicrophone() { operations.push("mic"); },
    cancel() { operations.push("abort"); },
    dispose() { operations.push("dispose"); },
  };
  const companionOptions = {
    clock,
    createVoiceAdapter: () => adapter,
    capacity: {
      async reserve({ modelId }: { modelId: string }) {
        operations.push("reserve");
        return { status: "reserved" as const, reservation: {
          modelId, reservationId: leaseId,
          async prepare() { operations.push("model-prepare"); },
          async createGreeting() { operations.push("model-greeting"); return "Synthetic local greeting."; },
          release() { released.push(leaseId); },
        } };
      },
    },
  };
  return { timers, clock, pickupTick, operations, released, endPlayback, adapter, companionOptions };
}

const startupWork = /^(ring:|prepare:|model-prepare|model-greeting|buffer|play$|mic$)/;
for (const stop of ["end", "cancel"] as const) {
  for (const observer of ["voice event", "snapshot change"] as const) {
    test("Companion " + stop + " during initial connecting " + observer + " stops before all startup work", async () => {
      const f = fixture();
      let call!: CompanionCallSession;
      let stopped: Promise<void> | undefined;
      const stopOnce = () => { stopped ??= call[stop](); };
      call = createCompanionCallSession({
        ...f.companionOptions,
        onVoiceEvent: event => {
          if (observer === "voice event" && event.type === "state" && event.state === "connecting") stopOnce();
        },
        onChange: snapshot => {
          if (observer === "snapshot change" && snapshot.state === "connecting") stopOnce();
        },
      });
      await call.start("synthetic-model");
      assert.ok(stopped, "the callback requested termination");
      await stopped;
      await flush();
      assert.deepEqual(f.operations.filter(op => startupWork.test(op)), [], "no ring, warmup, synthesis or mic after synchronous stop");
      assert.equal(f.timers.size, 0, "terminal startup cannot arm a new timer");
      assert.deepEqual(f.released, [leaseId]);
      assert.equal(call.snapshot.state, terminalState(stop));
      assert.equal(call.snapshot.reservationId, null);
      await call[stop]();
      assert.deepEqual(f.released, [leaseId]);
    });
  }
}

for (const stage of ["connecting", "ring.start", "ring.stop"] as const) {
  test("Support cancellation from " + stage + " cannot continue the interrupted phase", async () => {
    const f = fixture();
    const events: SupportVoiceCallEvent[] = [];
    let session!: SupportVoiceCallSession;
    session = createSupportVoiceCallSession({
      clock: f.clock, adapter: f.adapter,
      onEvent: event => {
        events.push(event);
        if ((event.type === "state" && event.state === "connecting" && stage === "connecting") || event.type === stage) session.cancel();
      },
    });
    session.start();
    await flush();
    f.pickupTick();
    await flush();
    if (stage !== "ring.stop") {
      assert.deepEqual(f.operations.filter(op => startupWork.test(op)), [], "do not call the audio adapter or engines from a cancelled start");
    } else {
      assert.ok(f.operations.includes("ring:false"), "ring was already active before it was interrupted");
      assert.equal(f.operations.filter(op => op === "ring-stop").length, 1);
      assert.equal(f.operations.filter(op => op === "ring-dispose").length, 1);
    }
    assert.equal(events.some(event => event.type === "state" && event.state === "picked-up"), false);
    assert.equal(events.some(event => event.type === "pickup.cue" || event.type === "greeting.request"), false);
    assert.equal(f.operations.includes("mic"), false);
    assert.equal(session.controller.state, "cancelled");
    assert.equal(f.timers.size, 0);
    session.dispose();
  });
}

test("nested end/cancel from speech.cancel emits one cancellation and releases one exact Companion lease", async () => {
  const f = fixture();
  let speechCancels = 0;
  const nested: Promise<void>[] = [];
  let call!: CompanionCallSession;
  call = createCompanionCallSession({
    ...f.companionOptions,
    onVoiceEvent: event => {
      if (event.type !== "speech.cancel") return;
      speechCancels += 1;
      // Cap synthetic recursion so the unfixed controller fails deterministically.
      if (speechCancels <= 4) nested.push(speechCancels % 2 ? call.end() : call.cancel());
    },
  });
  await call.start("synthetic-model");
  await flush();
  f.pickupTick();
  await flush();
  assert.equal(call.snapshot.state, "greeting");
  await call.end();
  await Promise.all(nested);
  f.endPlayback();
  await flush();
  assert.equal(speechCancels, 1);
  assert.equal(f.operations.filter(op => op === "play-cancel").length, 1);
  assert.equal(f.operations.filter(op => op === "abort").length, 1);
  assert.equal(f.operations.includes("mic"), false);
  assert.deepEqual(f.released, [leaseId]);
  assert.equal(call.snapshot.state, "ended", "the first terminal decision wins");
});

test("Support cannot redial from a terminal callback before the old session aborts", async () => {
  const f = fixture();
  let session!: SupportVoiceCallSession;
  let observedRetry: number | undefined;
  session = createSupportVoiceCallSession({
    clock: f.clock, adapter: f.adapter,
    onEvent: event => { if (event.type === "state" && event.state === "ended") observedRetry = session.retry(); },
  });
  const token = session.start();
  session.end();
  assert.equal(observedRetry, token, "reentrant retry cannot allocate another attempt");
  assert.equal(session.controller.state, "ended");
  assert.equal(f.operations.filter(op => op === "abort").length, 1);
  const retry = session.retry();
  assert.ok(retry > token, "an explicit retry after cleanup is still available");
  session.dispose();
});
