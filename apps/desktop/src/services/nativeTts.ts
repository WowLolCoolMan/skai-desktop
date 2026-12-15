export type VoiceProfile = {
  id: string;
  name: string;
  description: string;
  rate: number;
  pitch: number;
};

export type VoiceCapabilities = {
  supportsAudioEffects?: boolean;
  supportsEmotion?: boolean;
  supportedSpeechCues?: SpeechCue[];
};

export type VoiceSource = "local" | "cloud";
export type CloudVoiceProviderId = "elevenlabs" | "inworld" | "cartesia";
export type VoiceSettings = ReturnType<typeof selectedVoiceSettings>;
export type SavedVoicePreset = { id: string; name: string; settings: VoiceSettings; updatedAt: string };
export type VoicePronunciationScope = "global" | "project" | "persona";
export type VoicePronunciation = { id: string; phrase: string; pronunciation: string; scope: VoicePronunciationScope; scopeId?: string; updatedAt: string };

/**
 * Speech controls are deliberately structured tags, not free-form prompts for
 * a voice engine. Engines may implement a cue, but unsupported cues are
 * removed before fallback speech so the user never hears "cough" or "laugh".
 */
export type SpeechCue = "laugh" | "cough" | "clear-throat" | "breath" | "sigh";

const speechCuePattern = /\[(laugh|cough|clear[- ]?throat|breath|sigh)(?::[^\]]+)?\]/gi;

export function removeUnsupportedSpeechCues(text: string, capabilities: VoiceCapabilities = {}) {
  if (capabilities.supportsAudioEffects) return text;
  const supported = new Set((capabilities.supportedSpeechCues ?? []).map((cue) => cue.toLowerCase()));
  return text.replace(speechCuePattern, (cue) => {
    const name = cue.slice(1, cue.indexOf("]")).split(":", 1)[0].trim().toLowerCase().replaceAll(" ", "-");
    return supported.has(name) ? cue : "";
  }).replace(/[ \t]{2,}/g, " ").trim();
}

export const voiceProfiles: VoiceProfile[] = [
  { id: "skai-neutral", name: "Skai Neutral", description: "Balanced speed and clarity.", rate: 1, pitch: 1 },
  { id: "skai-warm", name: "Skai Warm", description: "Softer pacing for longer conversations.", rate: 0.95, pitch: 1.02 },
  { id: "skai-direct", name: "Skai Direct", description: "Crisp, quicker responses.", rate: 1.08, pitch: 1 },
  { id: "skai-calm", name: "Skai Calm", description: "Slower pacing for focused listening.", rate: 0.88, pitch: 0.98 },
];

export type InstalledVoiceModel = { id: string; name: string; detail: string; size: string; installed: boolean; lowResource: boolean; supportsAudioEffects?: boolean; supportsEmotion?: boolean; supportedSpeechCues?: SpeechCue[] };

export const voiceModels: InstalledVoiceModel[] = [
  { id: "os-native", name: "OS-native speech", detail: "Windows and Linux system voices", size: "No model", installed: true, lowResource: true },
  { id: "kokoro-82m-onnx", name: "Kokoro 82M ONNX", detail: "English offline local speech", size: "~136 MB INT8 model + voices", installed: false, lowResource: false },
  { id: "piper", name: "Piper English", detail: "Compact offline English speech", size: "~64 MB voice model", installed: false, lowResource: true },
  { id: "chatterbox", name: "Chatterbox Nano", detail: "English local speech · expressive audio cues · resident CPU worker", size: "~1.9 GB weights + CPU runtime", installed: false, lowResource: false },
  { id: "qwen3-tts", name: "Qwen3-TTS 0.6B CustomVoice", detail: "Offline multilingual speech · 9 preset speakers · sampling variation", size: "~2.5 GB model + runtime", installed: false, lowResource: false },
  { id: "omnivoice", name: "OmniVoice", detail: "Omnilingual zero-shot local speech", size: "Model-dependent", installed: false, lowResource: false },
  { id: "higgs-audio-v2", name: "Higgs Audio v2", detail: "Expressive local multi-speaker audio generation", size: "3B model", installed: false, lowResource: false },
  { id: "pocket-tts", name: "Pocket TTS", detail: "CPU-first offline English runtime", size: "~209 MB model + shared runtime", installed: false, lowResource: false },
  { id: "pocket-tts-low-resource", name: "Pocket TTS Low Resource", detail: "Small CPU-first English runtime", size: "~20 MB model", installed: false, lowResource: true },
];

