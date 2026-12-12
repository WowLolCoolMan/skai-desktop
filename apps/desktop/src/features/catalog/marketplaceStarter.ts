export type StarterTask = "chat" | "image" | "video" | "audio";
export type FitState = "fits" | "too-large" | "unknown";

export type StarterHardware = {
  ramBytes: number | null;
  vramBytes: number | null;
  diskFreeBytes: number | null;
};

export type StarterModel = {
  id: string;
  name: string;
  kind: StarterTask;
  provider: "local" | "cloud";
  sizeBytes: number | null;
  vramBytes: number | null;
  contextTokens: number | null;
  license: string | null;
  source: string | null;
  description: string;
  recommendedTasks: StarterTask[];
};

export type BenchmarkRow = {
  modelId: string;
  quantization: string | null;
  contextTokens: number | null;
  runtime: string | null;
  tokensPerSecond: number | null;
  firstTokenMilliseconds: number | null;
  peakVramBytes: number | null;
  peakRamBytes: number | null;
  basis: "measured" | "estimated";
};

export type StarterRecommendation = StarterModel & {
  fit: FitState;
  reason: string;
};

export function estimateFit(model: StarterModel, hardware: StarterHardware): FitState {
  if (model.provider === "cloud") return "fits";
  if (model.sizeBytes == null || hardware.diskFreeBytes == null || hardware.ramBytes == null) return "unknown";
  if (model.sizeBytes > hardware.diskFreeBytes) return "too-large";
  if (model.vramBytes != null && hardware.vramBytes != null && model.vramBytes > hardware.vramBytes) return "too-large";
  if (model.vramBytes == null && model.sizeBytes > hardware.ramBytes) return "unknown";
  return "fits";
}

export function recommendStarterModels(task: StarterTask, models: StarterModel[], hardware: StarterHardware): StarterRecommendation[] {
  return models.filter((model) => model.recommendedTasks.includes(task) || model.kind === task)
    .map((model) => {
      const fit = estimateFit(model, hardware);
      const reason = model.provider === "cloud"
        ? "Cloud option; local hardware fit is not required."
        : fit === "fits"
          ? "Fits the reported local hardware and is available for this task."
          : fit === "too-large"
            ? "This model exceeds the reported local disk or VRAM budget."
            : "Hardware or model metadata is incomplete, so fit is unknown.";
      return { ...model, fit, reason };
    })
    .sort((left, right) => (left.fit === "fits" ? 0 : 1) - (right.fit === "fits" ? 0 : 1) || (left.provider === "local" ? 0 : 1) - (right.provider === "local" ? 0 : 1));
}

export function benchmarkLabel(row: BenchmarkRow) {
  if (row.basis === "measured") return "Measured on this PC";
  return "Estimate — not measured on this PC";
}
