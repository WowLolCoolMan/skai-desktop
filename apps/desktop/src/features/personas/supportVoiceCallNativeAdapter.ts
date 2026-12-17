import type {
  PreparedSupportVoiceGreeting,
  SupportVoiceLocalAdapter,
  SupportVoicePlayback,
  SupportVoiceReadyKind,
  SupportVoiceRing,
} from "./supportVoiceCallSession";

type AgentResponse = { ok: boolean; result?: unknown; error?: { message?: string } };
type AgentRequest = (method: string, params?: Record<string, unknown>) => Promise<AgentResponse>;

type VoiceModel = { id?: string; installed?: boolean; adapterAvailable?: boolean };
type Readiness = { modelId: string; message: string };
export type MoonshineStreamingStatus = { available: boolean; streaming: boolean; localOnly: boolean; reason: string };
export type MoonshineStreamingAdapter = {
  status(signal?: AbortSignal): Promise<MoonshineStreamingStatus>;
  /** Report terminal worker loss, not partial results or brief silence. */
  start(token: number, stream: MediaStream, signal: AbortSignal, onLoss: () => void): Promise<void>;
  stop(token: number): void;
  dispose(): void;
};

const VERIFIED_KOKORO_MODEL_ID = "kokoro-82m-onnx";
const MISSING_MOONSHINE_REASON = "Moonshine Streaming is not installed or registered in this build; Support voice calls remain unavailable until a verified local Moonshine adapter is provided.";

function getAudioContextConstructor() {
  return (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

function localError(response: AgentResponse, fallback: string) {
  return new Error(response.error?.message || fallback);
}

/** Readiness probe is deliberately non-invasive: it does not call getUserMedia. */
export async function probeSupportVoiceReadiness(request: AgentRequest, moonshine: MoonshineStreamingAdapter = createUnavailableMoonshineStreamingAdapter()): Promise<Readiness> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia)
    throw new Error("Local microphone capture is unavailable in this desktop runtime.");
  if (typeof Audio === "undefined" || !getAudioContextConstructor())
    throw new Error("Local speaker playback is unavailable in this desktop runtime.");
  if (!navigator.permissions?.query)
    throw new Error("Microphone permission status cannot be checked safely; open Voice settings first.");
  let permission: PermissionStatus;
  try { permission = await navigator.permissions.query({ name: "microphone" as PermissionName }); }
  catch { throw new Error("Microphone permission status could not be checked safely."); }
  if (permission.state !== "granted")
    throw new Error(permission.state === "denied" ? "Microphone permission is denied. Allow it in desktop settings before calling." : "Microphone permission is not granted yet. Start Voice Mode once to grant it, then try again.");

  const [modelsResponse, moonshineStatus] = await Promise.all([request("voice.models"), moonshine.status()]);
  if (!modelsResponse.ok) throw localError(modelsResponse, "Local speech models could not be checked.");
  if (!moonshineStatus.available || !moonshineStatus.streaming || !moonshineStatus.localOnly)
    throw new Error(moonshineStatus.reason || MISSING_MOONSHINE_REASON);
  const models = ((modelsResponse.result as { models?: VoiceModel[] } | undefined)?.models ?? [])
    .find(model => model.id === VERIFIED_KOKORO_MODEL_ID && model.installed === true && model.adapterAvailable === true);
  if (!models) throw new Error("Verified Kokoro 82M ONNX local speech output is not installed or its adapter is unavailable.");
  return { modelId: models.id!, message: `Local microphone, Moonshine Streaming, verified Kokoro 82M ONNX, and speaker are ready.` };
}

export function createUnavailableMoonshineStreamingAdapter(reason = MISSING_MOONSHINE_REASON): MoonshineStreamingAdapter {
  return {
    async status() { return { available: false, streaming: false, localOnly: true, reason }; },
    async start() { throw new Error(reason); },
    stop() { /* no runtime to stop */ },
    dispose() { /* no runtime to dispose */ },
  };
}