export const cloudVoiceProviders = [
  { id: "elevenlabs" as const, name: "ElevenLabs", model: "eleven_v4", defaultVoiceId: "21m00Tcm4TlvDq8ikWAM", detail: "Hosted expressive speech and voice library", supportsStreaming: true },
  { id: "inworld" as const, name: "Inworld Realtime TTS-2", model: "inworld-tts-2", defaultVoiceId: "Ashley", detail: "Hosted realtime conversational speech", supportsStreaming: true },
  { id: "cartesia" as const, name: "Cartesia Sonic 3.5", model: "sonic-3.5", defaultVoiceId: "f786b574-daa5-4673-aa0c-cbe3e8534c02", detail: "Hosted low-latency speech", supportsStreaming: true },
] as const;

// The Agent Host is authoritative: a persisted browser flag can outlive an
// uninstall or point at a runtime that is unavailable on this host.
export const installedVoiceModels: InstalledVoiceModel[] = [];

const voiceClipDatabaseName = "skai-voice-workbench";
const voiceClipStoreName = "clips";
const chatterboxVoiceProfileKey = "skai.voice.chatterboxProfile";

export type ChatterboxVoiceProfile = { id: string; name: string; clipNames: string[]; engineId: string };

export function availableChatterboxVoices(): ChatterboxVoiceProfile[] {
  try {
    const value = JSON.parse(localStorage.getItem("skai.voice.workbench.profiles") ?? "[]") as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is ChatterboxVoiceProfile => Boolean(
      item && typeof item === "object"
      && typeof (item as ChatterboxVoiceProfile).id === "string"
      && typeof (item as ChatterboxVoiceProfile).name === "string"
      && (item as ChatterboxVoiceProfile).engineId === "chatterbox"
      && Array.isArray((item as ChatterboxVoiceProfile).clipNames)
      && (item as ChatterboxVoiceProfile).clipNames.some((name) => typeof name === "string" && name.toLowerCase().endsWith(".wav")),
    ));
  } catch { return []; }
}

