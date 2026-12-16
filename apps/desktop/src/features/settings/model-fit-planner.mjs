const ROLE_KEYS = ["chat", "coding", "subagents", "image", "companionLlm", "companionStt", "companionTts"];
const validBytes = (value) => Number.isSafeInteger(value) && value >= 0;
const isBytes = (value) => validBytes(value);
const pairKnown = (pair) => pair && isBytes(pair.ramBytes) && isBytes(pair.vramBytes);
const validEvidence = (value) => value === "estimated" || value === "measured";
const addBytes = (left, right) => Number.isSafeInteger(left + right) ? left + right : null;
const sumBytes = (values) => values.reduce((sum, value) => sum === null || !isBytes(value) ? null : addBytes(sum, value), 0);

function snapshotResource(snapshot, resource, fresh) {
  if (!fresh) return { bytes: null, basis: "unknown: capacity snapshot is stale or its timestamp could not be verified" };
  if (resource === "ram") {
    return isBytes(snapshot?.ramAvailableBytes)
      ? { bytes: snapshot.ramAvailableBytes, basis: "measured OS available RAM" }
      : { bytes: null, basis: "unknown: OS available RAM was not reported" };
  }
  const gpu = snapshot?.gpu;
  if (isBytes(gpu?.availableBytes) && ["system-free", "application-budget"].includes(gpu?.availabilityScope)) {
    return {
      bytes: gpu.availableBytes,
      basis: gpu.availabilityScope === "system-free" ? "measured system-free VRAM" : "configured application VRAM budget headroom",
    };
  }
  return { bytes: null, basis: "unknown: no supported free-VRAM or app-budget reading" };
}

function summarizeCurrentOccupancy(snapshot, jobs = []) {
  const loaded = snapshot?.runtime;
  const loadedRows = loaded?.loadedModelsKnown === true && Array.isArray(loaded.loadedModels) ? loaded.loadedModels : null;
  const modelRows = loadedRows?.map((item) => ({
    kind: "loaded model",
    name: `${item.runtime ?? "runtime"}/${item.model ?? "model"}`,
    ramBytes: isBytes(item.ramBytes) ? item.ramBytes : null,
    vramBytes: isBytes(item.gpuBytes) ? item.gpuBytes : null,
  })) ?? [];
  const jobRows = jobs.map((item) => ({
    kind: "active job",
    name: String(item.name ?? item.role ?? "unnamed job"),
    ramBytes: isBytes(item.ramBytes) ? item.ramBytes : null,
    vramBytes: isBytes(item.vramBytes) ? item.vramBytes : null,
  }));
  const rows = [...modelRows, ...jobRows];
  const loadedRamBytes = loadedRows !== null && modelRows.every((row) => row.ramBytes !== null) ? sumBytes(modelRows.map((row) => row.ramBytes)) : null;
  const loadedVramBytes = loadedRows !== null && modelRows.every((row) => row.vramBytes !== null) ? sumBytes(modelRows.map((row) => row.vramBytes)) : null;
  const jobsRamBytes = jobRows.every((row) => row.ramBytes !== null) ? sumBytes(jobRows.map((row) => row.ramBytes)) : null;
  const jobsVramBytes = jobRows.every((row) => row.vramBytes !== null) ? sumBytes(jobRows.map((row) => row.vramBytes)) : null;
  return {
    known: loadedRows !== null && rows.every((row) => row.ramBytes !== null && row.vramBytes !== null),
    loadedModelsKnown: loadedRows !== null,
    loadedModelRamBytes: loadedRamBytes,
    loadedModelVramBytes: loadedVramBytes,
    activeJobRamBytes: jobsRamBytes,
    activeJobVramBytes: jobsVramBytes,
    combinedTotalBytes: null,
    scheduler: snapshot?.scheduler ? {
      activeTaskCount: Number.isInteger(snapshot.scheduler.activeTaskCount) ? snapshot.scheduler.activeTaskCount : null,
      queuedTaskCount: Number.isInteger(snapshot.scheduler.queuedTaskCount) ? snapshot.scheduler.queuedTaskCount : null,
      executionSlotLimit: Number.isInteger(snapshot.scheduler.executionSlotLimit) ? snapshot.scheduler.executionSlotLimit : null,
      limitingResource: snapshot.scheduler.limitingResource ?? null,
      effectiveAvailableRamBytes: isBytes(snapshot.scheduler.effectiveAvailableRamBytes) ? snapshot.scheduler.effectiveAvailableRamBytes : null,
      effectiveAvailableVramBytes: isBytes(snapshot.scheduler.effectiveAvailableGpuBytes) ? snapshot.scheduler.effectiveAvailableGpuBytes : null,
      estimateBasis: snapshot.scheduler.estimateBasis ?? null,
      note: "Current task scheduler estimate is reported for context only; it is coding-task policy, not a fit proof for all configured roles.",
    } : null,
    rows,
    accounting: "Informational by source. Loaded-model and active-job values may overlap, so no combined total is claimed. Do not subtract these values from free-memory readings; those readings normally already include resident allocations.",
  };
}

