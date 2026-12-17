import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createCompanionCallSession } from "../apps/desktop/src/features/companion/companionCallSession.ts";
import { createSupportVoiceNativeAdapter } from "../apps/desktop/src/features/personas/supportVoiceCallNativeAdapter.ts";

// Run the real reservation -> greeting -> capture -> teardown chain. Only the
// lease, ready engines, playback and media devices below are synthetic.
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
function deferred() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

class Track extends EventTarget {
  kind = "audio";
  readyState = "live";
  stops = 0;
  stop() { this.readyState = "ended"; this.stops++; }
  disconnect() { this.readyState = "ended"; this.dispatchEvent(new Event("ended")); }
}

class Input extends EventTarget {
  track = new Track();
  attached = true;
  get active() { return this.attached && this.track.readyState === "live"; }
  getTracks() { return this.attached ? [this.track] : []; }
  remove() { this.attached = false; this.dispatchEvent(new Event("removetrack")); }
}

function harness(t: TestContext, failFirstRelease = false) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  let input: Input;
  let captureGate: Promise<void> | undefined;
  let recognitionGate: Promise<void> | undefined;
  const starts: Array<{ lost: () => void; signal: AbortSignal }> = [];
  const stops: number[] = [];
  const releases: number[] = [];
  const states: string[] = [];
  let requested = 0;
  let reservations = 0;
  let ready: (() => void) | undefined;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
    mediaDevices: { async getUserMedia() {
      requested++;
      const held = input;
      await captureGate;
      return held;
    } },
  } });
  const call = createCompanionCallSession({
    clock: {
      setTimeout(callback, delay) { if (delay === 0) ready = callback; return callback; },
      clearTimeout(handle) { if (ready === handle) ready = undefined; },
    },
    callSoundsEnabled: false,
    onChange: snapshot => states.push(snapshot.state),
    capacity: { async reserve({ modelId, route }) {
      assert.equal(route, "local-only");
      const lease = ++reservations;
      return { status: "reserved", reservation: {
        reservationId: "fixture-" + lease, modelId,
        async prepare() {}, async createGreeting() { return "Hello."; },
        release() {
          releases.push(lease);
          if (failFirstRelease && releases.length === 1) throw new Error("injected release failure");
        },
      } };
    } },
    createVoiceAdapter() {
      const owner = reservations;
      const native = createSupportVoiceNativeAdapter({
        modelId: "kokoro-82m-onnx",
        request: async () => assert.fail("No Host access in this fixture"),
        moonshine: {
          async status() { return { localOnly: true, streaming: true, available: true, reason: "fixture" }; },
          async start(_token, _stream, signal, lost) {
            starts.push({ lost, signal });
            await recognitionGate;
          },
          stop() { stops.push(owner); },
          dispose() {},
        },
      });
      return {
        ...native,
        async prepare() { return ["mic", "model", "moonshine", "speaker"] as const; },
        async prepareGreeting() {
          return {
            play: () => ({ started: Promise.resolve(), completed: Promise.resolve(), cancel() {}, dispose() {} }),
            dispose() {},
          };
        },
      };
    },
  });
  t.after(async () => {
    await call.dispose();
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  });
  async function dial(stream: Input, gate?: { capture?: Promise<void>; recognition?: Promise<void> }) {
    input = stream;
    captureGate = gate?.capture;
    recognitionGate = gate?.recognition;
    const before = requested;
    await call.start("chosen-model");
    await flush();
    assert.equal(requested, before, "No capture before greeting");
    assert.ok(ready);
    ready();
    await flush();
    assert.equal(requested, before + 1);
  }
  return { call, dial, starts, stops, releases, states };
}

test("a disconnected microphone ends listening and releases the exact lease once", async t => {
  const h = harness(t);
  const input = new Input();
  await h.dial(input);
  assert.equal(h.call.snapshot.state, "listening");
  input.track.dispatchEvent(new Event("mute"));
  assert.equal(h.call.snapshot.state, "listening", "a temporary mute is not a disconnect");
  input.track.disconnect();
  input.dispatchEvent(new Event("inactive"));
  await flush();
  assert.equal(h.call.snapshot.state, "failed");
  assert.match(h.call.snapshot.message, /microphone/i);
  assert.equal(h.starts[0].signal.aborted, true);
  assert.equal(input.track.stops, 1);
  assert.deepEqual(h.stops, [1]);
  assert.deepEqual(h.releases, [1]);
  assert.equal(h.call.snapshot.reservationId, null);
});

