export type SupportVoiceCallState =
  | "idle"
  | "connecting"
  | "picked-up"
  | "greeting"
  | "starting-capture"
  | "listening"
  | "cancelled"
  | "failed"
  | "ended";

export type SupportVoiceCallEvent =
  | { type: "state"; state: SupportVoiceCallState; token: number }
  | { type: "ring.start"; token: number }
  | { type: "ring.stop"; token: number }
  | { type: "pickup.cue"; token: number }
  | { type: "greeting.request"; token: number }
  | { type: "speech.cancel"; token: number }
  | { type: "mic.start"; token: number }
  | { type: "timeout"; token: number }
  | { type: "error"; token: number; message: string };

export type SupportVoiceCallClock = {
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type SupportVoiceReadyKind = "mic" | "moonshine" | "model" | "speaker";
type CallReadyKind = SupportVoiceReadyKind | "greeting-buffer";

export type SupportVoiceCallController = {
  readonly state: SupportVoiceCallState;
  readonly token: number;
  readonly callSoundsEnabled: boolean;
  readonly canCapture: boolean;
  /** Synchronous terminal observers must not admit a replacement attempt. */
  readonly terminating: boolean;
  start(): number;
  markReady(kind: CallReadyKind, token?: number): void;
  greetingStarted(token?: number): void;
  greetingEnded(token?: number): void;
  captureReady(token: number): void;
  cancel(): void;
  end(): void;
  fail(message: string): void;
  retry(): number;
  setCallSoundsEnabled(enabled: boolean): void;
};

const READY_KINDS: readonly CallReadyKind[] = ["mic", "moonshine", "model", "speaker", "greeting-buffer"];
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_GREETING_TIMEOUT_MS = 45_000;

const browserClock: SupportVoiceCallClock = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
};