async function getChatterboxReferenceAudio(profileId: string): Promise<string | null> {
  if (typeof indexedDB === "undefined") return null;
  const database = await new Promise<IDBDatabase | null>((resolve) => {
    const open = indexedDB.open(voiceClipDatabaseName, 1);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => resolve(null);
  });
  if (!database) return null;
  try {
    const clip = await new Promise<{ name?: string; profileId?: string; blob?: Blob } | null>((resolve) => {
      const transaction = database.transaction(voiceClipStoreName, "readonly");
      const query = transaction.objectStore(voiceClipStoreName).getAll();
      query.onsuccess = () => resolve((query.result as Array<{ name?: string; profileId?: string; blob?: Blob }>)
        .find((item) => item.profileId === profileId && item.name?.toLowerCase().endsWith(".wav") && item.blob instanceof Blob) ?? null);
      query.onerror = () => resolve(null);
      transaction.onabort = () => resolve(null);
    });
    if (!clip?.blob || clip.blob.size > 8 * 1024 * 1024) return null;
    const bytes = new Uint8Array(await clip.blob.arrayBuffer());
    if (bytes.length < 44 || String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" || String.fromCharCode(...bytes.subarray(8, 12)) !== "WAVE") return null;
    let binary = "";
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(binary);
  } finally { database.close(); }
}

export async function refreshInstalledVoiceModels() {
  try {
    const response = await window.skaiAgent?.request("voice.models");
    if (!response?.ok) return installedVoiceModels;
    const result = response.result as { models?: Array<InstalledVoiceModel & { adapterAvailable?: boolean }> };
    const discovered = (result.models ?? []).filter((voice) => voice.installed && voice.adapterAvailable);
    const next = discovered.map(({ adapterAvailable: _adapterAvailable, ...voice }) => voice);
    const changed = JSON.stringify(installedVoiceModels) !== JSON.stringify(next);
    installedVoiceModels.splice(0, installedVoiceModels.length, ...next);
    if (changed) window.dispatchEvent(new CustomEvent("skai:voice-models-updated"));
  } catch {
    // Leave the inventory empty when the local host cannot be queried.
  }
  return installedVoiceModels;
}

export function registerInstalledVoiceModel(id: string) {
  const voice = voiceModels.find((item) => item.id === id);
  if (!voice || installedVoiceModels.some((item) => item.id === id)) return;
  installedVoiceModels.push({ ...voice, installed: true });
  window.dispatchEvent(new CustomEvent("skai:voice-models-updated"));
}

export function unregisterInstalledVoiceModel(id: string) {
  const index = installedVoiceModels.findIndex((item) => item.id === id);
  if (index >= 0) installedVoiceModels.splice(index, 1);
  window.dispatchEvent(new CustomEvent("skai:voice-models-updated"));
}

function resolveInstalledVoiceModel(value: string | null, lowResourceOnly = false) {
  const candidates = lowResourceOnly ? installedVoiceModels.filter((voice) => voice.lowResource) : installedVoiceModels;
  return candidates.find((voice) => voice.id === value)?.id ?? candidates[0]?.id ?? "";
}

const selectedProfileKey = "skai.voice.profile";
const primaryModelKey = "skai.voice.primaryModel";
const lowResourceModelKey = "skai.voice.lowResourceModel";
const lowResourceModeKey = "skai.voice.lowResourceMode";
const voiceOutputKey = "skai.voice.outputEnabled";
const voiceSourceKey = "skai.voice.source";
const cloudProviderKey = "skai.voice.cloudProvider";
const cloudVoiceIdKey = "skai.voice.cloudVoiceId";
const cloudModelIdKey = "skai.voice.cloudModelId";
const qwenSpeakerKey = "skai.voice.qwenSpeaker";
const expressivenessKey = "skai.voice.expressiveness";
const playbackRateKey = "skai.voice.playbackRate";
const voiceActivitySensitivityKey = "skai.voice.activitySensitivity";
const savedVoicePresetsKey = "skai.voice.presets.v1";
const voicePronunciationsKey = "skai.voice.pronunciations.v1";
let activeCloudAudio: HTMLAudioElement | null = null;
let speechGeneration = 0;
function setVoicePlaybackActive(active: boolean) {
  window.dispatchEvent(new CustomEvent("skai:voice-playback", { detail: active }));
}

export function selectedVoiceSettings() {
  const selectedProvider = cloudVoiceProviders.find((provider) => provider.id === localStorage.getItem(cloudProviderKey)) ?? cloudVoiceProviders[0];
  return {
    profileId: localStorage.getItem(selectedProfileKey) ?? "skai-neutral",
    chatterboxVoiceProfileId: localStorage.getItem(chatterboxVoiceProfileKey) ?? "",
    primaryModelId: resolveInstalledVoiceModel(localStorage.getItem(primaryModelKey)),
    lowResourceModelId: resolveInstalledVoiceModel(localStorage.getItem(lowResourceModelKey), true),
    lowResourceMode: localStorage.getItem(lowResourceModeKey) === "true"
      && Boolean(resolveInstalledVoiceModel(localStorage.getItem(lowResourceModelKey), true))
      && resolveInstalledVoiceModel(localStorage.getItem(lowResourceModelKey), true) !== resolveInstalledVoiceModel(localStorage.getItem(primaryModelKey)),
    voiceOutputEnabled: localStorage.getItem(voiceOutputKey) === "true",
    source: localStorage.getItem(voiceSourceKey) === "cloud" ? "cloud" as VoiceSource : "local" as VoiceSource,
    cloudProvider: selectedProvider.id,
    cloudModelId: localStorage.getItem(cloudModelIdKey) ?? selectedProvider.model,
    cloudVoiceId: localStorage.getItem(cloudVoiceIdKey) ?? selectedProvider.defaultVoiceId,
    qwenSpeaker: localStorage.getItem(qwenSpeakerKey) ?? "Ryan",
    expressiveness: normalizeExpressiveness(localStorage.getItem(expressivenessKey)),
    playbackRate: normalizePlaybackRate(localStorage.getItem(playbackRateKey)),
    voiceActivitySensitivity: normalizeExpressiveness(localStorage.getItem(voiceActivitySensitivityKey)),
  };
}

function normalizeExpressiveness(value: string | number | null) {
  const numeric = Number(value ?? 50);
  return Number.isFinite(numeric) ? Math.max(0, Math.min(100, Math.round(numeric))) : 50;
}

function normalizePlaybackRate(value: string | number | null) {
  const numeric = Number(value ?? 1);
  return Number.isFinite(numeric) ? Math.max(0.75, Math.min(1.5, Math.round(numeric * 20) / 20)) : 1;
}

export function saveVoiceSetting(key: "profileId" | "chatterboxVoiceProfileId" | "primaryModelId" | "lowResourceModelId" | "lowResourceMode" | "voiceOutputEnabled" | "source" | "cloudProvider" | "cloudModelId" | "cloudVoiceId" | "qwenSpeaker" | "expressiveness" | "voiceActivitySensitivity" | "playbackRate", value: string | boolean | number) {
  const storageKey = { profileId: selectedProfileKey, chatterboxVoiceProfileId: chatterboxVoiceProfileKey, primaryModelId: primaryModelKey, lowResourceModelId: lowResourceModelKey, lowResourceMode: lowResourceModeKey, voiceOutputEnabled: voiceOutputKey, source: voiceSourceKey, cloudProvider: cloudProviderKey, cloudModelId: cloudModelIdKey, cloudVoiceId: cloudVoiceIdKey, qwenSpeaker: qwenSpeakerKey, expressiveness: expressivenessKey, voiceActivitySensitivity: voiceActivitySensitivityKey, playbackRate: playbackRateKey }[key];
  const safeValue = key === "primaryModelId" ? resolveInstalledVoiceModel(String(value)) : key === "lowResourceModelId" ? resolveInstalledVoiceModel(String(value), true) : key === "expressiveness" || key === "voiceActivitySensitivity" ? normalizeExpressiveness(Number(value)) : key === "playbackRate" ? normalizePlaybackRate(Number(value)) : value;
  localStorage.setItem(storageKey, String(safeValue));
  window.dispatchEvent(new CustomEvent("skai:voice-settings-updated"));
}

export function listSavedVoicePresets(): SavedVoicePreset[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(savedVoicePresetsKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is SavedVoicePreset => Boolean(entry && typeof entry === "object"
      && typeof entry.id === "string" && typeof entry.name === "string" && entry.name.trim()
      && entry.settings && typeof entry.settings === "object" && typeof entry.updatedAt === "string"))
      .slice(0, 16);
  } catch {
    return [];
  }
}

