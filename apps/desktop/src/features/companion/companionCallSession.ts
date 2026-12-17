import {
  createSupportVoiceCallSession,
  type PreparedSupportVoiceGreeting,
  type SupportVoiceCallSession,
  type SupportVoiceLocalAdapter,
  type SupportVoiceReadyKind,
} from "../personas/supportVoiceCallSession";
import type { SupportVoiceCallClock, SupportVoiceCallEvent } from "../personas/supportVoiceCallController";

export type CompanionLocalModelReservation = {
  /** Opaque host-issued lease ID. It must represent an acquired reservation, not an estimate. */
  reservationId: string;
  /** Must equal the exact model ID requested from the capacity provider. */
  modelId: string;
  /** Warm the already reserved model without reading shared Chat/Coding context. */
  prepare(signal: AbortSignal): Promise<void>;
  /** Create a short bot-first greeting using only this Companion reservation. */
  createGreeting(signal: AbortSignal): Promise<string>;
  /** Release the host lease. The host should make release idempotent. */
  release(): Promise<void> | void;
};

export type CompanionCapacityResult =
  | { status: "reserved"; reservation: CompanionLocalModelReservation }
  | { status: "pressure"; message: string; suggestedSmallerModelIds?: string[] }
  | { status: "unavailable"; message: string };

export type CompanionCapacityProvider = {
  /**
   * A provider returns a lease only after the local Host acquires it. Pressure or
   * unavailable confirm no lease exists, even after abort. Aborting is a request,
   * not acknowledgement. A future Host bridge must resolve request ownership or
   * expiry authoritatively; a rejected promise cannot authorize another call.
   */
  reserve(input: { route: "local-only"; modelId: string; signal: AbortSignal }): Promise<CompanionCapacityResult>;
};

export type CompanionCallState =
  | "idle"
  | "reserving"
  | "capacity-blocked"
  | "unavailable"
  | "connecting"
  | "picked-up"
  | "greeting"
  | "starting-capture"
  | "listening"
  | "releasing"
  | "cancelled"
  | "failed"
  | "ended"
  | "release-failed"
  | "cleanup-failed";

export type CompanionCallSnapshot = {
  state: CompanionCallState;
  requestedModelId: string | null;
  reservedModelId: string | null;
  reservationId: string | null;
  message: string;
  suggestedSmallerModelIds: string[];
  localOnly: true;
};

export type CompanionCallSession = {
  readonly snapshot: CompanionCallSnapshot;
  /** Reserve exactly this model before a ring or voice adapter is created. */
  start(modelId: string, explicitlyConfiguredSmallerModelIds?: readonly string[]): Promise<CompanionCallSnapshot>;
  /** Retry the same model only. */
  retry(): Promise<CompanionCallSnapshot>;
  /** Select one host-reported, explicitly configured smaller model. No automatic swap. */
  chooseSmallerModel(modelId: string): Promise<CompanionCallSnapshot>;
  cancel(): Promise<void>;
  end(): Promise<void>;
  /** Retry only the host lease. This cannot clear an unconfirmed local voice cleanup. */
  retryRelease(): Promise<boolean>;
  dispose(): Promise<void>;
};

type TerminalCallState = "cancelled" | "failed" | "ended" | "unavailable";
type CapacitySettlement = { kind: "capacity"; value: CompanionCapacityResult } | { kind: "unknown" };
type CapacityOutcome = CapacitySettlement | { kind: "aborted" };

const terminalVoiceStates = new Set(["cancelled", "failed", "ended"]);
const DEFAULT_RESERVATION_TIMEOUT_MS = 15_000;
const DEFAULT_CALL_TIMEOUT_MS = 20_000;

const systemClock: SupportVoiceCallClock = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
};

/**
 * Capacity-first Companion voice orchestration. This remains an injected seam:
 * the real UI must stay unavailable until its host can issue real reservations
 * and the local STT/TTS adapters pass their own readiness checks.
 */
