import type { LocalCapacitySnapshot } from "../../../shared/contracts";

export const marketplaceTasks = [
  { task: "Chat", title: "Chat", description: "Text and conversation" },
  { task: "Image", title: "Image", description: "Generate or edit images" },
  { task: "Video", title: "Video", description: "Motion and animation" },
  { task: "Audio", title: "Audio", description: "Speech and sound" },
] as const;

function memory(bytes?: number | null) {
  return typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0 ? bytes : null;
}

export function formatMemory(bytes: number | null) {
  if (bytes === null) return "Not reported";
  if (bytes === 0) return "0 GiB";
  if (bytes < 0.1 * 1024 ** 3) return "<0.1 GiB";
  return (bytes / 1024 ** 3).toFixed(1) + " GiB";
}

// A device snapshot says nothing about the footprint of a particular model.
export function marketplaceMemory(capacity: LocalCapacitySnapshot | null) {
  const ram = memory(capacity?.ramAvailableBytes);
  const scope = capacity?.gpu?.availabilityScope;
  const gpu = scope === "application-budget" || scope === "system-free"
    ? memory(capacity?.gpu?.availableBytes) : null;
  const total = memory(capacity?.gpu?.totalBytes);
  const gpuLabel = gpu !== null ? (scope === "application-budget" ? "GPU app budget free" : "GPU memory free")
    : total !== null ? "GPU total only" : "GPU memory";
  const label = ram !== null && gpu !== null ? "RAM and GPU reported"
    : ram !== null ? "RAM reported" : gpu !== null ? "GPU reported" : "Free memory unknown";
  return { ram, gpu, total, gpuLabel, label };
}