export function createSupportVoiceNativeAdapter(options: {
  request: AgentRequest;
  modelId: string;
  profileId?: string;
  moonshine?: MoonshineStreamingAdapter;
}): SupportVoiceLocalAdapter {
  const moonshine = options.moonshine ?? createUnavailableMoonshineStreamingAdapter();
  const activeRings = new Set<SupportVoiceRing>();
  const activePlaybacks = new Set<SupportVoicePlayback>();
  let audioContext: AudioContext | null = null;
  let stopCapture: (() => void) | null = null;

  const context = () => {
    const Constructor = getAudioContextConstructor();
    if (!Constructor) throw new Error("Local speaker playback is unavailable in this desktop runtime.");
    audioContext ??= new Constructor();
    return audioContext;
  };

  const createTone = (frequency: number, durationMs: number, signal: AbortSignal) => {
    signal.throwIfAborted();
    const audio = context();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.value = 0.035;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    return new Promise<void>((resolve) => {
      const stop = () => oscillator.stop();
      oscillator.addEventListener("ended", () => {
        signal.removeEventListener("abort", stop);
        oscillator.disconnect();
        gain.disconnect();
        resolve();
      }, { once: true });
      oscillator.start();
      oscillator.stop(audio.currentTime + durationMs / 1000);
      signal.addEventListener("abort", stop, { once: true });
    });
  };

  const startRing = (): SupportVoiceRing => {
    const audio = context();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 520;
    gain.gain.value = 0.018;
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    let active = true;
    const ring: SupportVoiceRing = {
      stop() { if (active) { active = false; try { oscillator.stop(); } catch { /* already stopped */ } } },
      dispose() { if (active) { active = false; try { oscillator.stop(); } catch { /* already stopped */ } } oscillator.disconnect(); gain.disconnect(); activeRings.delete(ring); },
    };
    activeRings.add(ring);
    return ring;
  };

  const prepareGreeting = async (text: string, _token: number, signal: AbortSignal): Promise<PreparedSupportVoiceGreeting> => {
    signal.throwIfAborted();
    const response = await options.request("voice.speak", { text, modelId: options.modelId, profileId: options.profileId ?? "skai-neutral", rate: 1, expressiveness: 50 });
    signal.throwIfAborted();
    if (!response.ok) throw localError(response, "The installed local Support speech adapter failed.");
    const audioDataUrl = (response.result as { audioDataUrl?: unknown } | undefined)?.audioDataUrl;
    const encoded = typeof audioDataUrl === "string" ? /^data:audio\/[\w.+-]+;base64,([A-Za-z0-9+/=]+)$/.exec(audioDataUrl)?.[1] : undefined;
    if (!encoded)
      throw new Error("The local Support speech adapter did not return playable audio; browser speech fallback is disabled.");
    const audio = context();
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    let buffer: AudioBuffer | null = await audio.decodeAudioData(bytes.buffer);
    signal.throwIfAborted();
    if (!buffer.duration) throw new Error("The local Support greeting is empty.");
    return {
      play() {
        signal.throwIfAborted();
        if (!buffer || audio.state !== "running") throw new Error("The local Support greeting cannot play.");
        const source = audio.createBufferSource();
        source.buffer = buffer;
        buffer = null;
        source.connect(audio.destination);
        let completedPlayback!: () => void;
        const completed = new Promise<void>(resolve => { completedPlayback = resolve; });
        const stop = () => { try { source.stop(); } catch { /* already stopped */ } };
        let disposed = false;
        const playback: SupportVoicePlayback = {
          started: Promise.resolve(),
          completed,
          cancel: stop,
          dispose() {
            if (disposed) return;
            disposed = true;
            source.removeEventListener("ended", completedPlayback);
            source.disconnect();
            activePlaybacks.delete(playback);
            completedPlayback();
          },
        };
        source.addEventListener("ended", completedPlayback, { once: true });
        try { source.start(); }
        catch (error) { playback.dispose(); throw error; }
        activePlaybacks.add(playback);
        return playback;
      },
      dispose() { buffer = null; },
    };
  };

  return {
    async prepare(_token, signal) {
      if (signal.aborted) throw new DOMException("Call was cancelled.", "AbortError");
      await Promise.all([probeSupportVoiceReadiness(options.request, moonshine), context().resume()]);
      if (signal.aborted) throw new DOMException("Call was cancelled.", "AbortError");
      return ["mic", "moonshine", "model", "speaker"] satisfies ReadonlyArray<SupportVoiceReadyKind>;
    },
    startRing,
    playPickupCue: (_token, signal) => createTone(720, 120, signal),
    prepareGreeting,
    async startMicrophone(token, signal, onLoss) {
      if (signal.aborted) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const tracks = stream.getTracks();
      const track = tracks[0];
      if (signal.aborted || stopCapture || tracks.length !== 1 || track.kind !== "audio" || track.readyState !== "live" || !stream.active) {
        tracks.forEach(item => item.stop());
        if (signal.aborted) return;
        throw new Error("A live local microphone is unavailable. Check your microphone and try again.");
      }

      // Own the exact track, even if it is removed from its stream during STT
      // startup. Temporary mute is recoverable and is not a terminal loss.
      const lost = (source: "microphone" | "recognition") => {
        if (stopCapture !== stop || signal.aborted) return;
        try { onLoss(source); } finally { stop(); }
      };
      const disconnected = () => lost("microphone");
      const stop = () => {
        if (stopCapture !== stop) return;
        stopCapture = null;
        track.removeEventListener("ended", disconnected);
        stream.removeEventListener("removetrack", disconnected);
        stream.removeEventListener("inactive", disconnected);
        signal.removeEventListener("abort", stop);
        track.stop();
        moonshine.stop(token);
      };
      stopCapture = stop;
      track.addEventListener("ended", disconnected);
      stream.addEventListener("removetrack", disconnected);
      stream.addEventListener("inactive", disconnected);
      signal.addEventListener("abort", stop, { once: true });
      try {
        await moonshine.start(token, stream, signal, () => lost("recognition"));
        // A track stopped programmatically need not emit an ended event.
        if (!stream.active || track.readyState !== "live" || !stream.getTracks().includes(track)) disconnected();
      } catch (error) {
        stop();
        throw error;
      }
    },
    cancel: () => {
      stopCapture?.();
      activePlaybacks.forEach(playback => { playback.cancel(); playback.dispose(); });
      activeRings.forEach(ring => { ring.stop(); ring.dispose(); });
    },
    dispose: () => {
      stopCapture?.();
      moonshine.dispose();
      activePlaybacks.forEach(playback => { playback.cancel(); playback.dispose(); });
      activeRings.forEach(ring => { ring.stop(); ring.dispose(); });
      if (audioContext && audioContext.state !== "closed") void audioContext.close();
      audioContext = null;
    },
  };
}
