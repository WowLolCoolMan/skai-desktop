import type { LocalCapacitySnapshot } from "../../../shared/contracts";
import type { Model } from "../../app/types";
import { StatusBadge } from "../../components/ui/Primitives";
import { estimateModelCapacity } from "./capacityEstimate";

type ChatCapacityPopoverProps = {
  capacity: LocalCapacitySnapshot | null;
  model: Model | undefined;
  modelName: string;
};

function formatCapacityBytes(value: number | null | undefined) {
  if (value == null) return "Unknown";
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
  return `${(value / 1024 ** 2).toFixed(0)} MB`;
}

export function ChatCapacityPopover({ capacity, model, modelName }: ChatCapacityPopoverProps) {
  const estimate = estimateModelCapacity(model, capacity);
  const tone = estimate.state === "room" ? "success" : estimate.state === "tight" ? "warning" : "neutral";
  const label = estimate.state === "room" ? "weights likely fit" : estimate.state === "tight" ? "memory tight" : "unknown";

  return <details className="capacity-popover">
    <summary><StatusBadge tone={tone}>Device capacity · {label}</StatusBadge></summary>
    <div className="capacity-popover-content">
      <strong>Local device · measurements stay here</strong>
      <span>Selected model: {modelName || "None selected"}</span>
      <span>Model size: {formatCapacityBytes(estimate.modelBytes)}</span>
      <span>Estimated model weights + 20% overhead: {formatCapacityBytes(estimate.startupRamBytes)}</span>
      <span>Available RAM (OS measured): {formatCapacityBytes(estimate.availableRamBytes)}</span>
      <span>Advertised maximum context: {estimate.contextLength ? `${estimate.contextLength.toLocaleString()} tokens` : "Unknown"}</span>
      <span>CPU load: {capacity?.cpuUtilizationPercent == null ? "Unknown" : `${capacity.cpuUtilizationPercent.toFixed(0)}%`}</span>
      <span>GPU: {capacity?.gpu?.name ?? "Not detected"}</span>
      <span>Capacity source: RAM and CPU are sampled locally from the operating system; GPU source: {capacity?.gpu?.measurementSource ?? "not detected"}.</span>
      <span>{estimate.gpuAvailabilityScope === "application-budget" ? `GPU app budget headroom: ${formatCapacityBytes(estimate.gpuAvailableBytes)} of ${formatCapacityBytes(estimate.gpuBudgetBytes)} · Agent host process use ${formatCapacityBytes(estimate.gpuProcessUsageBytes)}` : `GPU system free: ${formatCapacityBytes(estimate.gpuAvailableBytes)}`}</span>
      {capacity?.runtime && <span>Loaded models: {capacity.runtime.loadedModelsKnown ? `${capacity.runtime.loadedModels.length} reported · ${formatCapacityBytes(capacity.runtime.loadedRamBytes)} RAM` : "Not reported by this runtime"}</span>}
      {capacity?.runtime?.airLlmReady === true && <span>AirLLM readiness: Ready</span>}
      {capacity?.scheduler && <span>Local runs: {capacity.scheduler.activeTaskCount} active · {capacity.scheduler.queuedTaskCount} queued · {capacity.scheduler.executionSlotLimit} estimated slots{capacity.scheduler.observedPeakConcurrency ? ` · observed peak ${capacity.scheduler.observedPeakConcurrency}` : ""}</span>}
      {capacity?.scheduler?.queuedTaskCount ? <small>{capacity.scheduler.executionSlotLimit === 0 ? "Queued coding tasks start automatically when the local machine has enough measured capacity." : `Queued coding tasks follow ${capacity.scheduler.queuePolicy === "oldest-project-first" ? "project-first" : "FIFO"} ordering when a slot becomes available.`}{capacity.scheduler.observedPeakStatus === "historical" ? " The observed peak is historical." : capacity.scheduler.observedPeakStatus === "recent" ? " The observed peak is recent." : ""}</small> : null}
      <small>{estimate.note}</small>
      {capacity?.runtime?.loadedModelNote && <small>{capacity.runtime.loadedModelNote}</small>}
      {capacity?.measurementNote && <small>{capacity.measurementNote}</small>}
    </div>
  </details>;
}
