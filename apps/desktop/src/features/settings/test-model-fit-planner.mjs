import assert from "node:assert/strict";
import { planModelFit, MODEL_FIT_ROLES } from "./model-fit-planner.mjs";

const GiB = 1024 ** 3;
const evaluatedAtUtc = "2026-12-11T20:00:10Z";
const hardware = (ram = 96 * GiB, vram = 48 * GiB, loadedModels = []) => ({
  capturedAtUtc: "2026-12-11T20:00:00Z",
  ramTotalBytes: 128 * GiB,
  ramAvailableBytes: ram,
  cpuUtilizationPercent: 12,
  gpu: { name: "Fixture GPU", totalBytes: 64 * GiB, availableBytes: vram, utilizationPercent: 9, availabilityScope: "system-free" },
  scheduler: { activeTaskCount: 1, queuedTaskCount: 2, executionSlotLimit: 4, effectiveAvailableRamBytes: 40 * GiB, effectiveAvailableGpuBytes: 20 * GiB, estimateBasis: "synthetic coding queue estimate" },
  runtime: { loadedModelsKnown: true, loadedModels, loadedRamBytes: 0, loadedGpuBytes: 0, loadedModelNote: null },
});
const engines = {
  FixtureCPU: { cpuOnly: true, gpuExecution: false, hybridOffload: false, placementControl: false },
  FixtureGPU: { cpuOnly: false, gpuExecution: true, hybridOffload: false, placementControl: false },
  FixtureHybrid: { cpuOnly: false, gpuExecution: true, hybridOffload: true, placementControl: true },
};
function model(runtime, id, mode, weightRam, weightVram, contextRam = 512 * 1024 ** 2, contextVram = 1024 ** 2, peakRam = 256 * 1024 ** 2, peakVram = 512 * 1024 ** 2) {
  return {
    runtime,
    id,
    contextLength: 8192,
    placement: { mode, weightRamBytes: weightRam, weightVramBytes: weightVram, weightEvidence: "estimated" },
    contextCachePerSession: { ramBytes: contextRam, vramBytes: contextVram },
    contextEvidence: "estimated",
    peakBuffersPerSession: { ramBytes: peakRam, vramBytes: peakVram },
    peakEvidence: "estimated",
  };
}
const role = (modelSpec, sessionsToAdmit = 1) => ({ enabled: true, model: modelSpec, sessionsToAdmit });
const evaluate = (input) => planModelFit({ ...input, evaluatedAtUtc });

// 1. Every explicit role is within the separate RAM/VRAM headrooms.
const allRoles = Object.fromEntries(MODEL_FIT_ROLES.map((key) => [key, role(model("FixtureGPU", `m-${key}`, "gpu", 512 * 1024 ** 2, 2 * GiB))]));
const allFit = evaluate({ roles: allRoles, hardware: hardware(), engineCapabilities: engines });
assert.equal(allFit.state, "fits");
assert.equal(allFit.suggestion, "start");
assert.equal(allFit.advisoryOnly, true);
assert.equal(allFit.reservesMemory, false);
assert.equal(allFit.models.length, 7, "different role models must be accounted independently");
assert.equal(allFit.resources.ram.status, "fits-estimate");
assert.equal(allFit.resources.vram.status, "fits-estimate");
const measuredModel = model("FixtureGPU", "measured", "gpu", GiB, GiB);
measuredModel.placement.weightEvidence = "measured";
measuredModel.contextEvidence = "measured";
measuredModel.peakEvidence = "measured";
const measuredPlan = evaluate({ roles: { chat: role(measuredModel) }, hardware: hardware(), engineCapabilities: engines });
assert.equal(measuredPlan.confidence, "measured");
assert.equal(measuredPlan.resources.vram.status, "fits-measured");

// 2. Same runtime/model weights are counted once; each concurrent context and peak buffer remains per session.
const shared = model("FixtureGPU", "shared-qwen", "gpu", 2 * GiB, 6 * GiB, 300 * 1024 ** 2, 400 * 1024 ** 2, 100 * 1024 ** 2, 200 * 1024 ** 2);
const sharedPlan = evaluate({
  roles: { chat: role(shared), coding: role(shared), subagents: role(shared, 3) },
  hardware: hardware(),
  engineCapabilities: engines,
});
assert.equal(sharedPlan.models.length, 1);
assert.equal(sharedPlan.incremental.sharedWeights.ramBytes, 2 * GiB);
assert.equal(sharedPlan.incremental.sharedWeights.vramBytes, 6 * GiB);
assert.equal(sharedPlan.incremental.contextsAndPeakBuffers.ramBytes, 5 * (300 + 100) * 1024 ** 2);
assert.equal(sharedPlan.incremental.contextsAndPeakBuffers.vramBytes, 5 * (400 + 200) * 1024 ** 2);

