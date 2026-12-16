export const voiceSetupLinkKey = "skai.voice.setup-marketplace.v1";
export const voiceSetupPackages = {
  whisper: { label: "Whisper large-v3", role: "Offline speech recognition", size: "About 3.1 GB of model files plus the local runtime" },
  kokoro: { label: "Kokoro 82M ONNX", role: "Local speech playback", size: "About 136 MB of model files plus the local runtime" },
} as const;
export type VoicePackage = keyof typeof voiceSetupPackages;
export type VoiceSetupLink = VoicePackage | "llm";
export type InstallEvidence = { state: "not-verified" | "missing" | "installing" | "failed" | "installed"; detail: string };
export const uncheckedInstall: InstallEvidence = { state: "not-verified", detail: "No exact runtime report yet." };

export function readVoiceSetupLink(value: string | null): VoiceSetupLink | null {
  return value === "whisper" || value === "kokoro" || value === "llm" ? value : null;
}

export function voiceInstallEvidence(response: { ok: boolean; result?: unknown }): InstallEvidence {
  if (!response.ok || !response.result || typeof response.result !== "object") return uncheckedInstall;
  const { installed, status, step, error } = response.result as Record<string, unknown>;
  if (status === "installed" && installed === true) return { state: "installed", detail: "Host reports exact package installed. Live behavior is not verified." };
  if (status === "not-installed" && installed === false) return { state: "missing", detail: "Exact package is not installed." };
  if (status === "installing") return { state: "installing", detail: typeof step === "string" ? step : "Preparing the local runtime." };
  if (status === "failed") return { state: "failed", detail: typeof error === "string" && error ? error : "Local package installation failed." };
  return uncheckedInstall;
}

export function exactKokoroAudio(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const { engine, audioDataUrl } = result as Record<string, unknown>;
  return engine === "kokoro-onnx-local" && typeof audioDataUrl === "string" && /^data:audio\/(wav|x-wav);base64,[A-Za-z0-9+/]+={0,2}$/.test(audioDataUrl) ? audioDataUrl : null;
}

export function catalogConfirmsVoiceInstall(pkg: VoicePackage, response: { ok: boolean; result?: unknown }) {
  const result = response.result as { catalogEntries?: Array<{ id?: string; adapter?: string; localOnly?: boolean; installable?: boolean }> } | null | undefined;
  const id = pkg === "whisper" ? "whisper-large-v3" : "kokoro-82m";
  return response.ok && Array.isArray(result?.catalogEntries) && result.catalogEntries.some((entry) =>
    entry?.id === id && entry.adapter === "local-voice-" + pkg && entry.localOnly === true && entry.installable === true);
}