export function saveCurrentVoicePreset(name: string): SavedVoicePreset {
  const normalized = name.trim().replace(/\s+/g, " ").slice(0, 48);
  if (!normalized) throw new Error("Enter a name for this voice preset.");
  const presets = listSavedVoicePresets();
  const existing = presets.find((preset) => preset.name.localeCompare(normalized, undefined, { sensitivity: "accent" }) === 0);
  if (!existing && presets.length >= 16) throw new Error("You can save up to 16 voice presets. Remove one before adding another.");
  const preset: SavedVoicePreset = { id: existing?.id ?? crypto.randomUUID(), name: normalized, settings: selectedVoiceSettings(), updatedAt: new Date().toISOString() };
  localStorage.setItem(savedVoicePresetsKey, JSON.stringify([preset, ...presets.filter((item) => item.id !== preset.id)].slice(0, 16)));
  window.dispatchEvent(new CustomEvent("skai:voice-presets-updated"));
  return preset;
}

export function removeSavedVoicePreset(id: string) {
  const next = listSavedVoicePresets().filter((preset) => preset.id !== id);
  localStorage.setItem(savedVoicePresetsKey, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("skai:voice-presets-updated"));
  return next;
}

export function applyVoicePreset(preset: SavedVoicePreset) {
  const settings = preset.settings;
  for (const key of ["profileId", "primaryModelId", "lowResourceModelId", "lowResourceMode", "voiceOutputEnabled", "source", "cloudProvider", "cloudModelId", "cloudVoiceId", "qwenSpeaker", "expressiveness", "voiceActivitySensitivity"] as const) {
    saveVoiceSetting(key, settings[key]);
  }
}

