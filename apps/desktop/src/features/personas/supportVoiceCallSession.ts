import {
  createSupportVoiceCallController,
  type SupportVoiceCallClock,
  type SupportVoiceCallController,
  type SupportVoiceCallEvent,
  type SupportVoiceReadyKind,
} from "./supportVoiceCallController";

export type { SupportVoiceReadyKind } from "./supportVoiceCallController";

export type SupportVoicePlayback = {
  /** Resolves only after the local player has actually started output. */
  started: Promise<void>;
  /** Resolves on the real local playback completion event. */
  completed: Promise<void>;
  cancel(): void;
  dispose(): void;
};

export type SupportVoiceRing = {
  stop(): void;
  dispose(): void;
};

export type PreparedSupportVoiceGreeting = {
  /** Starts output from an already decoded local buffer. May be called once. */
  play(): SupportVoicePlayback;
  dispose(): void;
};

export type SupportVoiceLocalAdapter = {
  /** Warm local engines only. This must not capture the microphone. */
  prepare(token: number, signal: AbortSignal): Promise<ReadonlyArray<SupportVoiceReadyKind>>;
  startRing(token: number, signal: AbortSignal): SupportVoiceRing;
  playPickupCue(token: number, signal: AbortSignal): Promise<void>;
  /** Resolves only when the greeting can play without waiting for synthesis or decoding. */
  prepareGreeting(text: string, token: number, signal: AbortSignal): Promise<PreparedSupportVoiceGreeting>;
  /**
   * Start only after greeting playback. Resolve when capture and recognition
   * acknowledge readiness; report terminal input loss even after that point.
   */
  startMicrophone(token: number, signal: AbortSignal, onLoss: (source: "microphone" | "recognition") => void): void | Promise<void>;
  cancel(token: number): void;
  dispose(): void;
};

export type SupportVoiceCallSession = {
  readonly controller: SupportVoiceCallController;
  readonly localOnly: true;
  start(): number;
  retry(): number;
  cancel(): void;
  end(): void;
  dispose(): void;
  setCallSoundsEnabled(enabled: boolean): void;
};

const DEFAULT_GREETING = "Hi, I’m ready to help. What can I troubleshoot with you?";

/**
 * Binds the state machine to a local-only adapter without choosing a runtime.
 * Keeps preparation, pickup and playback tied to one cancellable call.
 */
