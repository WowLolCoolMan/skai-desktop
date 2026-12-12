import assert from "node:assert/strict";
import { createSupportVoiceNativeAdapter } from "../apps/desktop/src/features/personas/supportVoiceCallNativeAdapter.ts";

let finishDecode!: (buffer: { duration: number }) => void;
let decodedBytes: number[] = [];
let sourcesCreated = 0;
let playbackStarts = 0;
let lastSource: EventTarget | undefined;

class FakeAudioContext {
  readonly state = "running";
  readonly destination = {};
  decodeAudioData(bytes: ArrayBuffer) {
    decodedBytes = Array.from(new Uint8Array(bytes));
    return new Promise<{ duration: number }>(resolve => { finishDecode = resolve; });
  }
  createBufferSource() {
    sourcesCreated += 1;
    const source = Object.assign(new EventTarget(), {
      buffer: null,
      connect() {},
      disconnect() {},
      start() { playbackStarts += 1; },
      stop() { source.dispatchEvent(new Event("ended")); },
    });
    lastSource = source;
    return source;
  }
  async close() {}
}

const original = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: FakeAudioContext });
try {
  const adapter = createSupportVoiceNativeAdapter({
    modelId: "kokoro-82m-onnx",
    async request(method) {
      assert.equal(method, "voice.speak");
      return { ok: true, result: { audioDataUrl: "data:audio/wav;base64,AQID" } };
    },
  });
  const signal = new AbortController().signal;
  let isReady = false;
  const preparation = adapter.prepareGreeting("Synthetic greeting", 1, signal).then(buffer => {
    isReady = true;
    return buffer;
  });
  await Promise.resolve();
  assert.deepEqual(decodedBytes, [1, 2, 3]);
  assert.equal(isReady, false);
  assert.equal(sourcesCreated, 0, "receiving encoded bytes must not start playback");
  finishDecode({ duration: 1 });
  const prepared = await preparation;
  assert.equal(sourcesCreated, 0, "decoding the greeting must not create a playback node");

  const playback = prepared.play();
  prepared.dispose();
  await playback.started;
  assert.equal(playbackStarts, 1);
  lastSource?.dispatchEvent(new Event("ended"));
  await playback.completed;
  playback.dispose();

  const cancellation = new AbortController();
  const late = adapter.prepareGreeting("Synthetic cancelled greeting", 2, cancellation.signal);
  await Promise.resolve();
  cancellation.abort();
  finishDecode({ duration: 1 });
  await assert.rejects(late, { name: "AbortError" });
  assert.equal(playbackStarts, 1, "late decoding must not start another greeting");
  adapter.dispose();
} finally {
  if (original) Object.defineProperty(globalThis, "AudioContext", original);
  else Reflect.deleteProperty(globalThis, "AudioContext");
}

console.log("Support native greeting fixture passed: decode gates readiness, playback is explicit, late decode is discarded.");