// 3. One loaded model is already in current free-memory telemetry; don't count its weights as new or subtract occupancy twice.
const resident = model("FixtureGPU", "resident", "gpu", 4 * GiB, 8 * GiB);
const residentPlan = evaluate({
  roles: { chat: role(resident) },
  hardware: hardware(7 * GiB, 3 * GiB, [{ runtime: "FixtureGPU", model: "resident", ramBytes: 4 * GiB, gpuBytes: 8 * GiB }]),
  engineCapabilities: engines,
  currentJobs: [{ role: "image", ramBytes: GiB, vramBytes: GiB }],
});
assert.equal(residentPlan.models[0].alreadyResident, true);
assert.deepEqual(residentPlan.incremental.sharedWeights, { ramBytes: 0, vramBytes: 0 });
assert.equal(residentPlan.currentOccupancy.loadedModelRamBytes, 4 * GiB);
assert.equal(residentPlan.currentOccupancy.activeJobRamBytes, GiB);
assert.equal(residentPlan.currentOccupancy.combinedTotalBytes, null, "loaded and active-job counters can overlap");
assert.equal(residentPlan.currentOccupancy.scheduler.activeTaskCount, 1);
assert.equal(residentPlan.incremental.total.ramBytes, 768 * 1024 ** 2, "free-memory snapshot already includes current occupancy");
assert.equal(residentPlan.state, "fits", "current reported occupancy must not be subtracted from free memory a second time");

// 4. CPU-only is allowed only with positive explicit engine capability and RAM placement.
const cpuRole = { chat: role(model("FixtureCPU", "cpu-qwen", "cpu", 8 * GiB, 0, 1 * GiB, 0, 512 * 1024 ** 2, 0)) };
const cpuPlan = evaluate({ roles: cpuRole, hardware: hardware(32 * GiB, null), engineCapabilities: engines });
assert.equal(cpuPlan.state, "fits");
assert.equal(cpuPlan.resources.vram.status, "not-required");
const cpuCapabilityUnknown = evaluate({ roles: cpuRole, hardware: hardware(), engineCapabilities: {} });
assert.equal(cpuCapabilityUnknown.state, "unknown");
const cpuUnsupported = evaluate({ roles: cpuRole, hardware: hardware(), engineCapabilities: { FixtureCPU: { cpuOnly: false } } });
assert.equal(cpuUnsupported.state, "unsupported");
assert.equal(cpuUnsupported.suggestion, "queue");

// 5. Hybrid requires both engine capability and explicit placement control and split estimates.
const hybrid = { coding: role(model("FixtureHybrid", "hybrid-qwen", "hybrid", 3 * GiB, 5 * GiB)) };
assert.equal(evaluate({ roles: hybrid, hardware: hardware(), engineCapabilities: engines }).state, "fits");
const hybridUnsupported = evaluate({ roles: hybrid, hardware: hardware(), engineCapabilities: { FixtureHybrid: { hybridOffload: true, placementControl: false } } });
assert.equal(hybridUnsupported.state, "unsupported");
assert.match(hybridUnsupported.reasons.join(" "), /placement control/);
const hybridCapabilityUnknown = evaluate({ roles: hybrid, hardware: hardware(), engineCapabilities: { FixtureHybrid: { gpuExecution: true, hybridOffload: true } } });
assert.equal(hybridCapabilityUnknown.state, "unknown", "missing placement-control metadata is unknown, not a hybrid-capability claim");

// 6. Headroom pressure advises queueing and does not change the assignment.
const pressure = evaluate({
  roles: { image: role(model("FixtureGPU", "large-image", "gpu", 8 * GiB, 12 * GiB, 2 * GiB, 2 * GiB, GiB, GiB)) },
  hardware: hardware(5 * GiB, 8 * GiB),
  engineCapabilities: engines,
});
assert.equal(pressure.state, "pressure");
assert.equal(pressure.suggestion, "queue");
assert.equal(pressure.resources.ram.status, "pressure");
assert.equal(pressure.changesRuntime, false);

