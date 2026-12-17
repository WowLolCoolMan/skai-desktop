import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { inventoryRouteKey } from "../../services/localRouteEvidence";
import { isLocalEndpoint } from "../../services/localOnly";
import type { AgentResponse } from "../../../shared/contracts";
import type { Model } from "../../app/types";
import { canonicalMarketplaceProvider, countActiveMarketplaceModelFilters, filterMarketplaceModels, isMarketplaceModelInstallRouteAvailable, marketplaceModelFilterOptions, type MarketplaceModel } from "./marketplaceModelFilters";

type LocalCapacity = { ramTotalBytes?: number | null; ramAvailableBytes?: number | null; gpu?: { name?: string; totalBytes?: number | null; availableBytes?: number | null; budgetBytes?: number | null; processUsageBytes?: number | null; measurementSource?: string | null; availabilityScope?: string | null } | null; measurementNote?: string | null };
type MarketplaceSection = "Discover" | "Models" | "Image models" | "Voices" | "Image workflows" | "Skills" | "Tools" | "Installed" | "Updates";
type MarketplaceRequest = (method: string, params?: Record<string, unknown>) => Promise<AgentResponse>;
type MarketplacePreference = <T>(key: string, fallback: T) => T;

type UseMarketplaceModelSearchOptions = {
  section: MarketplaceSection;
  runtimeProvider: string;
  runtimeEndpoint: string;
  installedModels: Array<{ model: string; vision: string; capabilities: string[]; provider?: string; endpoint?: string | null }>;
  query: string;
  setSection: (section: MarketplaceSection) => void;
  setQuery: (query: string) => void;
  onSectionChange?: (section: MarketplaceSection) => void;
  onSelectAirLlmModel?: (model: Model) => void;
  request: MarketplaceRequest;
  formatSize: (bytes?: number | null) => string;
  normalizeSource: (value: string) => string;
  normalizeModelSearchQuery: (value: string) => string;
  marketplacePreference: MarketplacePreference;
};

type InstallReceiptScope = { id?: string; source: string; repository: string };
type InstallReceipt = Required<InstallReceiptScope> & {
  status: "running" | "completed" | "failed" | "cancelled";
  progress?: string[];
  error?: string;
};

function scopedInstallReceipt(value: unknown, scope: InstallReceiptScope): InstallReceipt | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<InstallReceipt>;
  if (typeof row.id !== "string" || !row.id.trim() || row.id.length > 64 ||
      (scope.id && row.id !== scope.id) || row.source !== scope.source || row.repository !== scope.repository ||
      !row.status || !["running", "completed", "failed", "cancelled"].includes(row.status)) return null;
  return {
    id: row.id, source: scope.source, repository: scope.repository, status: row.status,
    progress: Array.isArray(row.progress) ? row.progress.filter((item) => typeof item === "string").slice(-1) : undefined,
    error: typeof row.error === "string" ? row.error : undefined,
  };
}