export function createCompanionCallSession(options: {
  capacity: CompanionCapacityProvider;
  createVoiceAdapter: (reservation: CompanionLocalModelReservation) => SupportVoiceLocalAdapter;
  clock?: SupportVoiceCallClock;
  reservationTimeoutMs?: number;
  callTimeoutMs?: number;
  greetingTimeoutMs?: number;
  callSoundsEnabled?: boolean;
  onChange?: (snapshot: CompanionCallSnapshot) => void;
  onVoiceEvent?: (event: SupportVoiceCallEvent) => void;
}): CompanionCallSession {
  const clock = options.clock ?? systemClock;
  let current: CompanionCallSnapshot = {
    state: "idle", requestedModelId: null, reservedModelId: null, reservationId: null,
    message: "No call active.", suggestedSmallerModelIds: [], localOnly: true,
  };
  let generation = 0;
  let disposed = false;
  let reserveAbort: AbortController | null = null;
  // One unresolved local request owns the gate until its reply or late lease is reconciled.
  let reservationPending = false;
  let activeReservation: CompanionLocalModelReservation | null = null;
  let activeVoiceSession: SupportVoiceCallSession | null = null;
  let activeVoiceAdapter: SupportVoiceLocalAdapter | null = null;
  let releasePromise: Promise<void> | null = null;
  let voiceCleanupFailed = false;
  let terminalCleanup: Promise<void> | null = null;
  let terminalTarget: { state: TerminalCallState; message: string } | null = null;
  let voiceFailureMessage: string | null = null;
  let lastRequest: { modelId: string; smallerModelIds: string[] } | null = null;

  const emit = (snapshot: CompanionCallSnapshot) => options.onChange?.(snapshot);
  const setState = (state: CompanionCallState, message: string, extra: Partial<CompanionCallSnapshot> = {}) => {
    current = { ...current, ...extra, state, message };
    emit(current);
  };
  const isCurrent = (token: number) => !disposed && token === generation;
  const ownsVoiceEvents = (token: number) => isCurrent(token) && activeVoiceSession !== null;

  const releaseReservation = async (token: number) => {
    const reservation = activeReservation;
    if (!reservation) return;
    const release = releasePromise ??= Promise.resolve().then(() => reservation.release());
    try {
      await release;
      if (activeReservation === reservation && releasePromise === release) {
        activeReservation = null;
        releasePromise = null;
        if (isCurrent(token)) current = { ...current, reservedModelId: null, reservationId: null };
      }
    } catch (error) {
      if (activeReservation === reservation && releasePromise === release) {
        releasePromise = null;
        if (isCurrent(token)) setState("release-failed", "The local model reservation could not be released. New calls are blocked until release is confirmed.");
      }
      throw error;
    }
  };

  const disposeVoice = () => {
    const voiceSession = activeVoiceSession;
    const voiceAdapter = activeVoiceAdapter;
    // Detach before calling external cleanup so callbacks cannot re-enter this call.
    activeVoiceSession = null;
    activeVoiceAdapter = null;
    try {
      if (voiceSession) voiceSession.dispose();
      else voiceAdapter?.dispose();
    } catch {
      // Releasing the model cannot prove the old local audio resources stopped.
      voiceCleanupFailed = true;
    }
  };

  const completeTerminal = (state: TerminalCallState, message: string) => {
    terminalTarget = null;
    if (voiceCleanupFailed) {
      setState("cleanup-failed", "Skai could not confirm local audio cleanup. New calls are blocked in this session.", { suggestedSmallerModelIds: [] });
    } else {
      setState(state, message, { suggestedSmallerModelIds: [] });
    }
  };

  const finishTerminal = async (token: number, state: TerminalCallState, message: string) => {
    if (!isCurrent(token)) return;
    terminalTarget = { state, message };
    setState("releasing", message);
    disposeVoice();
    try {
      await releaseReservation(token);
      if (isCurrent(token)) completeTerminal(state, message);
    } catch {
      // releaseReservation has already recorded release-failed and retained the lease.
    }
  };

  const makeReservedVoiceAdapter = (base: SupportVoiceLocalAdapter, reservation: CompanionLocalModelReservation): SupportVoiceLocalAdapter => {
    let modelPreparation: Promise<void> | null = null;
    const ensureModelReady = (signal: AbortSignal) => {
      modelPreparation ??= Promise.resolve().then(() => reservation.prepare(signal));
      return modelPreparation;
    };
    return {
    async prepare(token, signal): Promise<ReadonlyArray<SupportVoiceReadyKind>> {
      const [ready] = await Promise.all([base.prepare(token, signal), ensureModelReady(signal)]);
      signal.throwIfAborted();
      return ready;
    },
    startRing: (token, signal) => base.startRing(token, signal),
    playPickupCue: (token, signal) => base.playPickupCue(token, signal),
    async prepareGreeting(_placeholder, token, signal): Promise<PreparedSupportVoiceGreeting> {
      await ensureModelReady(signal);
      signal.throwIfAborted();
      const text = (await reservation.createGreeting(signal)).trim();
      signal.throwIfAborted();
      if (!text || text.length > 280) throw new Error("The reserved local Companion model did not produce a short greeting.");
      return base.prepareGreeting(text, token, signal);
    },
    startMicrophone: (token, signal, onLoss) => base.startMicrophone(token, signal, onLoss),
    cancel(token) { base.cancel(token); },
    dispose() { base.dispose(); },
    };
  };

  const reserveAndStart = async (modelId: string, smallerModelIds: string[]): Promise<CompanionCallSnapshot> => {
    if (disposed || voiceCleanupFailed || reservationPending || activeReservation) return current;
    if (!["idle", "capacity-blocked", "unavailable", "cancelled", "failed", "ended"].includes(current.state)) return current;
    if (!modelId) {
      setState("unavailable", "Choose a local Companion model before starting a call.");
      return current;
    }
    const token = ++generation;
    voiceFailureMessage = null;
    lastRequest = { modelId, smallerModelIds: [...new Set(smallerModelIds)].filter((id) => id && id !== modelId) };
    current = { ...current, requestedModelId: modelId, reservedModelId: null, reservationId: null, suggestedSmallerModelIds: [], localOnly: true };
    const abort = new AbortController();
    reserveAbort = abort;
    reservationPending = true;
    let timeoutFired = false;
    let resolveAbort!: (value: CapacityOutcome) => void;
    const aborted = new Promise<CapacityOutcome>((resolve) => { resolveAbort = resolve; });
    const onAbort = () => resolveAbort({ kind: "aborted" });
    abort.signal.addEventListener("abort", onAbort, { once: true });
    const timeoutHandle = clock.setTimeout(() => {
      timeoutFired = true;
      abort.abort();
    }, options.reservationTimeoutMs ?? DEFAULT_RESERVATION_TIMEOUT_MS);

    setState("reserving", `Requesting an exclusive local reservation for ${modelId}. No voice ring starts until the host confirms it.`);
    const pendingReservation: Promise<CapacitySettlement> = Promise.resolve()
      .then((): CompanionCapacityResult | Promise<CompanionCapacityResult> => {
        if (abort.signal.aborted) return { status: "unavailable", message: "The request never reached the local host." };
        return options.capacity.reserve({ route: "local-only", modelId, signal: abort.signal });
      })
      .then((value): CapacitySettlement => ({ kind: "capacity", value }), (): CapacitySettlement => ({ kind: "unknown" }));

    const outcome = await Promise.race([pendingReservation, aborted]);
    clock.clearTimeout(timeoutHandle);
    abort.signal.removeEventListener("abort", onAbort);
    if (reserveAbort === abort) reserveAbort = null;

    if (!isCurrent(token) || abort.signal.aborted || outcome.kind === "aborted") {
      const state = timeoutFired ? "failed" : "cancelled";
      const message = timeoutFired ? "The local model reservation timed out before a call could start." : "Call cancelled before ringing.";
      if (isCurrent(token)) setState(state, `${message} Waiting for the local host to confirm cleanup.`);
      const cleanupToken = generation;
      void pendingReservation.then(async (settlement) => {
        if (settlement.kind === "unknown") {
          if (isCurrent(cleanupToken)) setState("release-failed", "The local host did not confirm reservation ownership. New calls are blocked until the host reconciles the request.");
          return;
        }
        // Keep the gate closed until either no lease was granted, or the exact
        // late lease (never exposed to the voice adapter) is held for release.
        if (settlement.value.status !== "reserved") {
          reservationPending = false;
          if (isCurrent(cleanupToken)) setState(state, message);
          return;
        }
        activeReservation = settlement.value.reservation;
        reservationPending = false;
        if (disposed) await releaseReservation(cleanupToken).catch(() => undefined);
        else await finishTerminal(cleanupToken, state, message);
      });
      return current;
    }

    if (outcome.kind === "unknown") {
      setState("release-failed", "The local host did not confirm reservation ownership. New calls are blocked until the host reconciles the request.");
      return current;
    }
    reservationPending = false;
    if (outcome.value.status === "pressure") {
      const offered = new Set(lastRequest?.smallerModelIds ?? []);
      const suggestions = [...new Set(outcome.value.suggestedSmallerModelIds ?? [])].filter((id) => offered.has(id));
      setState("capacity-blocked", outcome.value.message || "The local host could not reserve capacity. Retry or explicitly choose a configured smaller model.", { suggestedSmallerModelIds: suggestions });
      return current;
    }
    if (outcome.value.status === "unavailable") {
      setState("unavailable", outcome.value.message || "Local model reservation is unavailable.");
      return current;
    }

    const reservation = outcome.value.reservation;
    if (!reservation.reservationId || reservation.modelId !== modelId) {
      activeReservation = reservation;
      current = { ...current, reservedModelId: reservation.modelId, reservationId: reservation.reservationId || null };
      await finishTerminal(token, "failed", "The host returned an invalid reservation; it was released and no call started.");
      return current;
    }
    activeReservation = reservation;
    releasePromise = null;
    current = { ...current, reservedModelId: reservation.modelId, reservationId: reservation.reservationId };
    let baseAdapter: SupportVoiceLocalAdapter;
    try {
      baseAdapter = options.createVoiceAdapter(reservation);
    } catch (error) {
      await finishTerminal(token, "unavailable", error instanceof Error ? error.message : "Verified local voice adapters are unavailable.");
      return current;
    }
    activeVoiceAdapter = makeReservedVoiceAdapter(baseAdapter, reservation);
    const voiceSession = createSupportVoiceCallSession({
      adapter: activeVoiceAdapter,
      clock,
      timeoutMs: options.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS,
      greetingTimeoutMs: options.greetingTimeoutMs,
      callSoundsEnabled: options.callSoundsEnabled ?? true,
      // The adapter replaces this placeholder with a bounded greeting from the reserved model.
      greeting: "Hello.",
      onEvent: (event) => {
        if (!ownsVoiceEvents(token)) return;
        options.onVoiceEvent?.(event);
        // A consumer can synchronously end the call while observing the event.
        if (!ownsVoiceEvents(token)) return;
        if (event.type === "error") voiceFailureMessage = event.message;
        if (event.type === "state") {
          if (terminalVoiceStates.has(event.state)) {
            const terminal = event.state as TerminalCallState;
            terminalCleanup = finishTerminal(token, terminal, terminal === "failed" ? voiceFailureMessage ?? "The local call could not continue." : terminal === "cancelled" ? "Call cancelled." : "Call ended.");
          } else {
            setState(event.state, event.state === "connecting" ? "Local engines are warming and the greeting is being prepared." : event.state === "picked-up" ? "Connected. The Companion is starting its greeting." : event.state === "greeting" ? "The Companion is speaking." : event.state === "starting-capture" ? "Starting the local microphone and speech recognition." : "Listening after the greeting.");
          }
        }
      },
    });
    activeVoiceSession = voiceSession;
    voiceSession.start();
    return current;
  };

  const stop = async (action: "cancel" | "end") => {
    // A synchronous connecting listener may run before the public snapshot leaves
    // "reserving". The attached session, not the display state, owns termination.
    const voiceSession = activeVoiceSession;
    if (voiceSession) {
      voiceSession[action]();
      await terminalCleanup;
      return;
    }
    const abort = reserveAbort;
    if (!reservationPending || !abort) return;
    ++generation;
    abort.abort();
    if (reserveAbort === abort) reserveAbort = null;
    setState("cancelled", "Call cancelled before ringing. Waiting for the local host to confirm cleanup.");
  };

  return {
    get snapshot() { return current; },
    start(modelId, explicitlyConfiguredSmallerModelIds = []) {
      return reserveAndStart(modelId.trim(), [...explicitlyConfiguredSmallerModelIds]);
    },
    retry() {
      if (!lastRequest) return Promise.resolve(current);
      return reserveAndStart(lastRequest.modelId, lastRequest.smallerModelIds);
    },
    chooseSmallerModel(modelId) {
      if (current.state !== "capacity-blocked" || !current.suggestedSmallerModelIds.includes(modelId) || !lastRequest) return Promise.resolve(current);
      return reserveAndStart(modelId, lastRequest.smallerModelIds.filter((candidate) => candidate !== modelId));
    },
    cancel() { return stop("cancel"); },
    end() { return stop("end"); },
    async retryRelease() {
      if (reservationPending || activeVoiceSession || current.state === "releasing") return false;
      if (!activeReservation) return true;
      if (!disposed && current.state !== "release-failed") return false;
      const token = generation;
      try {
        await releaseReservation(token);
        if (isCurrent(token) && current.state === "release-failed") {
          const recovered = terminalTarget ?? { state: "failed" as const, message: "The local reservation was released. Retry the call when ready." };
          completeTerminal(recovered.state, recovered.message);
        }
        return true;
      }
      catch { return false; }
    },
    async dispose() {
      if (disposed) return;
      if (activeVoiceSession) {
        activeVoiceSession.end();
        await terminalCleanup;
      } else if (reserveAbort) {
        ++generation;
        reserveAbort.abort();
      }
      disposed = true;
      await releaseReservation(generation).catch(() => undefined);
    },
  };
}