export function listVoicePronunciations(): VoicePronunciation[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(voicePronunciationsKey) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.filter((entry): entry is VoicePronunciation => Boolean(entry && typeof entry === "object"
      && typeof entry.id === "string" && typeof entry.phrase === "string" && entry.phrase.trim()
      && typeof entry.pronunciation === "string" && entry.pronunciation.trim()
      && ["global", "project", "persona"].includes(String(entry.scope))
      && typeof entry.updatedAt === "string"))
      .slice(0, 64);
  } catch { return []; }
}

export function saveVoicePronunciation(phrase: string, pronunciation: string, scope: VoicePronunciationScope = "global", scopeId?: string) {
  const normalizedPhrase = phrase.trim().replace(/\s+/g, " ").slice(0, 120);
  const normalizedPronunciation = pronunciation.trim().replace(/\s+/g, " ").slice(0, 160);
  if (!normalizedPhrase || !normalizedPronunciation) throw new Error("Enter both a phrase and how it should be spoken.");
  const entries = listVoicePronunciations();
  const existing = entries.find((entry) => entry.phrase.localeCompare(normalizedPhrase, undefined, { sensitivity: "accent" }) === 0 && entry.scope === scope && entry.scopeId === scopeId);
  const entry: VoicePronunciation = { id: existing?.id ?? crypto.randomUUID(), phrase: normalizedPhrase, pronunciation: normalizedPronunciation, scope, ...(scopeId ? { scopeId } : {}), updatedAt: new Date().toISOString() };
  localStorage.setItem(voicePronunciationsKey, JSON.stringify([entry, ...entries.filter((item) => item.id !== entry.id)].slice(0, 64)));
  window.dispatchEvent(new CustomEvent("skai:voice-pronunciations-updated"));
  return entry;
}

export function removeVoicePronunciation(id: string) {
  const next = listVoicePronunciations().filter((entry) => entry.id !== id);
  localStorage.setItem(voicePronunciationsKey, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent("skai:voice-pronunciations-updated"));
  return next;
}

export function applyPronunciationDictionary(text: string) {
  return listVoicePronunciations().filter((entry) => entry.scope === "global").sort((a, b) => b.phrase.length - a.phrase.length).reduce((value, entry) => value.replace(new RegExp(entry.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), entry.pronunciation), text);
}

export function stopNativeSpeech() {
  speechGeneration += 1;
  void window.skaiAgent?.request("voice.stop");
  activeCloudAudio?.pause();
  activeCloudAudio = null;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  setVoicePlaybackActive(false);
  window.dispatchEvent(new CustomEvent("skai:voice-playback-stopped"));
}

export function currentSpeechGeneration() { return speechGeneration; }

export async function waitForLocalSpeechToFinish(maxWaitMs = 120_000) {
  const deadline = Date.now() + maxWaitMs;
  await new Promise((resolve) => window.setTimeout(resolve, 180));
  while (Date.now() < deadline) {
    let nativeSpeaking = false;
    try {
      const response = await window.skaiAgent?.request("voice.status");
      if (response?.ok) nativeSpeaking = Boolean((response.result as { speaking?: unknown } | undefined)?.speaking);
    } catch {
      // The system speech process may not be available in this runtime.
    }
    const browserSpeaking = "speechSynthesis" in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending);
    const cloudSpeaking = Boolean(activeCloudAudio && !activeCloudAudio.paused && !activeCloudAudio.ended);
    if (!nativeSpeaking && !browserSpeaking && !cloudSpeaking) return true;
    await new Promise((resolve) => window.setTimeout(resolve, 250));
  }
  return false;
}

function playAudioDataUrl(audio: HTMLAudioElement, generation: number) {
  return new Promise<boolean>((resolve, reject) => {
    let started = false;
    let settled = false;
    const timeout = window.setTimeout(() => finish(new Error("Audio playback did not finish.")), 180_000);
    const finish = (error?: Error, interrupted = false) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve(started && !interrupted && generation === speechGeneration);
    };
    const onPlaying = () => { started = true; setVoicePlaybackActive(true); };
    const onEnded = () => finish();
    const onPause = () => { if (!audio.ended) finish(undefined, true); };
    const onError = () => finish(new Error("The selected voice audio could not be played."));
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("error", onError);
    void audio.play().catch((error: unknown) => finish(error instanceof Error ? error : new Error("Audio playback was blocked.")));
  });
}