export function useMarketplaceModelSearch({ section, query, installedModels, runtimeProvider, runtimeEndpoint, setSection, setQuery, onSectionChange, onSelectAirLlmModel, request, formatSize, normalizeSource, normalizeModelSearchQuery, marketplacePreference }: UseMarketplaceModelSearchOptions) {
  const [models, setModels] = useState<MarketplaceModel[]>([]);
  const [modelLoading, setModelLoading] = useState(false);
  const searchRef = useRef<{ provider: string; runtime: string; abort: () => void } | null>(null);
  const lastSearchRef = useRef<{ provider: string; runtime: string } | null>(null);
  const previewEpoch = useRef(0);
  const [curatedPreview, setCuratedPreview] = useState<string[]>([]);
  const capacityLoadStartedRef = useRef(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [uncensored, setUncensored] = useState(false);
  const [provider, setProviderState] = useState(() => canonicalMarketplaceProvider(marketplacePreference("models.provider", "All providers")));
  const setProvider = (value: string) => setProviderState(canonicalMarketplaceProvider(value));
  const [size, setSize] = useState(() => marketplacePreference("models.size", "Any size"));
  const [taskFilter, setTaskFilter] = useState(() => marketplacePreference("models.task", "All tasks"));
  const [libraryFilter, setLibraryFilter] = useState(() => marketplacePreference("models.library", "All libraries"));
  const [appFilter, setAppFilter] = useState(() => {
    const saved = marketplacePreference<string>("models.app", "All install paths");
    return ["All install paths", "Ollama", "LM Studio", "AirLLM"].includes(saved) ? saved : "All install paths";
  });
  const [contextFilter, setContextFilter] = useState(() => marketplacePreference("models.context", "Any context"));
  const [installing, setInstalling] = useState<string | null>(null);
  const [installStatus, setInstallStatus] = useState<string | null>(null);
  const [installNeedsInventoryReview, setInstallNeedsInventoryReview] = useState(false);
  const installInFlight = useRef(false);
  const [installOperationId, setInstallOperationId] = useState<string | null>(null);
  const [reviewModel, setReviewModel] = useState<MarketplaceModel | null>(null);
  const [airLlmReady, setAirLlmReady] = useState<boolean | null>(null);
  const runtimeRouteKey = inventoryRouteKey(runtimeProvider, runtimeEndpoint);
  const [activeRuntime, setActiveRuntime] = useState<{ route: string; available: boolean } | null>(null);
  const activeRuntimeAvailable = activeRuntime?.route === runtimeRouteKey ? activeRuntime.available : null;
  useLayoutEffect(() => {
    setActiveRuntime(null);
    setReviewModel(null);
  }, [runtimeRouteKey]);
  const [localCapacity, setLocalCapacity] = useState<LocalCapacity | null>(null);

  useEffect(() => {
    if (capacityLoadStartedRef.current) return;
    capacityLoadStartedRef.current = true;
    void request("system.capacity").then((response) => {
      if (response.ok) setLocalCapacity(response.result as LocalCapacity);
    }).catch(() => undefined);
  }, [request]);

  useEffect(() => {
    localStorage.setItem("skai.marketplace.models.provider", JSON.stringify(provider));
    localStorage.setItem("skai.marketplace.models.size", JSON.stringify(size));
    localStorage.setItem("skai.marketplace.models.task", JSON.stringify(taskFilter));
    localStorage.setItem("skai.marketplace.models.library", JSON.stringify(libraryFilter));
    localStorage.setItem("skai.marketplace.models.app", JSON.stringify(appFilter));
    localStorage.setItem("skai.marketplace.models.context", JSON.stringify(contextFilter));
  }, [appFilter, contextFilter, libraryFilter, provider, size, taskFilter]);

  useEffect(() => {
    if (section !== "Models") return;
    let active = true;
    const publish = (available: boolean) => { if (active) setActiveRuntime({ route: runtimeRouteKey, available }); };
    if (!isLocalEndpoint(runtimeEndpoint)) { publish(false); return; }
    void request("models.runtime.status", { endpoint: runtimeEndpoint, provider: runtimeProvider }).then((response) => {
      const evidence = response.ok ? response.result as { provider?: string; available?: boolean; status?: string } : null;
      publish(Boolean(evidence?.available && (evidence.status === undefined || evidence.status === "ready") &&
        (evidence.provider === undefined || evidence.provider.toLowerCase() === runtimeProvider.toLowerCase())));
    }).catch(() => publish(false));
    return () => { active = false; };
  }, [request, section, runtimeProvider, runtimeEndpoint, runtimeRouteKey]);

  const previewScope = JSON.stringify([section, runtimeRouteKey, query, provider, size, uncensored, taskFilter, libraryFilter, appFilter, contextFilter]);
  useLayoutEffect(() => {
    // A→B→A is a new preview scope even if the final filters look the same.
    previewEpoch.current += 1;
    setCuratedPreview([]);
  }, [previewScope]);

  useLayoutEffect(() => {
    if (section !== "Models") {
      setModels([]);
      setModelLoading(false);
      setModelError(null);
      return;
    }
    return () => {
      searchRef.current?.abort();
      searchRef.current = null;
      lastSearchRef.current = null;
    };
  }, [section]);

  useLayoutEffect(() => {
    const owner = searchRef.current;
    if (owner && (owner.provider !== provider || owner.runtime !== runtimeRouteKey)) cancelModelSearch();
  }, [provider, runtimeRouteKey]);

  useEffect(() => {
    if (section !== "Models") return;
    const previous = lastSearchRef.current;
    if (!previous || previous.provider !== provider || previous.runtime !== runtimeRouteKey) {
      void searchModels(query, uncensored, provider);
    }
  }, [section, provider, runtimeRouteKey]);

  useEffect(() => {
    if (section !== "Models") return;
    let active = true;
    const refreshAirLlmStatus = () => void request("airllm.status").then((response) => {
      if (!active) return;
      setAirLlmReady(Boolean(response.ok && (response.result as { dependenciesAvailable?: boolean })?.dependenciesAvailable));
    }).catch(() => { if (active) setAirLlmReady(false); });
    refreshAirLlmStatus();
    window.addEventListener("skai:airllm-status-updated", refreshAirLlmStatus);
    return () => { active = false; window.removeEventListener("skai:airllm-status-updated", refreshAirLlmStatus); };
  }, [request, section]);

  const useAirLlmModel = (model: MarketplaceModel) => {
    if (!model.requiresAirLlm || !onSelectAirLlmModel) return;
    onSelectAirLlmModel({ model: model.repository, displayName: model.repository, vision: "unsupported", capabilities: ["Text generation"], provider: "AirLLM", endpoint: null, sizeBytes: model.sizeBytes });
  };

  const { tasks: taskOptions, libraries: libraryOptions } = useMemo(() => marketplaceModelFilterOptions(false), []);
  const appOptions = useMemo(() => marketplaceModelFilterOptions(airLlmReady === true).apps, [airLlmReady]);
  // AirLLM is an optional Marketplace runtime, not a built-in model route.
  // Keep the renderer fail-closed as well as the host: a stale or future
  // catalog payload must not make optional models look available before the
  // runtime readiness probe completes.
  const visibleModels = useMemo(() => airLlmReady === true ? models : models.filter((model) => !model.requiresAirLlm), [airLlmReady, models]);
  const filteredModels = useMemo(() => filterMarketplaceModels(visibleModels, {
    provider, size, task: taskFilter, library: libraryFilter, app: appFilter, context: contextFilter, uncensored,
    availableRamBytes: localCapacity?.ramAvailableBytes,
    availableGpuBytes: localCapacity?.gpu?.availableBytes,
  }), [appFilter, contextFilter, libraryFilter, localCapacity?.gpu?.availableBytes, localCapacity?.ramAvailableBytes, provider, size, taskFilter, uncensored, visibleModels]);
  const activeModelFilterCount = countActiveMarketplaceModelFilters({ provider, size, task: taskFilter, library: libraryFilter, app: appFilter, context: contextFilter, uncensored });
  const activeLocalRuntime = runtimeProvider;
  const providerOptions = useMemo(() => ["All providers", "Hugging Face", "ModelScope", ...(activeRuntimeAvailable && activeLocalRuntime === "Ollama" ? ["Ollama"] : []), ...(airLlmReady ? ["AirLLM"] : [])], [activeLocalRuntime, activeRuntimeAvailable, airLlmReady]);
  useEffect(() => {
    if (activeRuntimeAvailable === null || airLlmReady === null) return;
    if (provider !== "All providers" && !providerOptions.includes(provider)) setProvider("All providers");
    if (airLlmReady !== true && appFilter === "AirLLM") setAppFilter("All install paths");
  }, [activeRuntimeAvailable, airLlmReady, appFilter, provider, providerOptions]);

  const installRouteAvailable = (model: MarketplaceModel) => model.requiresAirLlm
    ? airLlmReady === true
    : activeRuntimeAvailable === true && isMarketplaceModelInstallRouteAvailable(model, activeLocalRuntime);
  const modelFitSummary = (model: MarketplaceModel) => {
    if (!model.sizeBytes) return "No package size is published, so device fit cannot be estimated.";
    const freeRam = localCapacity?.ramAvailableBytes;
    const estimatedWeights = Math.ceil(model.sizeBytes * 1.2);
    const ram = freeRam == null
      ? " Available RAM was not measured."
      : estimatedWeights <= freeRam
        ? `Estimated weights plus 20% overhead (${formatSize(estimatedWeights)}) fit current free RAM (${formatSize(freeRam)}), before context cache and runtime overhead.`
        : `Estimated weights plus 20% overhead (${formatSize(estimatedWeights)}) exceed current free RAM (${formatSize(freeRam)}).`;
    const gpu = localCapacity?.gpu?.availableBytes != null
      ? ` ${localCapacity.gpu.availabilityScope === "application-budget" ? "Agent host GPU budget headroom" : "GPU system free"}: ${formatSize(localCapacity.gpu.availableBytes)}${localCapacity.gpu.name ? ` on ${localCapacity.gpu.name}` : ""}; CPU fallback depends on the selected runtime.`
      : " GPU available memory is not reported by a supported local telemetry provider.";
    return `${formatSize(model.sizeBytes)} download. ${ram}${gpu}`;
  };

  async function searchModels(nextQuery = query, nextUncensored = uncensored, nextProvider = provider) {
    if (section !== "Models") return;
    searchRef.current?.abort();
    let abort: () => void = () => undefined;
    const abandoned = new Promise<null>((resolve) => { abort = () => resolve(null); });
    const scope = { provider: nextProvider, runtime: runtimeRouteKey };
    const ticket = { ...scope, abort };
    searchRef.current = ticket;
    lastSearchRef.current = scope;
    const ownsSearch = () => searchRef.current === ticket;
    const normalizedQuery = normalizeModelSearchQuery(nextQuery);
    const previewOwner = previewEpoch.current;
    setReviewModel(null);
    setModels([]);
    setCuratedPreview([]);
    setModelLoading(true);
    setModelError(null);

    // The Host's curated-only path returns compiled starter entries, not a
    // second public search. These names never become actionable result rows.
    if (!normalizedQuery && !nextUncensored && nextProvider === "All providers" && activeModelFilterCount === 0) {
      void request("marketplace.models.search", { query: "", uncensored: false, provider: "All providers", curatedOnly: true }).then((response) => {
        if (!ownsSearch() || previewEpoch.current !== previewOwner || !response.ok) return;
        const rows = (response.result as { models?: MarketplaceModel[] } | null)?.models;
        if (!Array.isArray(rows)) return;
        const names = rows.flatMap((row) => row?.source === "Ollama" && typeof row.repository === "string" &&
          row.repository.trim() && row.repository.length <= 160 ? [row.repository] : []);
        setCuratedPreview([...new Set(names)].slice(0, 6));
      }).catch(() => undefined);
    }

    let timeoutId = 0;
    try {
      const response = await Promise.race([
        request("marketplace.models.search", { query: normalizedQuery, uncensored: nextUncensored, provider: nextProvider, curatedOnly: false }),
        abandoned,
        new Promise<never>((_, reject) => { timeoutId = window.setTimeout(() => reject(new Error("MODEL_SEARCH_TIMEOUT")), 30_000); }),
      ]);
      if (!response || !ownsSearch()) return;
      if (!response.ok) {
        setModelError(response.error?.message ?? "Model search failed.");
        return;
      }
      const result = response.result as { models?: MarketplaceModel[]; providers?: Record<string, string> };
      setModels(result.models ?? []);
      if (Object.values(result.providers ?? {}).some((status) => status !== "ready")) {
        setModelError("Some model sources did not respond in time. Showing results from the sources that are available.");
      }
    } catch (error) {
      if (ownsSearch()) setModelError(error instanceof Error && error.message === "MODEL_SEARCH_TIMEOUT" ? "Model search took too long. Check your connection and try again." : "Model search failed.");
    } finally {
      window.clearTimeout(timeoutId);
      if (ownsSearch()) {
        searchRef.current = null;
        setCuratedPreview([]);
        setModelLoading(false);
      }
    }
  }

  function cancelModelSearch() {
    const ticket = searchRef.current;
    searchRef.current = null;
    ticket?.abort();
    setCuratedPreview([]);
    setModelLoading(false);
    setModelError(null);
  }
  async function installModel(model: MarketplaceModel) {
    if (installInFlight.current || !model.installable || !installRouteAvailable(model) || !isLocalEndpoint(runtimeEndpoint)) return;
    const endpoint = runtimeEndpoint;
    const source = normalizeSource(model.source);
    const scope = { source, repository: model.repository };
    installInFlight.current = true;
    setInstalling(model.id);
    setInstallNeedsInventoryReview(false);
    setInstallStatus("Starting local model download.");
    try {
      const started = await request("marketplace.models.install.start", { ...scope, name: model.name, endpoint, downloads: model.downloads, uncensored: model.uncensored, files: model.files });
      if (!started.ok) {
        setInstallStatus(started.error?.message ?? "The download could not start.");
        return;
      }
      const operation = scopedInstallReceipt(started.result, scope);
      if (!operation) {
        setInstallStatus("The runtime download response did not match the requested model. Installation is not verified.");
        return;
      }
      setInstallOperationId(operation.id);
      for (let attempt = 0; attempt < 600; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 750));
        const response = await request("marketplace.models.install.status", { id: operation.id });
        if (!response.ok) {
          setInstallStatus(response.error?.message ?? "Download status was unavailable.");
          return;
        }
        const receipt = scopedInstallReceipt(response.result, { ...scope, id: operation.id });
        if (!receipt) {
          setInstallStatus("Download status did not match this operation. Installation is not verified.");
          return;
        }
        if (receipt.status === "completed") {
          // The current Host reports a terminal download, not a receipt
          // for an installed digest/variant at the original endpoint.
          setInstallStatus("The runtime reported the download complete. The exact installed model is not verified.");
          setInstallNeedsInventoryReview(true);
          return;
        }
        if (receipt.status === "failed" || receipt.status === "cancelled") {
          setInstallStatus(receipt.error ?? (receipt.status === "failed" ? "The runtime reported a failed download." : "Download cancelled."));
          return;
        }
        setInstallStatus(receipt.progress?.at(-1) ?? "Downloading model.");
      }
      setInstallStatus("Skai stopped checking the download. It may still be running.");
    } catch {
      setInstallStatus("Skai could not check the download. Installation is not verified.");
    } finally {
      installInFlight.current = false;
      setInstalling(null);
      setInstallOperationId(null);
    }
  }

  function reviewInstalledModels() {
    if (!installNeedsInventoryReview) return;
    setSection("Installed");
    setQuery("");
    onSectionChange?.("Installed");
  }

  async function cancelModelInstall() {
    if (!installOperationId) return;
    setInstallStatus("Stopping model download…");
    const response = await request("marketplace.models.install.cancel", { id: installOperationId });
    if (!response.ok) setInstallStatus(response.error?.message ?? "The download could not be stopped.");
  }

  return { models, curatedPreview, modelLoading, modelError, setModelError, uncensored, setUncensored, provider, setProvider, size, setSize, taskFilter, setTaskFilter, libraryFilter, setLibraryFilter, appFilter, setAppFilter, contextFilter, setContextFilter, installing, installStatus, setInstallStatus, installOperationId, installNeedsInventoryReview, reviewInstalledModels, reviewModel, setReviewModel, installedModels, airLlmReady, activeRuntimeAvailable, localCapacity, taskOptions, libraryOptions, appOptions, filteredModels, activeModelFilterCount, activeLocalRuntime, providerOptions, installRouteAvailable, modelFitSummary, useAirLlmModel, searchModels, cancelModelSearch, installModel, cancelModelInstall };
}

export type MarketplaceModelSearchState = ReturnType<typeof useMarketplaceModelSearch>;
