import assert from "node:assert/strict";
import {
  createCompanionCallSession,
  type CompanionCapacityProvider,
  type CompanionCapacityResult,
  type CompanionLocalModelReservation,
} from "../apps/desktop/src/features/companion/companionCallSession.ts";
import type {
  PreparedSupportVoiceGreeting,
  SupportVoiceLocalAdapter,
  SupportVoicePlayback,
  SupportVoiceRing,
} from "../apps/desktop/src/features/personas/supportVoiceCallSession.ts";

class FakeClock {
  now = 0;
  nextId = 1;
  timers = new Map<number, { at: number; callback: () => void }>();
  setTimeout = (callback: () => void, delayMs: number) => {
    const id = this.nextId++;
    this.timers.set(id, { at: this.now + delayMs, callback });
    return id;
  };
  clearTimeout = (handle: unknown) => { this.timers.delete(handle as number); };
  tick = (durationMs: number) => {
    const target = this.now + durationMs;
    while (true) {
      const due = [...this.timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.now = due[1].at;
      this.timers.delete(due[0]);
      due[1].callback();
    }
    this.now = target;
  };
}

class Deferred<T> {
  promise: Promise<T>;
  resolve!: (value: T) => void;
  reject!: (error: unknown) => void;
  constructor() { this.promise = new Promise<T>((resolve, reject) => { this.resolve = resolve; this.reject = reject; }); }
}

const flush = async () => { for (let i = 0; i < 5; i += 1) await new Promise<void>(resolve => setImmediate(resolve)); };
const ready = ["mic", "moonshine", "model", "speaker"] as const;

function harness(options: { gateModel?: boolean; gateGreeting?: boolean; releaseFailures?: number; capacityResults?: Array<CompanionCapacityResult | Deferred<CompanionCapacityResult>> } = {}) {
  const events: string[] = [];
  const calls: Array<{ requestedModelId: string; signal: AbortSignal }> = [];
  const reservations: Array<{ value: CompanionLocalModelReservation; released: number; modelReady: Deferred<void>; greeting: Deferred<string> }> = [];
  const releasesByModel = new Map<string, number>();
  const releaseAttemptsByModel = new Map<string, number>();
  const modelReadyGates: Deferred<void>[] = [];
  const greetingGates: Deferred<string>[] = [];
  const playbackGates: Array<Deferred<void>> = [];
  const voiceAdapters: SupportVoiceLocalAdapter[] = [];
  let adapterFactoryCalls = 0;
  let micStarts = 0;
  let ringStarts = 0;
  let pickupCount = 0;
  let greetingPlays = 0;
  let capacityCall = 0;
  const capacity: CompanionCapacityProvider = {
    async reserve({ modelId, signal }) {
      calls.push({ requestedModelId: modelId, signal });
      events.push(`reserve.request:${modelId}`);
      const result = options.capacityResults?.[capacityCall++];
      if (result instanceof Deferred) return result.promise;
      if (result) return result;
      const modelReady = new Deferred<void>();
      const greeting = new Deferred<string>();
      if (!options.gateModel) modelReady.resolve();
      if (!options.gateGreeting) greeting.resolve("Hi. I’m ready to talk through your Skai workspace.");
      modelReadyGates.push(modelReady);
      greetingGates.push(greeting);
      let released = 0;
      const reservation: CompanionLocalModelReservation = {
        reservationId: `lease-${capacityCall}`,
        modelId,
        prepare: async (leaseSignal) => { events.push(`model.warm:${modelId}`); if (leaseSignal.aborted) throw new DOMException("aborted", "AbortError"); await modelReady.promise; },
        createGreeting: async (leaseSignal) => { events.push(`model.greeting:${modelId}`); if (leaseSignal.aborted) throw new DOMException("aborted", "AbortError"); return greeting.promise; },
        release: () => {
          const attempts = (releaseAttemptsByModel.get(modelId) ?? 0) + 1;
          releaseAttemptsByModel.set(modelId, attempts);
          events.push(`lease.release:${modelId}`);
          if (attempts <= (options.releaseFailures ?? 0)) throw new Error("synthetic host release failure");
          released += 1;
          releasesByModel.set(modelId, (releasesByModel.get(modelId) ?? 0) + 1);
        },
      };
      reservations.push({ value: reservation, get released() { return released; }, modelReady, greeting });
      events.push(`reserve.acquired:${modelId}`);
      return { status: "reserved", reservation };
    },
  };

  const createVoiceAdapter = (): SupportVoiceLocalAdapter => {
    adapterFactoryCalls += 1;
    const adapter: SupportVoiceLocalAdapter = {
      async prepare(_token, signal) { events.push("voice.prepare"); if (signal.aborted) throw new DOMException("aborted", "AbortError"); return ready; },
      startRing() {
        ringStarts += 1;
        events.push("ring.start");
        let active = true;
        const ring: SupportVoiceRing = { stop() { if (active) { active = false; events.push("ring.stop"); } }, dispose() { active = false; events.push("ring.dispose"); } };
        return ring;
      },
      async playPickupCue() { pickupCount += 1; events.push("pickup"); },
      async prepareGreeting(text) {
        events.push(`tts.buffer:${text}`);
        const gate = new Deferred<void>();
        if (!options.gateGreeting) gate.resolve();
        playbackGates.push(gate);
        let bufferDisposed = false;
        const prepared: PreparedSupportVoiceGreeting = {
          play() {
            assert.equal(bufferDisposed, false);
            greetingPlays += 1;
            events.push("tts.play");
            const started = Promise.resolve();
            const completed = gate.promise;
            const playback: SupportVoicePlayback = { started, completed, cancel: () => { events.push("tts.cancel"); }, dispose: () => { events.push("tts.dispose"); } };
            return playback;
          },
          dispose() { bufferDisposed = true; events.push("tts.buffer.dispose"); },
        };
        return prepared;
      },
      startMicrophone(_token, signal) { assert.equal(signal.aborted, false); micStarts += 1; events.push("mic.start"); },
      cancel() { events.push("voice.cancel"); },
      dispose() { events.push("voice.dispose"); },
    };
    voiceAdapters.push(adapter);
    return adapter;
  };

  const clock = new FakeClock();
  const call = createCompanionCallSession({ capacity, createVoiceAdapter, clock, reservationTimeoutMs: 1_000, callTimeoutMs: 5_000 });
  return {
    call, events, calls, reservations, modelReadyGates, greetingGates, playbackGates, releasesByModel, releaseAttemptsByModel, voiceAdapters, clock,
    get adapterFactoryCalls() { return adapterFactoryCalls; }, get micStarts() { return micStarts; }, get ringStarts() { return ringStarts; },
    get pickupCount() { return pickupCount; }, get greetingPlays() { return greetingPlays; },
  };
}

async function capacityIsAcquiredBeforeRingAndGreetingBeforeMic() {
  const h = harness({ gateModel: true, gateGreeting: true });
  const starting = h.call.start("companion-4b", ["companion-2b"]);
  await flush();
  assert.equal(h.call.snapshot.state, "connecting");
  assert.ok(h.events.indexOf("reserve.acquired:companion-4b") < h.events.indexOf("ring.start"), "host reservation must exist before ringing");
  assert.equal(h.ringStarts, 1);
  assert.equal(h.micStarts, 0);
  assert.equal(h.pickupCount, 0);
  assert.ok(h.events.indexOf("model.warm:companion-4b") >= 0);
  assert.equal(h.events.includes("model.greeting:companion-4b"), false, "greeting generation waits for the exact reserved model to warm");
  h.modelReadyGates[0].resolve();
  await flush();
  assert.ok(h.events.indexOf("model.warm:companion-4b") < h.events.indexOf("model.greeting:companion-4b"), "reserved model warms before it generates the greeting");
  h.greetingGates[0].resolve("Hi. I’m ready to talk through your Skai workspace.");
  await flush();
  assert.equal(h.call.snapshot.state, "connecting", "must keep ringing until TTS has decoded a playable buffer");
  assert.equal(h.pickupCount, 0);
  h.clock.tick(0);
  await flush();
  assert.equal(h.call.snapshot.state, "greeting");
  assert.equal(h.pickupCount, 1);
  assert.equal(h.greetingPlays, 1);
  assert.equal(h.micStarts, 0, "mic opens only after greeting playback completes");
  const ringStop = h.events.indexOf("ring.stop");
  const pickup = h.events.indexOf("pickup");
  const greeting = h.events.indexOf("tts.play");
  assert.ok(ringStop >= 0 && ringStop < pickup && pickup < greeting, "ring stops, pickup plays once, then greeting starts");
  h.playbackGates[0].resolve();
  await flush();
  assert.equal(h.call.snapshot.state, "listening");
  assert.equal(h.micStarts, 1);
  await h.call.end();
  assert.equal(h.releasesByModel.get("companion-4b"), 1, "hangup releases the actual host reservation once");
  assert.equal(h.call.snapshot.state, "ended");
  await starting;
}

async function pressureOffersOnlyExplicitlyConfiguredSmallerChoices() {
  const h = harness({ capacityResults: [
    { status: "pressure", message: "Another local task owns the available GPU budget.", suggestedSmallerModelIds: ["companion-2b", "unconfigured", "companion-4b"] },
    undefined as unknown as CompanionCapacityResult,
  ] });
  const first = await h.call.start("companion-4b", ["companion-2b"]);
  assert.equal(first.state, "capacity-blocked");
  assert.deepEqual(first.suggestedSmallerModelIds, ["companion-2b"]);
  assert.equal(h.ringStarts, 0);
  assert.equal(h.adapterFactoryCalls, 0);
  assert.equal(h.calls.length, 1, "pressure does not silently try a smaller model");
  await h.call.chooseSmallerModel("unconfigured");
  assert.equal(h.calls.length, 1, "an unapproved model choice is ignored");
  const recovered = await h.call.chooseSmallerModel("companion-2b");
  assert.equal(recovered.reservedModelId, "companion-2b");
  assert.equal(h.calls[1].requestedModelId, "companion-2b");
  assert.equal(h.ringStarts, 1, "ring begins only after the explicitly selected model was reserved");
  await h.call.cancel();
  assert.equal(h.releasesByModel.get("companion-2b"), 1);
}

async function retryAfterPressureKeepsRequestedModelAndRecoversWithoutAutoSwap() {
  const h = harness({ capacityResults: [
    { status: "pressure", message: "Busy.", suggestedSmallerModelIds: ["companion-2b"] },
    undefined as unknown as CompanionCapacityResult,
  ] });
  await h.call.start("companion-4b", ["companion-2b"]);
  const recovered = await h.call.retry();
  assert.deepEqual(h.calls.map((call) => call.requestedModelId), ["companion-4b", "companion-4b"]);
  assert.equal(recovered.reservedModelId, "companion-4b", "retry recovers capacity on the same selected model");
  assert.equal(h.ringStarts, 1);
  await h.call.cancel();
}

async function capacityTimeoutAndLateLeaseAreReleasedWithoutRinging() {
  const late = new Deferred<CompanionCapacityResult>();
  const h = harness({ capacityResults: [late] });
  const started = h.call.start("companion-4b", ["companion-2b"]);
  await flush();
  h.clock.tick(1_000);
  await started;
  assert.equal(h.call.snapshot.state, "failed");
  assert.equal(h.ringStarts, 0);
  assert.equal(h.adapterFactoryCalls, 0);
  let releases = 0;
  late.resolve({ status: "reserved", reservation: { reservationId: "late-lease", modelId: "companion-4b", prepare: async () => undefined, createGreeting: async () => "hi", release: () => { releases += 1; } } });
  await flush();
  assert.equal(releases, 1, "late acquired capacity must not leak after timeout");
}

async function cancellingReservationAndStaleVoiceCallbacksCannotPickUp() {
  const late = new Deferred<CompanionCapacityResult>();
  const pressureHarness = harness({ capacityResults: [late] });
  const pending = pressureHarness.call.start("companion-4b");
  await flush();
  await pressureHarness.call.cancel();
  assert.equal(pressureHarness.call.snapshot.state, "cancelled");
  let lateReleases = 0;
  late.resolve({ status: "reserved", reservation: { reservationId: "cancelled-lease", modelId: "companion-4b", prepare: async () => undefined, createGreeting: async () => "hi", release: () => { lateReleases += 1; } } });
  await pending;
  await flush();
  assert.equal(lateReleases, 1);
  assert.equal(pressureHarness.ringStarts, 0);

  const h = harness({ gateModel: true, gateGreeting: true });
  await h.call.start("companion-4b");
  await flush();
  assert.equal(h.call.snapshot.state, "connecting");
  await h.call.cancel();
  assert.equal(h.call.snapshot.state, "cancelled");
  h.modelReadyGates[0].resolve();
  h.greetingGates[0].resolve("stale hello");
  await flush();
  h.clock.tick(0);
  await flush();
  assert.equal(h.pickupCount, 0);
  assert.equal(h.micStarts, 0);
  assert.equal(h.releasesByModel.get("companion-4b"), 1);
}

async function unavailableCapacityRemainsFailClosed() {
  const h = harness({ capacityResults: [{ status: "unavailable", message: "No local reservation API." }] });
  await h.call.start("companion-4b");
  assert.equal(h.call.snapshot.state, "unavailable");
  assert.equal(h.ringStarts, 0);
  assert.equal(h.adapterFactoryCalls, 0);
  await h.call.dispose();
}

async function releaseFailureBlocksNewCallsUntilExplicitRecovery() {
  const h = harness({ releaseFailures: 1 });
  await h.call.start("companion-4b");
  await flush();
  h.clock.tick(0);
  await flush();
  assert.equal(h.call.snapshot.state, "listening");
  await h.call.end();
  assert.equal(h.call.snapshot.state, "release-failed");
  const blocked = await h.call.start("companion-2b");
  assert.equal(blocked.state, "release-failed", "do not allocate while the previous host lease may still be live");
  assert.deepEqual(h.calls.map((call) => call.requestedModelId), ["companion-4b"]);
  assert.equal(await h.call.retryRelease(), true);
  assert.equal(h.call.snapshot.state, "ended");
  assert.equal(h.releaseAttemptsByModel.get("companion-4b"), 2);
  assert.equal(h.releasesByModel.get("companion-4b"), 1);
}

await capacityIsAcquiredBeforeRingAndGreetingBeforeMic();
await pressureOffersOnlyExplicitlyConfiguredSmallerChoices();
await retryAfterPressureKeepsRequestedModelAndRecoversWithoutAutoSwap();
await capacityTimeoutAndLateLeaseAreReleasedWithoutRinging();
await cancellingReservationAndStaleVoiceCallbacksCannotPickUp();
await unavailableCapacityRemainsFailClosed();
await releaseFailureBlocksNewCallsUntilExplicitRecovery();
console.log("Companion call session passed: reserve-before-ring, greeting/mic ordering, capacity pressure and explicit smaller choice, same-model retry, timeout/cancel with late lease cleanup, stale callback suppression, and hangup release");