test("removed track is stopped even when it is no longer listed on the stream", async t => {
  const h = harness(t);
  const input = new Input();
  await h.dial(input);
  input.remove();
  await flush();
  assert.equal(h.call.snapshot.state, "failed");
  assert.equal(input.track.stops, 1);
  assert.deepEqual(h.releases, [1]);
});

test("loss during pending startup fences late recognition and stale events across redial", async t => {
  const h = harness(t);
  const first = new Input();
  const startup = deferred();
  await h.dial(first, { recognition: startup.promise });
  assert.equal(h.call.snapshot.state, "starting-capture");
  first.track.disconnect();
  await flush();
  assert.equal(h.call.snapshot.state, "failed");
  assert.ok(!h.states.includes("listening"));
  assert.deepEqual(h.releases, [1]);
  const second = new Input();
  await h.dial(second);
  startup.release();
  h.starts[0].lost();
  first.track.disconnect();
  await flush();
  assert.equal(h.call.snapshot.state, "listening");
  assert.equal(h.call.snapshot.reservationId, "fixture-2");
  assert.equal(second.track.stops, 0);
  await h.call.end();
  h.starts[1].lost();
  assert.equal(h.call.snapshot.state, "ended");
  assert.deepEqual(h.stops, [1, 2]);
  assert.deepEqual(h.releases, [1, 2]);
});

test("a recognition failure after capture acknowledgement cannot leave a hot mic", async t => {
  const h = harness(t);
  const input = new Input();
  await h.dial(input);
  assert.equal(h.call.snapshot.state, "listening");
  h.starts[0].lost();
  h.starts[0].lost();
  await flush();
  assert.equal(h.call.snapshot.state, "failed");
  assert.match(h.call.snapshot.message, /recognition/i);
  assert.equal(input.track.stops, 1);
  assert.deepEqual(h.stops, [1]);
  assert.deepEqual(h.releases, [1]);
});

test("ended, absent or non-audio input never reaches STT or listening", async t => {
  const h = harness(t);
  const ended = new Input();
  ended.track.readyState = "ended";
  const empty = new Input();
  empty.attached = false;
  const video = new Input();
  video.track.kind = "video";
  for (const stream of [ended, empty, video]) {
    await h.dial(stream);
    assert.equal(h.call.snapshot.state, "failed");
    assert.equal(h.starts.length, 0);
  }
  assert.equal(video.track.stops, 1);
  assert.ok(!h.states.includes("listening"));
  assert.deepEqual(h.releases, [1, 2, 3]);
});

test("late media after hang-up is stopped without starting recognition", async t => {
  const h = harness(t);
  const input = new Input();
  const capture = deferred();
  await h.dial(input, { capture: capture.promise });
  await h.call.end();
  capture.release();
  await flush();
  assert.equal(h.call.snapshot.state, "ended");
  assert.equal(input.track.stops, 1);
  assert.equal(h.starts.length, 0);
  assert.deepEqual(h.releases, [1]);
});

test("STT acknowledgement rechecks the track even without a disconnect event", async t => {
  const h = harness(t);
  const input = new Input();
  const startup = deferred();
  await h.dial(input, { recognition: startup.promise });
  input.track.readyState = "ended";
  startup.release();
  await flush();
  assert.equal(h.call.snapshot.state, "failed");
  assert.ok(!h.states.includes("listening"));
  assert.deepEqual(h.stops, [1]);
  assert.deepEqual(h.releases, [1]);
});

test("a failed release after loss blocks redial until explicit lease reconciliation", async t => {
  const h = harness(t, true);
  const input = new Input();
  await h.dial(input);
  input.track.disconnect();
  await flush();
  assert.equal(h.call.snapshot.state, "release-failed");
  assert.equal(input.track.stops, 1);
  await h.call.start("another-model");
  assert.equal(h.call.snapshot.reservationId, "fixture-1");
  assert.equal(h.starts.length, 1);
  assert.equal(await h.call.retryRelease(), true);
  assert.equal(h.call.snapshot.state, "failed");
  assert.equal(h.call.snapshot.reservationId, null);
  assert.deepEqual(h.releases, [1, 1]);
  assert.deepEqual(h.stops, [1]);
});
