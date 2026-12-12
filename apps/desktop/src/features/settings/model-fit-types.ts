export type ModelFitEvidence = "measured" | "estimated" | "unknown";
export type ModelFitRoleKey = "chat" | "coding" | "subagents" | "image" | "companionLlm" | "companionStt" | "companionTts";

export type ModelFitMemoryInput = {
  ramBytes: number | null;
  ramEvidence: ModelFitEvidence;
  vramBytes: number | null;
  vramEvidence: ModelFitEvidence;
};

export type ModelFitRoleFootprint = {
  role: ModelFitRoleKey;
  runtime: string;
  modelId: string;
  placement: "cpu" | "gpu" | "hybrid" | "unknown";
  sessionsToAdmit: number;
  weights: ModelFitMemoryInput;
  contextPerSession: ModelFitMemoryInput;
  peakBuffersPerSession: ModelFitMemoryInput;
};

export type ModelFitCapacitySnapshot = {
  capturedAtUtc: string;
  ramTotalBytes: number | null;
  ramAvailableBytes: number | null;
  cpuUtilizationPercent: number | null;
  gpu: {
    name: string;
    totalBytes: number | null;
    availableBytes: number | null;
    utilizationPercent: number | null;
    measurementSource: string | null;
    availabilityScope: string | null;
  } | null;
  measurementNote: string | null;
  evidence: { ramTotal: ModelFitEvidence; ramAvailable: ModelFitEvidence; cpuUtilization: ModelFitEvidence; gpuTotal: ModelFitEvidence; gpuAvailable: ModelFitEvidence; gpuUtilization: ModelFitEvidence; loadedModelIdentity: ModelFitEvidence; loadedModelVramUsage: ModelFitEvidence; modelPlacement: ModelFitEvidence };
  scheduler: {
    activeTaskCount: number | null;
    queuedTaskCount: number | null;
    executionSlotLimit: number | null;
    effectiveAvailableRamBytes: number | null;
    effectiveAvailableGpuBytes: number | null;
    estimateBasis: string;
  };
  runtime: {
    loadedModelsKnown: boolean;
    loadedModels: Array<{ runtime?: string; model?: string; ramBytes?: number | null; ramEvidence?: ModelFitEvidence; gpuBytes?: number | null; gpuEvidence?: ModelFitEvidence; placement?: string; identityEvidence?: ModelFitEvidence }>;
    loadedRamBytes: number | null;
    loadedGpuBytes: number | null;
    loadedModelNote: string | null;
  };
};

export type ModelFitResourceAssessment = {
  status: "fits-measured" | "fits-estimate" | "pressure" | "unknown" | "not-required";
  requiredBytes: number | null;
  availableBytes: number | null;
  basis: string;
};

export type ModelFitBytePair = { ramBytes: number | null; vramBytes: number | null };
export type ModelFitPlan = {
  state: "fits" | "pressure" | "unknown" | "unsupported";
  confidence: ModelFitEvidence;
  suggestion: "start" | "queue" | "hold-for-measurement";
  advisoryOnly: true;
  reservesMemory: false;
  changesRuntime: false;
  hardwareCapturedAtUtc: string | null;
  evaluatedAtUtc: string | null;
  snapshotFresh: boolean;
  reasons: string[];
  choices: string[];
  roles: Array<{
    role: ModelFitRoleKey;
    enabled: boolean;
    runtime?: string | null;
    modelId?: string | null;
    placement?: string;
    evidence: ModelFitEvidence;
    state: string;
    sessionsToAdmit?: number | null;
    reasons: string[];
  }>;
  resources: { ram: ModelFitResourceAssessment; vram: ModelFitResourceAssessment };
  incremental: {
    sharedWeights: ModelFitBytePair;
    contextsAndPeakBuffers: ModelFitBytePair;
    total: ModelFitBytePair;
    basis: string;
  };
};

export type ModelFitPlanSummary = Pick<ModelFitPlan, "state" | "confidence" | "suggestion" | "advisoryOnly" | "reservesMemory" | "changesRuntime" | "resources" | "incremental" | "reasons">;

export type ModelFitWorkType = "chat" | "coding" | "subagents" | "image" | "companionTts";
export type ModelFitQueueItem = {
  id: string;
  workType: ModelFitWorkType;
  title: string;
  payload: string;
  route: "chat" | "coding" | "images" | "settings";
  endpoint: string | null;
  state: "waiting";
  fitState: ModelFitPlan["state"];
  confidence: ModelFitEvidence;
  suggestion: ModelFitPlan["suggestion"];
  reason: string;
  roles: ModelFitRoleFootprint[];
  plan: ModelFitPlanSummary;
  createdAtUtc: string;
};

export type ModelFitQueueRequest = {
  workType: ModelFitWorkType;
  title: string;
  payload: string;
  route: ModelFitQueueItem["route"];
  endpoint: string | null;
  roles: ModelFitRoleFootprint[];
  plan: ModelFitPlanSummary;
};