export function createSupportVoiceCallController(options: {
  clock?: SupportVoiceCallClock;
  timeoutMs?: number;
  greetingTimeoutMs?: number;
  captureTimeoutMs?: number;
  callSoundsEnabled?: boolean;
  onEvent?: (event: SupportVoiceCallEvent) => void;
} = {}): SupportVoiceCallController {
  const clock = options.clock ?? browserClock;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const greetingTimeoutMs = options.greetingTimeoutMs ?? DEFAULT_GREETING_TIMEOUT_MS;
  const captureTimeoutMs = options.captureTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  let state: SupportVoiceCallState = "idle";
  let token = 0;
  let callSoundsEnabled = options.callSoundsEnabled ?? true;
  let timeoutHandle: unknown = null;
  let pickupHandle: unknown = null;
  let ready = new Set<string>();
  let ringActive = false;
  let terminating = false;

  const emit = (event: SupportVoiceCallEvent) => options.onEvent?.(event);
  const emitState = () => emit({ type: "state", state, token });
  const clearTimer = (handle: unknown) => {
    if (handle !== null) clock.clearTimeout(handle);
  };
  const clearTimers = () => {
    clearTimer(timeoutHandle);
    clearTimer(pickupHandle);
    timeoutHandle = null;
    pickupHandle = null;
  };
  const stopRing = () => {
    if (!ringActive) return;
    ringActive = false;
    emit({ type: "ring.stop", token });
  };
  const isCurrent = (eventToken?: number) => eventToken === undefined || eventToken === token;
  const ownsPhase = (eventToken: number, phase: SupportVoiceCallState) => eventToken === token && state === phase;
  const resetReadiness = () => { ready = new Set<string>(); };

  const fail = (nextState: "cancelled" | "failed" | "ended", reason: "cancel" | "timeout" | "end" | "error", message?: string) => {
    if (terminating || state === "idle" || state === "cancelled" || state === "failed" || state === "ended") return;
    const wasGreeting = state === "greeting";
    terminating = true;
    state = nextState;
    try {
      clearTimers();
      stopRing();
      if (wasGreeting) emit({ type: "speech.cancel", token });
      if (reason === "timeout") emit({ type: "timeout", token });
      if (reason === "error") emit({ type: "error", token, message: message ?? "The local voice adapter failed." });
      emitState();
    } finally {
      terminating = false;
    }
  };

  const beginPickup = (currentToken: number) => {
    if (!ownsPhase(currentToken, "connecting") || ready.size !== READY_KINDS.length) return;
    pickupHandle = null;
    // Ring stop is deliberately emitted before the cue and greeting request.
    // If the user muted sounds while warming, the earlier stop is not repeated.
    stopRing();
    if (!ownsPhase(currentToken, "connecting")) return;
    state = "picked-up";
    emitState();
    if (!ownsPhase(currentToken, "picked-up")) return;
    if (callSoundsEnabled) emit({ type: "pickup.cue", token: currentToken });
    if (ownsPhase(currentToken, "picked-up")) emit({ type: "greeting.request", token: currentToken });
  };

  const start = () => {
    if (terminating) return token;
    clearTimers();
    const currentToken = ++token;
    resetReadiness();
    state = "connecting";
    emitState();
    // Any synchronous observer can cancel or end before the next side effect.
    if (!ownsPhase(currentToken, "connecting")) return currentToken;
    if (callSoundsEnabled) {
      ringActive = true;
      emit({ type: "ring.start", token: currentToken });
      if (!ownsPhase(currentToken, "connecting")) return currentToken;
    }
    timeoutHandle = clock.setTimeout(() => {
      if (currentToken !== token || (state !== "connecting" && state !== "picked-up")) return;
      fail("failed", "timeout");
    }, timeoutMs);
    return currentToken;
  };

  const controller: SupportVoiceCallController = {
    get state() { return state; },
    get token() { return token; },
    get callSoundsEnabled() { return callSoundsEnabled; },
    get canCapture() { return state === "listening"; },
    get terminating() { return terminating; },
    start,
    markReady(kind, eventToken) {
      if (!isCurrent(eventToken) || state !== "connecting" || !READY_KINDS.includes(kind)) return;
      ready.add(kind);
      if (ready.size === READY_KINDS.length && pickupHandle === null) {
        const currentToken = token;
        pickupHandle = clock.setTimeout(() => beginPickup(currentToken), 0);
      }
    },
    greetingStarted(eventToken) {
      if (!isCurrent(eventToken) || state !== "picked-up") return;
      clearTimer(timeoutHandle);
      const greetingToken = token;
      state = "greeting";
      timeoutHandle = clock.setTimeout(() => {
        if (greetingToken !== token || state !== "greeting") return;
        fail("failed", "error", "Local greeting playback did not finish in time.");
      }, greetingTimeoutMs);
      emitState();
    },
    greetingEnded(eventToken) {
      if (!isCurrent(eventToken) || state !== "greeting") return;
      clearTimer(timeoutHandle);
      const captureToken = token;
      state = "starting-capture";
      timeoutHandle = clock.setTimeout(() => {
        if (captureToken !== token || state !== "starting-capture") return;
        fail("failed", "error", "Local microphone and speech recognition did not start in time.");
      }, captureTimeoutMs);
      emitState();
      if (token === captureToken && controller.state === "starting-capture") emit({ type: "mic.start", token: captureToken });
    },
    captureReady(eventToken) {
      if (eventToken !== token || state !== "starting-capture") return;
      clearTimer(timeoutHandle);
      timeoutHandle = null;
      state = "listening";
      emitState();
    },
    cancel() { fail("cancelled", "cancel"); },
    end() { fail("ended", "end"); },
    fail(message) { fail("failed", "error", message); },
    retry() {
      if (state !== "cancelled" && state !== "failed" && state !== "ended") return token;
      return start();
    },
    setCallSoundsEnabled(enabled) {
      callSoundsEnabled = enabled;
      if (!enabled) stopRing();
    },
  };
  return controller;
}
