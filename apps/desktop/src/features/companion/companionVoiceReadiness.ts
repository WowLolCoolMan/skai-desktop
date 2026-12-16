export const companionVoiceStyles = ["neutral", "warm", "calm", "direct"] as const;
export type CompanionVoiceStyle = typeof companionVoiceStyles[number];
export type CompanionVoicePreset = {
  microphoneId: string | null;
  speakerId: string | null;
  voiceId: string | null;
  style: CompanionVoiceStyle;
};

type Inventory = {
  microphoneIds: readonly string[];
  speakerIds: readonly string[];
  voiceIds: readonly string[];
};

export function readCompanionVoicePreset(value: unknown, legacyStyle?: unknown): CompanionVoicePreset {
  const preset = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const id = (value: unknown) => typeof value === "string" && value.length <= 512 && value.trim() ? value : null;
  const style = preset.style ?? legacyStyle;
  return {
    microphoneId: id(preset.microphoneId),
    speakerId: id(preset.speakerId),
    voiceId: id(preset.voiceId),
    style: companionVoiceStyles.find((item) => item === style) ?? "neutral",
  };
}

// This is a passive decision only. The call session still has to acquire its
// exact model lease and prove live readiness after the user explicitly starts.
export function evaluateCompanionVoiceReadiness(input: {
  preset: CompanionVoicePreset;
  modelSelected: boolean;
  localStreamingSpeech: boolean;
  exactModelLeasing: boolean;
  micPermission: "unknown" | "prompt" | "granted" | "denied";
  inventory?: Inventory;
}) {
  const blockers: string[] = [];
  if (!input.modelSelected) blockers.push("Choose an available local model.");
  if (!input.localStreamingSpeech) blockers.push("Verified local streaming recognition and playback are not wired.");
  if (!input.exactModelLeasing) blockers.push("The local call cannot reserve the selected model in this build.");
  if (input.micPermission === "denied") blockers.push("Microphone access is denied.");
  if (input.inventory) {
    const { microphoneId, speakerId, voiceId } = input.preset;
    if (microphoneId && !input.inventory.microphoneIds.includes(microphoneId)) blockers.push("The saved microphone is unavailable.");
    if (speakerId && !input.inventory.speakerIds.includes(speakerId)) blockers.push("The saved speaker is unavailable.");
    if (voiceId && !input.inventory.voiceIds.includes(voiceId)) blockers.push("The saved local voice is unavailable.");
  } else if (input.preset.microphoneId || input.preset.speakerId || input.preset.voiceId) {
    blockers.push("The saved device and voice selections have not been verified.");
  }
  return {
    state: blockers.length ? "unavailable" : input.micPermission === "granted" ? "can-check" : "permission-needed",
    blockers,
  } as const;
}