function roleEstimate(roleKey, setting, engineCapabilities, loadedKeys) {
  if (!setting || setting.enabled !== true) return { role: roleKey, enabled: false, state: "disabled", sessions: 0, reasons: [] };
  const reasons = [];
  let unsupported = false;
  let capabilitiesKnown = true;
  const model = setting.model;
  const sessions = Number.isInteger(setting.sessionsToAdmit) && setting.sessionsToAdmit >= 1 && setting.sessionsToAdmit <= 32 ? setting.sessionsToAdmit : null;
  const runtime = typeof model?.runtime === "string" ? model.runtime.trim() : "";
  const modelId = typeof model?.id === "string" ? model.id.trim() : "";
  const engine = engineCapabilities?.[runtime];
  if (!runtime || !modelId) reasons.push("A local runtime and model identity are required.");
  if (!sessions) reasons.push("Sessions to admit is unknown or outside the supported range (1–32).");
  const checkCapability = (key, label) => {
    if (engine?.[key] === true) return;
    if (engine?.[key] === false) {
      unsupported = true;
      reasons.push(`${label} is explicitly unsupported by ${runtime || "the selected engine"}.`);
    } else {
      capabilitiesKnown = false;
      reasons.push(`${label} support is unknown for ${runtime || "the selected engine"}.`);
    }
  };

  const placement = model?.placement;
  if (!placement || !["cpu", "gpu", "hybrid"].includes(placement.mode)) {
    reasons.push("Execution placement is unknown; no CPU/GPU split is inferred.");
  } else if (placement.mode === "cpu") {
    checkCapability("cpuOnly", "CPU-only placement");
  } else if (placement.mode === "gpu") {
    checkCapability("gpuExecution", "GPU placement");
  } else if (placement.mode === "hybrid") {
    checkCapability("gpuExecution", "GPU execution for hybrid placement");
    checkCapability("hybridOffload", "Hybrid offload");
    checkCapability("placementControl", "Hybrid placement control");
  }

  const weightPair = placement && pairKnown({ ramBytes: placement.weightRamBytes, vramBytes: placement.weightVramBytes })
    ? { ramBytes: placement.weightRamBytes, vramBytes: placement.weightVramBytes }
    : null;
  if (!weightPair) reasons.push("Weight placement bytes are unknown; package size is not treated as runtime memory.");
  if (!validEvidence(placement?.weightEvidence)) reasons.push("Weight estimate evidence is unknown.");
  if (placement?.mode === "cpu" && weightPair && (weightPair.ramBytes <= 0 || weightPair.vramBytes !== 0)) reasons.push("CPU-only estimates must place all model weights in RAM and none in VRAM.");
  if (placement?.mode === "gpu" && weightPair && weightPair.vramBytes <= 0) reasons.push("GPU placement requires an explicit positive VRAM weight estimate.");
  if (placement?.mode === "hybrid" && weightPair && (weightPair.ramBytes <= 0 || weightPair.vramBytes <= 0)) reasons.push("Hybrid placement requires explicit positive RAM and VRAM split estimates.");

  const contextPair = model?.contextCachePerSession;
  const contextKnown = pairKnown(contextPair);
  if (!contextKnown) reasons.push("Per-session context/KV-cache memory is unknown for the configured context.");
  if (!validEvidence(model?.contextEvidence)) reasons.push("Context/KV-cache estimate evidence is unknown.");
  const peakPair = model?.peakBuffersPerSession;
  const peakKnown = pairKnown(peakPair);
  if (!peakKnown) reasons.push("Per-session peak-buffer memory is unknown.");
  if (!validEvidence(model?.peakEvidence)) reasons.push("Peak-buffer estimate evidence is unknown.");

  const identity = runtime && modelId ? `${runtime.toLowerCase()}|${modelId.toLowerCase()}` : "";
  const weightsAlreadyResident = identity ? loadedKeys.has(identity) : false;
  if (placement?.mode === "cpu" && weightPair && (weightPair.ramBytes <= 0 || weightPair.vramBytes !== 0)) unsupported = true;
  if (placement?.mode === "gpu" && weightPair && weightPair.vramBytes <= 0) unsupported = true;
  if (placement?.mode === "hybrid" && weightPair && (weightPair.ramBytes <= 0 || weightPair.vramBytes <= 0)) unsupported = true;
  const known = !unsupported && capabilitiesKnown && Boolean(sessions && weightPair && contextKnown && peakKnown && runtime && modelId && validEvidence(placement?.weightEvidence) && validEvidence(model?.contextEvidence) && validEvidence(model?.peakEvidence));
  const perSession = known ? {
    contextRamBytes: contextPair.ramBytes,
    contextVramBytes: contextPair.vramBytes,
    peakRamBytes: peakPair.ramBytes,
    peakVramBytes: peakPair.vramBytes,
  } : null;
  return {
    role: roleKey,
    enabled: true,
    runtime,
    modelId,
    placement: placement?.mode ?? "unknown",
    evidence: known && [placement.weightEvidence, model.contextEvidence, model.peakEvidence].includes("estimated") ? "estimated" : known ? "measured" : "unknown",
    sessions,
    identity,
    weightsAlreadyResident,
    weightPair,
    weightEvidence: placement?.weightEvidence ?? "unknown",
    perSession,
    state: unsupported ? "unsupported" : known ? "estimated" : "unknown",
    reasons,
  };
}