export async function speakNativeResponse(text: string, force = false, profileId?: string) {
  if (!text.trim()) return false;
  let settings = selectedVoiceSettings();
  if (!force && !settings.voiceOutputEnabled) return false;
  if (settings.source === "local" && installedVoiceModels.length === 0) {
    await refreshInstalledVoiceModels();
    settings = selectedVoiceSettings();
  }
  const profile = voiceProfiles.find((item) => item.id === (profileId || settings.profileId)) ?? voiceProfiles[0];
  const generation = speechGeneration;
  const runtimeId = settings.lowResourceMode ? settings.lowResourceModelId : settings.primaryModelId;
  const runtime = installedVoiceModels.find((voice) => voice.id === runtimeId);
  const safeText = removeUnsupportedSpeechCues(applyPronunciationDictionary(text), runtime);
  if (!safeText) return false;
  const expressiveness = settings.expressiveness;
  // Skai profiles control pacing on every engine. Pitch is applied only by the
  // browser's native fallback; local model runtimes do not expose pitch control.
  const fallbackPitch = settings.source === "local" && runtimeId === "os-native" ? profile.pitch : 1;
  try {
    const referenceAudioBase64 = settings.source === "local" && runtimeId === "chatterbox" && settings.chatterboxVoiceProfileId
      ? await getChatterboxReferenceAudio(settings.chatterboxVoiceProfileId)
      : null;
    if (settings.source === "local" && runtimeId === "chatterbox" && settings.chatterboxVoiceProfileId && !referenceAudioBase64)
      throw new Error("The selected Chatterbox voice has no usable local WAV reference clip. Select another voice or add a WAV clip in Voice Workbench.");
    const speech = settings.source === "cloud"
      ? await window.skaiAgent?.request("voice.speak", { text: safeText, profileId: profile.id, rate: profile.rate * settings.playbackRate, expressiveness, provider: settings.cloudProvider, modelId: settings.cloudModelId, voiceId: settings.cloudVoiceId })
      : await window.skaiAgent?.request("voice.speak", { text: safeText, profileId: profile.id, rate: profile.rate * settings.playbackRate, expressiveness, modelId: runtimeId, speaker: runtimeId === "qwen3-tts" ? settings.qwenSpeaker : undefined });
    if (speech?.ok) {
      if (generation !== speechGeneration) return false;
      window.dispatchEvent(new CustomEvent("skai:voice-caption", { detail: { text: safeText } }));
      const audioDataUrl = (speech.result as { audioDataUrl?: unknown } | undefined)?.audioDataUrl;
      if (typeof audioDataUrl === "string" && audioDataUrl.startsWith("data:audio/")) {
        activeCloudAudio?.pause();
        activeCloudAudio = new Audio(audioDataUrl);
        const audio = activeCloudAudio;
        const outputDeviceId = localStorage.getItem("skai.voice.outputDevice") ?? "default";
        const routableAudio = audio as HTMLAudioElement & { setSinkId?: (deviceId: string) => Promise<void> };
        if (outputDeviceId !== "default" && routableAudio.setSinkId) {
          try { await routableAudio.setSinkId(outputDeviceId); }
          catch { window.dispatchEvent(new CustomEvent("skai:voice-output-routing", { detail: { available: false } })); }
        }
        let finishPlayback!: () => void;
        const playbackFinished = new Promise<void>((resolve) => { finishPlayback = resolve; });
        let outputContext: AudioContext | null = null;
        let outputMeterTimer = 0;
        const playbackEnded = () => {
          if (activeCloudAudio === audio) activeCloudAudio = null;
          if (outputMeterTimer) window.clearInterval(outputMeterTimer);
          window.dispatchEvent(new CustomEvent("skai:voice-output-level", { detail: 0 }));
          if (outputContext && outputContext.state !== "closed") void outputContext.close().catch(() => {});
          setVoicePlaybackActive(false);
          finishPlayback();
        };
        audio.addEventListener("playing", () => setVoicePlaybackActive(true), { once: true });
        audio.addEventListener("ended", playbackEnded, { once: true });
        audio.addEventListener("pause", playbackEnded, { once: true });
        audio.addEventListener("error", playbackEnded, { once: true });
        if (typeof AudioContext !== "undefined") {
          try {
            outputContext = new AudioContext();
            const source = outputContext.createMediaElementSource(audio);
            const analyser = outputContext.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            analyser.connect(outputContext.destination);
            const samples = new Float32Array(analyser.fftSize);
            outputMeterTimer = window.setInterval(() => {
              analyser.getFloatTimeDomainData(samples);
              let square = 0;
              for (const sample of samples) square += sample * sample;
              const rms = Math.sqrt(square / samples.length);
              window.dispatchEvent(new CustomEvent("skai:voice-output-level", { detail: Math.min(1, rms * 5) }));
            }, 80);
            void outputContext.resume();
          } catch { outputContext = null; }
        }
        if (["chatterbox-nano-local", "pocket-tts-local", "qwen3-tts-local"].includes((speech.result as { engine?: unknown }).engine as string)) {
          audio.preservesPitch = true;
          audio.playbackRate = profile.rate;
        }
        try {
          const played = await playAudioDataUrl(audio, generation);
          if (!played && generation === speechGeneration) throw new Error("The selected voice produced no playable audio.");
          return played;
        } finally {
          if (activeCloudAudio === audio) activeCloudAudio = null;
          setVoicePlaybackActive(false);
        }
      } else {
        setVoicePlaybackActive(true);
        const finished = await waitForLocalSpeechToFinish().finally(() => setVoicePlaybackActive(false));
        if (!finished && generation === speechGeneration) throw new Error("The selected voice did not finish speaking.");
      }
      return generation === speechGeneration;
    }
    window.dispatchEvent(new CustomEvent("skai:voice-fallback", { detail: { message: "The selected voice model failed to load. Using the native fallback voice." } }));
  } catch {
    window.dispatchEvent(new CustomEvent("skai:voice-fallback", { detail: { message: "The selected voice model failed to load. Using the native fallback voice." } }));
  }
  if (generation !== speechGeneration) return false;
  if (!("speechSynthesis" in window)) return false;
  const localVoice = window.speechSynthesis.getVoices().find((voice) => voice.localService);
  if (!localVoice) {
    window.dispatchEvent(new CustomEvent("skai:voice-fallback", { detail: { message: "The voice model failed to load, and no native fallback voice is available on this device." } }));
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(safeText.replace(/[`*_>#]/g, "").replace(/\s+/g, " ").trim().slice(0, 4000));
  window.dispatchEvent(new CustomEvent("skai:voice-caption", { detail: { text: utterance.text } }));
  utterance.voice = localVoice;
    utterance.rate = profile.rate * settings.playbackRate;
  utterance.pitch = fallbackPitch;
  utterance.onstart = () => setVoicePlaybackActive(true);
  try {
    await new Promise<void>((resolve, reject) => {
      let started = false;
      const timer = window.setTimeout(() => reject(new Error("The native voice did not start speaking.")), 12_000);
      utterance.onstart = () => { started = true; window.clearTimeout(timer); setVoicePlaybackActive(true); };
      utterance.onend = () => { window.clearTimeout(timer); setVoicePlaybackActive(false); resolve(); };
      utterance.onerror = (event) => {
        window.clearTimeout(timer);
        setVoicePlaybackActive(false);
        if (generation !== speechGeneration) resolve();
        else reject(new Error(`Native voice playback failed${event.error ? ` (${event.error})` : ""}.`));
      };
      window.speechSynthesis.speak(utterance);
      if (started) window.clearTimeout(timer);
    });
    return generation === speechGeneration;
  } catch (error) {
    setVoicePlaybackActive(false);
    window.dispatchEvent(new CustomEvent("skai:voice-fallback", { detail: { message: error instanceof Error ? error.message : "Native voice playback failed. Check the selected system voice and audio output." } }));
    return false;
  }
}
