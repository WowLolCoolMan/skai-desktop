import type { LocalCapacitySnapshot } from "../../../shared/contracts";

export type MarketplaceStarterTask = "Chat" | "Image" | "Video" | "Audio";

export type MarketplaceStarterCard = {
  task: MarketplaceStarterTask;
  title: string;
  description: string;
  fit: "fits" | "unknown";
  confidence: "measured" | "unknown";
  fitLabel: string;
  nextAction: "Find a model" | "Review local setup";
};

function hasMeasuredMemory(capacity: LocalCapacitySnapshot | null) {
  return Number.isFinite(capacity?.ramAvailableBytes) && (capacity?.ramAvailableBytes ?? 0) > 0;
}

export function buildMarketplaceStarterCards(capacity: LocalCapacitySnapshot | null): MarketplaceStarterCard[] {
  const measured = hasMeasuredMemory(capacity);
  const ram = capacity?.ramAvailableBytes ?? null;
  const gpu = capacity?.gpu?.availableBytes ?? null;
  const gpuMeasured = Number.isFinite(gpu) && (gpu ?? 0) > 0;
  const fit = (needsGpu: boolean): "fits" | "unknown" => {
    if (!measured || (needsGpu && !gpuMeasured)) return "unknown";
    return "fits";
  };
  const fitLabel = (value: "fits" | "unknown") => value === "fits" ? "Likely fits measured headroom" : "Not enough local measurements";
  const cards: Array<Omit<MarketplaceStarterCard, "fitLabel">> = [
    { task: "Chat", title: "A local chat model", description: "Start with a text model sized for your available memory.", fit: fit(false), confidence: measured ? "measured" : "unknown", nextAction: measured ? "Find a model" : "Review local setup" },
    { task: "Image", title: "An image model", description: "Generate images locally when a compatible GPU path is available.", fit: fit(true), confidence: measured && gpuMeasured ? "measured" : "unknown", nextAction: gpuMeasured ? "Find a model" : "Review local setup" },
    { task: "Video", title: "A video model", description: "Explore heavier visual models only after confirming GPU and memory headroom.", fit: fit(true), confidence: measured && gpuMeasured ? "measured" : "unknown", nextAction: gpuMeasured ? "Find a model" : "Review local setup" },
    { task: "Audio", title: "An audio or voice model", description: "Browse speech and audio tools with their runtime and storage requirements.", fit: fit(false), confidence: measured ? "measured" : "unknown", nextAction: measured ? "Find a model" : "Review local setup" },
  ];
  return cards.map((card) => ({ ...card, fitLabel: fitLabel(card.fit) }));
}
