/* Static renderer contract check. It uses no Electron profile or audio device. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const surface = fs.readFileSync(path.join(root, "apps/desktop/src/features/personas/SupportVoiceCallSurface.tsx"), "utf8");
const adapter = fs.readFileSync(path.join(root, "apps/desktop/src/features/personas/supportVoiceCallNativeAdapter.ts"), "utf8");
for (const marker of [
  "data-support-voice-prototype",
  'role="status" aria-live="polite"',
  "Call support persona",
  "Cancel",
  "End call",
  "Mute call sounds",
  "callButtonRef",
  "actionButtonRef",
  "probeSupportVoiceReadiness",
  "disabled={readiness.status !== \"ready\"}",
  "No browser or cloud fallback",
]) assert.ok(surface.includes(marker), `Support renderer contract missing ${marker}`);
for (const marker of [
  "Moonshine Streaming",
  "moonshine.status",
  "VERIFIED_KOKORO_MODEL_ID",
  "getUserMedia",
  "audioDataUrl",
  "browser speech fallback is disabled",
  "echoCancellation: true",
  "activePlaybacks",
  "activeRings",
  "createUnavailableMoonshineStreamingAdapter",
]) assert.ok(adapter.includes(marker), `local adapter contract missing ${marker}`);
assert.doesNotMatch(adapter, /voice\.whisper\.install\.status/, "Support readiness must not treat Whisper as Moonshine readiness");
assert.doesNotMatch(adapter, /speechSynthesis/, "Support adapter must not use browser speech synthesis");
console.log("support voice renderer contract passed: unavailable gate -> status/focus/mute controls -> local-only adapter");