/**
 * A pure, non-reserving advisory. Memory allocations must be supplied by trusted
 * runtime/model metadata; package size and unsupported placement are never guessed.
 */
export function planModelFit({ roles = {}, hardware = null, engineCapabilities = {}, currentJobs = [], evaluatedAtUtc = null, maxSnapshotAgeMs = 15_000 } = {}) {
  const snapshot = hardware;
  const capturedAt = Date.parse(snapshot?.capturedAtUtc ?? "");
  const evaluatedAt = Date.parse(evaluatedAtUtc ?? "");
  const snapshotAgeMs = Number.isFinite(capturedAt) && Number.isFinite(evaluatedAt) ? evaluatedAt - capturedAt : null;
  const snapshotFresh = Number.isFinite(maxSnapshotAgeMs) && maxSnapshotAgeMs >= 0 && snapshotAgeMs !== null && snapshotAgeMs >= 0 && snapshotAgeMs <= maxSnapshotAgeMs;
  const loadedModelsKnown = snapshot?.runtime?.loadedModelsKnown === true && Array.isArray(snapshot.runtime.loadedModels);
  const loadedKeys = new Set(loadedModelsKnown && snapshotFresh
    ? (snapshot.runtime.loadedModels ?? []).map((item) => `${String(item.runtime ?? "").toLowerCase()}|${String(item.model ?? "").toLowerCase()}`)
    : []);
  const roleEstimates = ROLE_KEYS.map((key) => roleEstimate(key, roles[key], engineCapabilities, loadedKeys));
  const enabled = roleEstimates.filter((item) => item.enabled);
  const reasons = enabled.flatMap((item) => item.reasons);

  const modelGroups = new Map();
  for (const role of enabled) {
    if (!role.identity || !role.weightPair) continue;
    const previous = modelGroups.get(role.identity);
    const placementKey = `${role.placement}|${role.weightPair.ramBytes}|${role.weightPair.vramBytes}`;
    if (previous && previous.placementKey !== placementKey) {
      previous.conflict = true;
      reasons.push(`Roles assign ${role.runtime}/${role.modelId} conflicting placement or weight estimates; its sharing is unknown.`);
    } else if (previous && role.weightEvidence === "estimated") {
      previous.weightEvidence = "estimated";
    } else if (!previous) {
      modelGroups.set(role.identity, {
        identity: role.identity,
        runtime: role.runtime,
        modelId: role.modelId,
        placementKey,
        placement: role.placement,
        weightPair: role.weightPair,
        weightEvidence: role.weightEvidence,
        alreadyResident: role.weightsAlreadyResident,
        conflict: false,
      });
    }
  }

  const uniqueModels = [...modelGroups.values()];
  const extraWeights = uniqueModels.reduce((total, item) => item.alreadyResident || item.conflict ? total : {
    ramBytes: total.ramBytes === null ? null : addBytes(total.ramBytes, item.weightPair.ramBytes),
    vramBytes: total.vramBytes === null ? null : addBytes(total.vramBytes, item.weightPair.vramBytes),
  }, { ramBytes: 0, vramBytes: 0 });
  const sessionCosts = enabled.reduce((total, item) => {
    if (!item.perSession || !item.sessions) return total;
    const contextRam = (item.perSession.contextRamBytes + item.perSession.peakRamBytes) * item.sessions;
    const contextVram = (item.perSession.contextVramBytes + item.perSession.peakVramBytes) * item.sessions;
    if (!Number.isSafeInteger(contextRam) || !Number.isSafeInteger(contextVram)) return { ramBytes: null, vramBytes: null };
    return {
      ramBytes: total.ramBytes === null ? null : addBytes(total.ramBytes, contextRam),
      vramBytes: total.vramBytes === null ? null : addBytes(total.vramBytes, contextVram),
    };
  }, { ramBytes: 0, vramBytes: 0 });
  // The accumulators are only partial sums when a role lacks evidence.
  // Zero from a skipped role is not an estimate of zero incremental demand.
  const estimatesKnown = enabled.length > 0 && enabled.every((item) => item.state === "estimated") && !reasons.length;
  const demandKnown = estimatesKnown && loadedModelsKnown && snapshotFresh;
  const unknownPair = { ramBytes: null, vramBytes: null };
  const required = demandKnown ? {
    ramBytes: extraWeights.ramBytes === null || sessionCosts.ramBytes === null ? null : addBytes(extraWeights.ramBytes, sessionCosts.ramBytes),
    vramBytes: extraWeights.vramBytes === null || sessionCosts.vramBytes === null ? null : addBytes(extraWeights.vramBytes, sessionCosts.vramBytes),
  } : unknownPair;
  const capacity = { ram: snapshotResource(snapshot, "ram", snapshotFresh), vram: snapshotResource(snapshot, "vram", snapshotFresh) };
  const resourceStatus = (resource, requiredBytes) => {
    if (requiredBytes === 0) return { status: "not-required", requiredBytes, availableBytes: capacity[resource].bytes, basis: capacity[resource].basis };
    if (!isBytes(requiredBytes) || capacity[resource].bytes === null) return { status: "unknown", requiredBytes: isBytes(requiredBytes) ? requiredBytes : null, availableBytes: capacity[resource].bytes, basis: capacity[resource].basis };
    const fits = requiredBytes <= capacity[resource].bytes;
    const confidence = enabled.every((item) => item.evidence === "measured") ? "measured" : "estimated";
    return { status: fits ? confidence === "measured" ? "fits-measured" : "fits-estimate" : "pressure", confidence, requiredBytes, availableBytes: capacity[resource].bytes, basis: capacity[resource].basis };
  };

  const ram = resourceStatus("ram", required.ramBytes);
  const vram = resourceStatus("vram", required.vramBytes);
  let state = enabled.length > 0 ? "fits" : "unknown";
  let suggestion = enabled.length > 0 ? "start" : "hold-for-measurement";
  if (!enabled.length) reasons.push("Select at least one enabled role to evaluate a configuration.");
  if (enabled.some((item) => item.state === "unsupported")) {
    state = "unsupported";
    suggestion = "queue";
    reasons.push("At least one selected placement is not declared as supported by its engine; no fallback is assumed.");
  } else if (!estimatesKnown || (ram.status === "unknown" || vram.status === "unknown")) {
    state = "unknown";
    suggestion = "hold-for-measurement";
    reasons.push("One or more estimates or capacity readings are unknown; the plan is not marked as fitting.");
  } else if (ram.status === "pressure" || vram.status === "pressure") {
    state = "pressure";
    suggestion = "queue";
    reasons.push("Estimated incremental working set exceeds current measured headroom; queue or review a smaller explicit configuration.");
  }

  if (!loadedModelsKnown && enabled.length > 0) {
    state = "unknown";
    suggestion = "hold-for-measurement";
    reasons.push("Loaded-model telemetry is unknown, so existing residency and shared model weights cannot be confirmed.");
  }
  const confidence = state === "unknown" || state === "unsupported" ? "unknown" : enabled.every((item) => item.evidence === "measured") ? "measured" : "estimated";
  const currentOccupancy = summarizeCurrentOccupancy(snapshot, currentJobs);
  return {
    state,
    confidence,
    suggestion,
    advisoryOnly: true,
    reservesMemory: false,
    changesRuntime: false,
    preventsEviction: false,
    hardwareCapturedAtUtc: snapshot?.capturedAtUtc ?? null,
    evaluatedAtUtc,
    snapshotFresh,
    snapshotAgeMs,
    currentOccupancy,
    models: uniqueModels.map(({ identity, runtime, modelId, placement, weightPair, weightEvidence, alreadyResident, conflict }) => ({ identity, runtime, modelId, placement, weightsCountedOnce: !conflict, alreadyResident, weightEvidence, incrementalWeights: conflict ? null : alreadyResident ? { ramBytes: 0, vramBytes: 0 } : weightPair, state: conflict ? "unknown" : weightEvidence })),
    roles: roleEstimates.map((item) => ({ role: item.role, enabled: item.enabled, runtime: item.runtime ?? null, modelId: item.modelId ?? null, placement: item.placement, evidence: item.evidence ?? "unknown", sessionsToAdmit: item.sessions, weightsAlreadyResident: item.weightsAlreadyResident, perSession: item.perSession, state: item.state, reasons: item.reasons })),
    incremental: {
      sharedWeights: demandKnown ? extraWeights : unknownPair,
      contextsAndPeakBuffers: demandKnown ? sessionCosts : unknownPair,
      total: required,
      basis: "Estimates for new weights, configured per-session KV/context, and per-session peak buffers. Existing jobs and resident weights are informational and assumed reflected in current free-memory readings; no allocation or reservation is made.",
    },
    resources: { ram, vram },
    reasons: [...new Set(reasons)],
    choices: state === "pressure" ? ["Queue the work until measured headroom increases.", "Review a smaller explicitly selected model or context."]
      : state === "unknown" ? ["Measure the missing capacity or runtime memory estimates before starting."]
        : state === "unsupported" ? ["Choose an engine-supported placement explicitly; Skai will not switch engines automatically."] : [],
  };
}

export const MODEL_FIT_ROLES = ROLE_KEYS;
