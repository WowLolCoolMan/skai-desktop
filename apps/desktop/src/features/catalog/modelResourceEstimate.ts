import type { MarketplaceModel } from "./marketplaceModelFilters";

export type ModelResourceEstimate = {
  packageBytes: number | null;
  estimatedWeightsBytes: number | null;
  ram: "fits" | "exceeds" | "unknown";
  gpu: "fits" | "exceeds" | "unknown";
  confidence: "estimated" | "unknown";
  label: string;
};

export function estimateModelResources(model: MarketplaceModel, capacity: { ramAvailableBytes?: number | null; gpu?: { availableBytes?: number | null } | null } | null): ModelResourceEstimate {
  const packageBytes = model.sizeBytes && model.sizeBytes > 0 ? model.sizeBytes : null;
  const estimatedWeightsBytes = packageBytes == null ? null : Math.ceil(packageBytes * 1.2);
  const ramAvailable = capacity?.ramAvailableBytes;
  const gpuAvailable = capacity?.gpu?.availableBytes;
  const ram = estimatedWeightsBytes == null || ramAvailable == null ? "unknown" : estimatedWeightsBytes <= ramAvailable ? "fits" : "exceeds";
  const gpu = estimatedWeightsBytes == null || gpuAvailable == null ? "unknown" : estimatedWeightsBytes <= gpuAvailable ? "fits" : "exceeds";
  const confidence = estimatedWeightsBytes == null ? "unknown" : "estimated";
  const label = estimatedWeightsBytes == null
    ? "Fit unknown · package size not published"
    : ram === "fits"
      ? "Weights likely fit RAM"
      : gpu === "fits"
        ? "Weights likely fit GPU headroom"
        : ram === "unknown" && gpu === "unknown"
          ? "Fit unknown · capacity not measured"
          : "May exceed available memory";
  return { packageBytes, estimatedWeightsBytes, ram, gpu, confidence, label };
}
