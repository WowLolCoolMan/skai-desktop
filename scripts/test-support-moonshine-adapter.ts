import assert from "node:assert/strict";
import { createUnavailableMoonshineStreamingAdapter, type MoonshineStreamingStatus } from "../apps/desktop/src/features/personas/supportVoiceCallNativeAdapter.ts";

const reason = "Synthetic fixture: Moonshine Streaming adapter is not installed.";
const adapter = createUnavailableMoonshineStreamingAdapter(reason);
const status: MoonshineStreamingStatus = await adapter.status();
assert.deepEqual(status, { available: false, streaming: false, localOnly: true, reason });
await assert.rejects(() => adapter.start(7, {} as MediaStream, new AbortController().signal, () => assert.fail("unavailable adapter started")), /not installed/);
adapter.stop(7);
adapter.dispose();
console.log("support Moonshine adapter fixture passed: explicit unavailable status -> fail-closed start -> safe disposal");