export function createSupportVoiceCallSession(options: {
  adapter: SupportVoiceLocalAdapter;
  clock?: SupportVoiceCallClock;
  greeting?: string;
  timeoutMs?: number;
  greetingTimeoutMs?: number;
  captureTimeoutMs?: number;
  callSoundsEnabled?: boolean;
  onEvent?: (event: SupportVoiceCallEvent) => void;
}): SupportVoiceCallSession {
  let abortController = new AbortController();
  let ring: SupportVoiceRing | null = null;
  let bufferedGreeting: PreparedSupportVoiceGreeting | null = null;
  let greeting: SupportVoicePlayback | null = null;
  let pickup = Promise.resolve();
  let disposed = false;

  const isCurrent = (token: number) => !disposed && token === session.controller.token && !abortController.signal.aborted;
  const stopRing = (resource: SupportVoiceRing | null) => {
    if (!resource) return;
    try { resource.stop(); } finally { resource.dispose(); }
  };
  const disposePlayback = () => {
    const activeRing = ring;
    ring = null;
    stopRing(activeRing);
    const playback = greeting;
    greeting = null;
    playback?.cancel();
    playback?.dispose();
    bufferedGreeting?.dispose();
    bufferedGreeting = null;
  };
  const abortCall = (token: number) => {
    if (token !== controller.token || abortController.signal.aborted) return;
    abortController.abort();
    disposePlayback();
    options.adapter.cancel(token);
  };
  const failAdapter = (token: number, error: unknown) => {
    if (!isCurrent(token)) return;
    session.controller.fail(error instanceof Error ? error.message : "The local voice adapter failed.");
  };

  const handleEvent = async (event: SupportVoiceCallEvent) => {
    if (event.type === "timeout" || event.type === "error") {
      abortCall(event.token);
      return;
    }
    if (event.type === "ring.start") {
      const mayRing = () => isCurrent(event.token) && controller.state === "connecting" && controller.callSoundsEnabled;
      if (!mayRing()) return;
      try {
        const resource = options.adapter.startRing(event.token, abortController.signal);
        if (mayRing()) ring = resource;
        else stopRing(resource);
      } catch (error) {
        failAdapter(event.token, error);
      }
      return;
    }
    if (event.type === "ring.stop") {
      const activeRing = ring;
      ring = null;
      stopRing(activeRing);
      return;
    }
    if (event.type === "pickup.cue") {
      try {
        if (!isCurrent(event.token)) return;
        pickup = options.adapter.playPickupCue(event.token, abortController.signal);
        await pickup;
      } catch (error) {
        failAdapter(event.token, error);
      }
      return;
    }
    if (event.type === "greeting.request") {
      let playback: SupportVoicePlayback | null = null;
      try {
        await pickup;
        if (!isCurrent(event.token) || session.controller.state !== "picked-up") return;
        if (!bufferedGreeting) throw new Error("The local greeting buffer is unavailable.");
        const prepared = bufferedGreeting;
        bufferedGreeting = null;
        try {
          playback = prepared.play();
        } finally {
          prepared.dispose();
        }
        greeting = playback;
        // The completion promise can fail before playback starts.
        void playback.completed.catch(() => {});
        await playback.started;
        if (!isCurrent(event.token) || session.controller.state !== "picked-up") return;
        session.controller.greetingStarted(event.token);
        await playback.completed;
        if (isCurrent(event.token)) session.controller.greetingEnded(event.token);
      } catch (error) {
        failAdapter(event.token, error);
      } finally {
        if (playback && greeting === playback) {
          greeting = null;
          playback.dispose();
        }
      }
      return;
    }
    if (event.type === "speech.cancel") {
      abortCall(event.token);
      return;
    }
    if (event.type === "mic.start") {
      if (!isCurrent(event.token)) return;
      try {
        const signal = abortController.signal;
        await options.adapter.startMicrophone(event.token, signal, source => {
          if (signal.aborted || !isCurrent(event.token)) return;
          controller.fail(source === "recognition"
            ? "Local speech recognition stopped. Check Voice Setup and try again."
            : "The microphone disconnected. Check your microphone and try again.");
        });
        if (isCurrent(event.token)) controller.captureReady(event.token);
      } catch (error) {
        failAdapter(event.token, error);
      }
    }
  };

  const controller = createSupportVoiceCallController({
    clock: options.clock,
    timeoutMs: options.timeoutMs,
    greetingTimeoutMs: options.greetingTimeoutMs,
    captureTimeoutMs: options.captureTimeoutMs,
    callSoundsEnabled: options.callSoundsEnabled,
    onEvent: event => {
      options.onEvent?.(event);
      void handleEvent(event);
    },
  });

  const start = () => {
    const active = controller.state === "connecting" || controller.state === "picked-up"
      || controller.state === "greeting" || controller.state === "starting-capture" || controller.state === "listening";
    if (disposed || active || controller.terminating) return controller.token;
    abortController = new AbortController();
    const signal = abortController.signal;
    pickup = Promise.resolve();
    const token = controller.start();
    if (!isCurrent(token)) return token;
    void (async () => {
      const kinds = await options.adapter.prepare(token, signal);
      if (!isCurrent(token)) return;
      for (const kind of kinds) controller.markReady(kind, token);
    })().catch(error => failAdapter(token, error));
    void (async () => {
      if (!isCurrent(token)) return;
      const prepared = await options.adapter.prepareGreeting(options.greeting ?? DEFAULT_GREETING, token, signal);
      if (!isCurrent(token)) {
        prepared.dispose();
        return;
      }
      bufferedGreeting = prepared;
      controller.markReady("greeting-buffer", token);
    })().catch(error => failAdapter(token, error));
    return token;
  };

  const session: SupportVoiceCallSession = {
    controller,
    localOnly: true,
    start,
    retry() { return controller.state === "idle" ? controller.token : start(); },
    cancel() {
      const token = controller.token;
      controller.cancel();
      abortCall(token);
    },
    end() {
      const token = controller.token;
      controller.end();
      abortCall(token);
    },
    dispose() {
      if (disposed) return;
      abortCall(controller.token);
      disposed = true;
      controller.end();
      options.adapter.dispose();
    },
    setCallSoundsEnabled(enabled) { controller.setCallSoundsEnabled(enabled); },
  };
  return session;
}

/** Rejects absent local dependencies instead of falling back to browser/cloud speech. */
export function createValidatedLocalSupportVoiceAdapter(
  dependencies: Partial<SupportVoiceLocalAdapter>,
): SupportVoiceLocalAdapter {
  const required: Array<keyof SupportVoiceLocalAdapter> = ["prepare", "startRing", "playPickupCue", "prepareGreeting", "startMicrophone", "cancel", "dispose"];
  const missing = required.filter(key => typeof dependencies[key] !== "function");
  if (missing.length > 0) throw new Error(`Local Support voice is unavailable; missing local adapter: ${missing.join(", ")}. No browser or cloud fallback is permitted.`);
  return dependencies as SupportVoiceLocalAdapter;
}
