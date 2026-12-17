export type MarketplaceModel = {
  id: string;
  repository: string;
  name?: string;
  source: string;
  kind: string;
  downloads: number;
  likes: number;
  uncensored: boolean;
  tags: string[];
  sizeBytes?: number | null;
  contextLength?: number | null;
  license?: string | null;
  reviewedPackage?: {
    publisher: string;
    capabilities: string;
    runtimeRequirement: string;
    reviewedArtifact: string;
    reviewedSha256: string;
  };
  installRoute: string;
  installable: boolean;
  requiresAirLlm?: boolean;
  files?: Array<{ path: string; sizeBytes: number; sha256?: string | null }>;
};

export type MarketplaceModelFilters = {
  provider: string;
  size: string;
  task: string;
  library: string;
  app: string;
  context: string;
  uncensored: boolean;
  availableRamBytes?: number | null;
  availableGpuBytes?: number | null;
};

const normalizeTag = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function canonicalMarketplaceProvider(value: string) {
  const normalized = normalizeTag(value);
  if (normalized === "all providers" || normalized === "airllm") return "All providers";
  if (normalized === "hugging face") return "Hugging Face";
  if (normalized === "modelscope") return "ModelScope";
  if (normalized === "ollama") return "Ollama";
  return value.trim();
}

export function marketplaceModelFilterOptions() {
  return {
    tasks: ["All tasks", "Chat", "Code", "Embeddings", "Image", "Audio", "Video", "Vision", "Speech"],
    libraries: ["All libraries", "GGUF", "Transformers", "MLX", "PyTorch", "TensorFlow", "Safetensors"],
    apps: ["All install paths", "Ollama", "LM Studio"],
  };
}

export function filterMarketplaceModels(models: MarketplaceModel[], filters: MarketplaceModelFilters) {
  const sizeMatches = (model: MarketplaceModel) => {
    if (filters.size === "Any size") return true;
    if (model.sizeBytes == null) return false;
    const size = model.sizeBytes / 1024 ** 3;
    if (filters.size === "Fits my PC") {
      const estimatedBytes = Math.ceil(model.sizeBytes * 1.2);
      return Boolean((filters.availableRamBytes && estimatedBytes <= filters.availableRamBytes)
        || (filters.availableGpuBytes && estimatedBytes <= filters.availableGpuBytes));
    }
    if (filters.size === "Tiny") return size <= 4;
    if (filters.size === "Small") return size > 4 && size <= 10;
    if (filters.size === "Medium") return size > 10 && size <= 20;
    if (filters.size === "Big") return size > 20;
    const legacyLimit = Number(filters.size);
    return Number.isFinite(legacyLimit) && model.sizeBytes <= legacyLimit * 1024 ** 3;
  };
  const normalizedTask = filters.task === "All tasks" ? "" : normalizeTag(filters.task);
  const normalizedLibrary = filters.library === "All libraries" ? "" : normalizeTag(filters.library);
  const normalizedApp = filters.app === "All install paths" || filters.app === "All apps" ? "" : normalizeTag(filters.app);
  const normalizedProvider = normalizeTag(canonicalMarketplaceProvider(filters.provider));

  return models.filter((model) => {
    if (isRetiredMarketplaceModel(model)) return false;
    const matchesProvider = normalizedProvider === "all providers"
      || normalizeTag(model.source) === normalizedProvider;
    const matchesSize = sizeMatches(model);
    const tags = model.tags.map(normalizeTag);
    const taskAliases: Record<string, string[]> = {
      chat: ["chat", "conversational", "instruct", "text generation"],
      code: ["code", "coder", "programming"],
      embeddings: ["embedding", "embeddings"],
      image: ["image", "images", "text to image"],
      audio: ["audio", "speech"],
      video: ["video"],
      vision: ["vision", "visual question answering"],
      speech: ["speech", "audio", "text to speech"],
    };
    const matchesTask = !normalizedTask || (taskAliases[normalizedTask] ?? [normalizedTask]).some((alias) => tags.some((tag) => tag.includes(normalizeTag(alias))));
    const matchesLibrary = !normalizedLibrary || tags.some((tag) => tag.includes(normalizedLibrary));
    const route = model.installRoute.startsWith("ollama-") ? "ollama" : model.installRoute === "lm-studio" ? "lm studio" : "";
    const matchesApp = !normalizedApp || normalizeTag(route) === normalizedApp;
    const matchesContext = filters.context === "Any context"
      || (filters.context === "1M-class window" && (model.contextLength ?? 0) >= 900_000);
    return matchesProvider && matchesSize && matchesTask && matchesLibrary && matchesApp && matchesContext;
  });
}

export function countActiveMarketplaceModelFilters(filters: MarketplaceModelFilters) {
  return [
    canonicalMarketplaceProvider(filters.provider) !== "All providers",
    filters.task !== "All tasks",
    filters.library !== "All libraries",
    filters.app !== "All install paths" && filters.app !== "All apps",
    filters.size !== "Any size",
    filters.context !== "Any context",
    filters.uncensored,
  ].filter(Boolean).length;
}

export function isRetiredMarketplaceModel(model: MarketplaceModel) {
  return model.requiresAirLlm === true || normalizeTag(model.source) === "airllm" || normalizeTag(model.installRoute).includes("airllm");
}

export function isMarketplaceModelInstallRouteAvailable(model: MarketplaceModel, activeRuntime: string) {
  if (isRetiredMarketplaceModel(model)) return false;
  if (model.installRoute === "ollama-pull" || model.installRoute === "ollama-gguf") {
    return activeRuntime.toLowerCase().includes("ollama");
  }
  return model.installRoute === "lm-studio"
    && activeRuntime.toLowerCase().replaceAll("-", " ").includes("lm studio");
}
