import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogConfirmsVoiceInstall, exactKokoroAudio, readVoiceSetupLink, voiceInstallEvidence } from "../apps/desktop/src/features/catalog/voiceSetup.ts";
test("deep links allow only the known Marketplace destinations", () => {
  assert.equal(readVoiceSetupLink("whisper"), "whisper");
  assert.equal(readVoiceSetupLink("kokoro"), "kokoro");
  assert.equal(readVoiceSetupLink("llm"), "llm");
  for (const value of ["external", "Installer", null]) assert.equal(readVoiceSetupLink(value), null);
});
test("Host status distinguishes installed, missing, unknown, installing and failed", () => {
  for (const [reported, expected] of [
    [{status:"installed",installed:true},"installed"], [{status:"installed",installed:false},"not-verified"],
    [{status:"not-installed",installed:false},"missing"], [{status:"installing",step:"Checking fixture weights"},"installing"],
    [{status:"failed",error:"Fixture package could not be installed"},"failed"], [{},"not-verified"],
  ]) assert.equal(voiceInstallEvidence({ok:true,result:reported}).state,expected);
  assert.equal(voiceInstallEvidence({ok:false,result:{status:"installed",installed:true}}).state,"not-verified");
});
test("playback payload requires exact Kokoro result and in-memory WAV", () => {
  const url="data:audio/wav;base64,UklGRg==";
  assert.equal(exactKokoroAudio({engine:"kokoro-onnx-local",audioDataUrl:url}),url);
  assert.equal(exactKokoroAudio({engine:"os-native",audioDataUrl:url}),null);
  assert.equal(exactKokoroAudio({engine:"kokoro-onnx-local",audioDataUrl:"data:audio/mp3;base64,UklGRg=="}),null);
});
test("Marketplace exact identity and active local installer must agree", () => {
  const kokoro = { id: "kokoro-82m", adapter: "local-voice-kokoro", localOnly: true, installable: true };
  const envelope = entry => ({ ok: true, result: { catalogEntries: [entry] } });
  assert.equal(catalogConfirmsVoiceInstall("kokoro", envelope(kokoro)), true);
  assert.equal(catalogConfirmsVoiceInstall("whisper", envelope(kokoro)), false);
  assert.equal(catalogConfirmsVoiceInstall("kokoro", envelope({ ...kokoro, installable: false })), false);
  assert.equal(catalogConfirmsVoiceInstall("kokoro", envelope({ ...kokoro, localOnly: false })), false);
  assert.equal(catalogConfirmsVoiceInstall("kokoro", envelope({ ...kokoro, id: "not-pinned" })), false);
});
