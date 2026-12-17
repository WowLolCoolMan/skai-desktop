import assert from "node:assert/strict";
import test from "node:test";
import {
  createCompanionCallSession,
  type CompanionCallSession,
  type CompanionCallSnapshot,
} from "../apps/desktop/src/features/companion/companionCallSession.ts";
import type { SupportVoiceCallEvent } from "../apps/desktop/src/features/personas/supportVoiceCallController.ts";

const leaseId = "synthetic-lease-A";
const unavailablePayload = /invented-adapter-detail|invented-host-detail/;
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function fixture(release: () => Promise<void> | void, observe?: (event: SupportVoiceCallEvent, call: CompanionCallSession) => void) {
  const playback = deferred();
  const requests: string[] = [];
  const released: string[] = [];
  const snapshots: CompanionCallSnapshot[] = [];
  const events: SupportVoiceCallEvent[] = [];
  let readyTick: (() => void) | undefined;
  let onCaptureLoss: ((source: "microphone" | "recognition") => void) | undefined;
  let disposeCount = 0;
  let micStarts = 0;
  let playbackCancels = 0;
  let playbackDisposes = 0;
  const call = createCompanionCallSession({
    clock: {
      setTimeout(callback, delay) { if (delay === 0) readyTick = callback; return callback; },
      clearTimeout(handle) { if (readyTick === handle) readyTick = undefined; },
    },
    onChange: snapshot => snapshots.push(snapshot),
    onVoiceEvent: event => { events.push(event); observe?.(event, call); },
    capacity: {
      async reserve({ modelId }) {
        requests.push(modelId);
        return {
          status: "reserved",
          reservation: {
            reservationId: leaseId,
            modelId,
            async prepare() {},
            async createGreeting() { return "Synthetic greeting."; },
            release() {
              released.push(leaseId);
              return release();
            },
          },
        };
      },
    },
    createVoiceAdapter: () => ({
      async prepare() { return ["mic", "moonshine", "model", "speaker"]; },
      startRing() { return { stop() {}, dispose() {} }; },
      async playPickupCue() {},
      async prepareGreeting() {
        return {
          play: () => ({
            started: Promise.resolve(),
            completed: playback.promise,
            cancel() { playbackCancels += 1; },
            dispose() { playbackDisposes += 1; },
          }),
          dispose() {},
        };
      },
      startMicrophone(_token, signal, loss) {
        assert.equal(signal.aborted, false);
        micStarts += 1;
        onCaptureLoss = loss;
      },
      cancel() {},
      dispose() {
        disposeCount += 1;
        throw new Error("invented-adapter-detail must never be displayed");
      },
    }),
  });
  return {
    call, playback, requests, released, snapshots, events,
    startLoss: () => onCaptureLoss?.("recognition"),
    async startGreeting(expectedState: "greeting" | "releasing" = "greeting") {
      await call.start("synthetic-model-A");
      await flush();
      assert.ok(readyTick);
      readyTick();
      await flush();
      assert.equal(call.snapshot.state, expectedState);
      assert.equal(call.snapshot.reservationId, leaseId);
    },
    get disposeCount() { return disposeCount; },
    get micStarts() { return micStarts; },
    get playbackCancels() { return playbackCancels; },
    get playbackDisposes() { return playbackDisposes; },
  };
}

test("throwing disposal still attempts the exact lease release and blocks redial through delayed acknowledgement", async () => {
  const ack = deferred();
  const h = fixture(() => ack.promise);
  await h.startGreeting();
  const ending = h.call.end().then(() => "settled", () => "rejected");
  await flush();
  assert.deepEqual(h.released, [leaseId], "dispose fault must not short-circuit release of the owned lease");
  assert.equal(h.call.snapshot.state, "releasing");
  assert.equal(h.call.snapshot.reservationId, leaseId, "do not clear lease ownership before the ACK");
  await h.call.start("synthetic-model-B");
  assert.deepEqual(h.requests, ["synthetic-model-A"]);
  assert.equal(await h.call.retryRelease(), false, "do not double-release while acknowledgement is pending");

  const eventCount = h.events.length;
  h.playback.resolve();
  await flush();
  assert.equal(h.events.length, eventCount, "late playback completion does not reopen capture or publish current events");
  assert.equal(h.micStarts, 0);
  ack.resolve();
  assert.equal(await ending, "settled", "no unhandled disposer error escapes hangup");
  assert.equal(h.call.snapshot.state, "cleanup-failed");
  assert.equal(h.call.snapshot.reservationId, null);
  assert.match(h.call.snapshot.message, /local audio cleanup/i);
  assert.doesNotMatch(JSON.stringify(h.snapshots), unavailablePayload);
  await h.call.retry();
  await h.call.end();
  assert.deepEqual(h.requests, ["synthetic-model-A"], "a released model lease is not confirmation that old audio stopped");
  assert.deepEqual(h.released, [leaseId]);
  assert.deepEqual([h.disposeCount, h.playbackCancels, h.playbackDisposes], [1, 1, 1]);
});

test("when both teardown and release fail, explicit lease recovery cannot clear unsafe audio state", async () => {
  let attempts = 0;
  const h = fixture(() => {
    attempts += 1;
    if (attempts === 1) return Promise.reject(new Error("invented-host-detail must never be displayed"));
  });
  await h.startGreeting();
  h.playback.resolve();
  await flush();
  assert.equal(h.call.snapshot.state, "listening");
  assert.equal(h.micStarts, 1);
  const ending = h.call.cancel().then(() => "settled", () => "rejected");
  await flush();
  assert.deepEqual(h.released, [leaseId], "terminal disposal and release have separate fault boundaries");
  assert.equal(await ending, "settled");
  assert.equal(h.call.snapshot.state, "release-failed");
  assert.equal(h.call.snapshot.reservationId, leaseId);

  const eventCount = h.events.length;
  h.startLoss();
  await flush();
  assert.equal(h.events.length, eventCount);
  assert.equal(h.call.snapshot.state, "release-failed", "an old recognizer callback cannot override lease ownership");
  await h.call.retry();
  assert.deepEqual(h.requests, ["synthetic-model-A"]);
  assert.equal(await h.call.retryRelease(), true, "the exact host lease retry can succeed independently");
  assert.deepEqual(h.released, [leaseId, leaseId]);
  assert.equal(h.call.snapshot.reservationId, null);
  assert.equal(h.call.snapshot.state, "cleanup-failed");
  await h.call.start("synthetic-model-B");
  assert.deepEqual(h.requests, ["synthetic-model-A"], "redial is still blocked when audio teardown was not confirmed");
  assert.equal(h.disposeCount, 1);
  assert.doesNotMatch(JSON.stringify(h.snapshots), unavailablePayload);
});

test("a synchronous hangup from a voice observer cannot republish the interrupted pickup", async () => {
  const ack = deferred();
  let ending: Promise<"settled" | "rejected"> | undefined;
  const h = fixture(() => ack.promise, (event, call) => {
    if (event.type === "state" && event.state === "picked-up") {
      ending = call.end().then(() => "settled", () => "rejected");
    }
  });
  await h.startGreeting("releasing");
  assert.ok(ending);
  assert.deepEqual(h.released, [leaseId]);
  assert.equal(h.micStarts, 0);
  assert.equal(h.snapshots.some(snapshot => snapshot.state === "picked-up"), false, "interrupted notification must not revive a detached call");
  ack.resolve();
  assert.equal(await ending, "settled");
  assert.equal(h.call.snapshot.state, "cleanup-failed");
});