// 7. Missing context/KV, peak, placement evidence, or GPU telemetry never becomes a fit.
const incomplete = model("FixtureGPU", "incomplete", "gpu", 2 * GiB, 3 * GiB);
delete incomplete.contextCachePerSession;
delete incomplete.peakEvidence;
const unknownPlan = evaluate({ roles: { chat: role(incomplete) }, hardware: { ...hardware(), gpu: null }, engineCapabilities: engines });
assert.equal(unknownPlan.state, "unknown");
assert.equal(unknownPlan.suggestion, "hold-for-measurement");
assert.equal(unknownPlan.resources.ram.status, "unknown");
assert.equal(unknownPlan.resources.vram.status, "unknown");
assert.notEqual(unknownPlan.state, "fits");
assert.equal(evaluate({ roles: {}, hardware: hardware(), engineCapabilities: engines }).state, "unknown");
const stalePlan = planModelFit({ roles: { chat: role(model("FixtureGPU", "stale", "gpu", GiB, GiB)) }, hardware: hardware(), engineCapabilities: engines, evaluatedAtUtc: "2026-12-11T20:01:00Z" });
assert.equal(stalePlan.snapshotFresh, false);
assert.equal(stalePlan.state, "unknown", "stale resource readings cannot produce a fit");
const unknownResidency = evaluate({ roles: { chat: role(model("FixtureGPU", "unknown-residency", "gpu", GiB, GiB)) }, hardware: { ...hardware(), runtime: { loadedModelsKnown: false, loadedModels: [] } }, engineCapabilities: engines });
assert.equal(unknownResidency.state, "unknown", "unknown loaded-model state cannot become a fit");

const overflowModel = model("FixtureGPU", "overflow", "gpu", 1, 1, Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER, 0);
const overflowPlan = evaluate({ roles: { coding: role(overflowModel) }, hardware: hardware(), engineCapabilities: engines });
assert.equal(overflowPlan.state, "unknown", "overflowing aggregates must never be treated as fitting");
assert.equal(overflowPlan.resources.ram.requiredBytes, null);

const report = {
  allRolesFit: { state: allFit.state, modelCount: allFit.models.length, ram: allFit.resources.ram.status, vram: allFit.resources.vram.status },
  evidenceLabels: { explicitMeasured: measuredPlan.confidence, missingData: "unknown is a non-fit state" },
  sharedModelFiveSessions: { state: sharedPlan.state, uniqueModels: sharedPlan.models.length, weightsRamGiB: sharedPlan.incremental.sharedWeights.ramBytes / GiB, weightsVramGiB: sharedPlan.incremental.sharedWeights.vramBytes / GiB, contextAndPeakSessions: 5 },
  residentAndCurrentJob: { state: residentPlan.state, incrementalRamMiB: residentPlan.incremental.total.ramBytes / 1024 ** 2, loadedModelRamGiB: residentPlan.currentOccupancy.loadedModelRamBytes / GiB, activeJobRamGiB: residentPlan.currentOccupancy.activeJobRamBytes / GiB, note: "separate potentially overlapping sources; current jobs are not double-subtracted" },
  cpuOnly: { explicitSupport: cpuPlan.state, unknownSupport: cpuCapabilityUnknown.state, explicitNoSupport: cpuUnsupported.state },
  hybrid: { explicitSupport: "fits", missingPlacementControl: hybridCapabilityUnknown.state, explicitNoControl: hybridUnsupported.state },
  pressure: { state: pressure.state, suggestion: pressure.suggestion },
  unknowns: { state: unknownPlan.state, suggestion: unknownPlan.suggestion, missingGpuTelemetry: unknownPlan.resources.vram.status },
  staleAndResidency: { stale: stalePlan.state, unknownLoadedModels: unknownResidency.state },
  numericOverflow: { state: overflowPlan.state, ramStatus: overflowPlan.resources.ram.status },
};
console.log(JSON.stringify(report, null, 2));
console.error(`PASS: ${MODEL_FIT_ROLES.length} explicit role classes; 10 planner fixtures.`);
