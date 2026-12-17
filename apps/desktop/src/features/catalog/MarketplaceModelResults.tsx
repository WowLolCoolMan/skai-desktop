import { useEffect, useMemo, useState } from "react";
import type { Model } from "../../app/types";
import { Button, EmptyState, StatusBadge } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import type { MarketplaceSection } from "./MarketplacePage";
import type { MarketplaceModelSearchState } from "./useMarketplaceModelSearch";
import { estimateModelResources } from "./modelResourceEstimate";
import { presentBenchmark, type BenchmarkMeasurement } from "./benchmarkPresentation";
import { benchmarkIdentityKey } from "./benchmarkIdentity";

function formatSize(bytes?: number | null) {
  if (!bytes || bytes <= 0) return "Size unavailable";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}

function formatDownloadSize(model: { sizeBytes?: number | null; reviewedPackage?: unknown }) {
  return model.reviewedPackage && model.sizeBytes
    ? `${(model.sizeBytes / 1e9).toFixed(1)} GB`
    : formatSize(model.sizeBytes);
}

type Props = {
  search: MarketplaceModelSearchState;
  query: string;
  setQuery: (query: string) => void;
  setSection: (section: MarketplaceSection) => void;
  onSectionChange?: (section: MarketplaceSection) => void;
  onSelectAirLlmModel?: (model: Model) => void;
  benchmarkByKey?: Record<string, BenchmarkMeasurement>;
};

const benchmarkKey = benchmarkIdentityKey;

export function MarketplaceModelResults({ search, query, setQuery, setSection, onSectionChange, onSelectAirLlmModel, benchmarkByKey = {} }: Props) {
  const [sortBy, setSortBy] = useState(() => {
    try {
      const saved = sessionStorage.getItem("skai.marketplace.models.sort");
      return saved && ["Popular", "Smallest", "Largest", "Longest context"].includes(saved) ? saved : "Popular";
    } catch { return "Popular"; }
  });
  const [pageSize, setPageSize] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("skai.marketplace.models.pageSize"));
      return [12, 24, 48].includes(saved) ? saved : 24;
    } catch { return 24; }
  });
  const [measuredOnly, setMeasuredOnly] = useState(() => {
    try {
      return localStorage.getItem("skai.marketplace.models.measuredOnly") === "true";
    } catch {
      return false;
    }
  });
  const { activeLocalRuntime, activeModelFilterCount, activeRuntimeAvailable, airLlmReady, appFilter, appOptions, cancelModelInstall, contextFilter, curatedPreview, filteredModels, installModel, installRouteAvailable, installNeedsInventoryReview, installStatus, installing, installedModels, libraryFilter, libraryOptions, localCapacity, modelError, modelFitSummary, modelLoading, provider, providerOptions, reviewInstalledModels, reviewModel, searchModels, setAppFilter, setContextFilter, setLibraryFilter, setProvider, setReviewModel, setSize, setTaskFilter, setUncensored, size, taskFilter, taskOptions, uncensored, useAirLlmModel } = search;
  const sortedModels = useMemo(() => [...filteredModels].sort((a, b) => sortBy === "Smallest"
    ? (a.sizeBytes ?? Number.MAX_SAFE_INTEGER) - (b.sizeBytes ?? Number.MAX_SAFE_INTEGER)
    : sortBy === "Largest" ? (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0)
      : sortBy === "Longest context" ? (b.contextLength ?? 0) - (a.contextLength ?? 0)
        : b.downloads - a.downloads), [filteredModels, sortBy]);
  const visibleModels = useMemo(() => measuredOnly ? sortedModels.filter((model) => presentBenchmark(benchmarkByKey[benchmarkKey(model)] ?? null).state === "measured") : sortedModels, [benchmarkByKey, measuredOnly, sortedModels]);
  const pageScope = JSON.stringify([query, provider, size, taskFilter, libraryFilter, appFilter, contextFilter, uncensored, sortBy, measuredOnly, pageSize]);
  const [page, setPage] = useState<{ scope: string; index: number }>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("skai.marketplace.models.page") ?? "null");
      if (saved && typeof saved.scope === "string" && Number.isSafeInteger(saved.index) && saved.index >= 0) return saved;
    } catch { /* Session storage is optional. */ }
    return { scope: pageScope, index: 0 };
  });
  const pageCount = Math.max(1, Math.ceil(visibleModels.length / pageSize));
  const pageIndex = page.scope === pageScope ? Math.min(page.index, pageCount - 1) : 0;
  useEffect(() => {
    if (page.scope !== pageScope) {
      setPage({ scope: pageScope, index: 0 });
      return;
    }
    // Inventory starts empty on route reentry. Keep the saved page until results arrive.
    if (!visibleModels.length) return;
    if (page.index !== pageIndex) {
      setPage({ scope: pageScope, index: pageIndex });
      return;
    }
    try {
      sessionStorage.setItem("skai.marketplace.models.page", JSON.stringify(page));
      sessionStorage.setItem("skai.marketplace.models.sort", sortBy);
    } catch { /* Session storage is optional. */ }
  }, [page, pageScope, pageIndex, visibleModels.length, sortBy]);
  useEffect(() => {
    try { localStorage.setItem("skai.marketplace.models.pageSize", String(pageSize)); } catch { /* Optional preference. */ }
  }, [pageSize]);
  useEffect(() => {
    try {
      localStorage.setItem("skai.marketplace.models.measuredOnly", String(measuredOnly));
    } catch {
      // Local preferences are optional in restricted or private browsing contexts.
    }
  }, [measuredOnly]);
  const appliedFilterCount = activeModelFilterCount + Number(measuredOnly);
  const showCuratedPreview = modelLoading && curatedPreview.length > 0 && !measuredOnly;
  const clearFilters = () => {
    setMeasuredOnly(false);
    setTaskFilter("All tasks"); setProvider("All providers"); setLibraryFilter("All libraries");
    setAppFilter("All install paths"); setContextFilter("Any context"); setSize("Any size");
    setUncensored(false);
    void searchModels(query, false, "All providers");
  };
  const openAirLlmSetup = () => {
    setReviewModel(null);
    setSection("Tools");
    setQuery("");
    onSectionChange?.("Tools");
  };
  return <section className="marketplace-remote-results" aria-label="Remote model sources">
    <div className="panel-heading"><div><p className="section-kicker">LOCAL MODEL CATALOG</p><h3>Models for local runtimes</h3><p className="panel-subtitle">Browse model packages by task and size. Skai only enables installs when the required local runtime is responding.</p></div><StatusBadge tone={activeRuntimeAvailable ? "success" : activeRuntimeAvailable === false ? "warning" : "neutral"}>{activeRuntimeAvailable ? `${activeLocalRuntime} available` : activeRuntimeAvailable === false ? "No local runtime detected" : "Checking runtime"}</StatusBadge></div>
    <div className="marketplace-model-tabs" role="tablist" aria-label="Model library views"><button type="button" role="tab" aria-selected="true" className="is-active">Get new</button><button type="button" role="tab" aria-selected="false" onClick={() => { setSection("Installed"); setQuery(""); onSectionChange?.("Installed"); }}>Installed &amp; updates <span>{installedModels.length}</span></button></div>
    <div className="marketplace-model-filter-bar"><div className="marketplace-model-safety-filters" role="group" aria-label="Model catalog safety"><button type="button" className={!uncensored ? "is-active" : ""} aria-pressed={!uncensored} onClick={() => { setUncensored(false); void searchModels(query, false); }}>Mainstream</button><button type="button" className={uncensored ? "is-active" : ""} aria-pressed={uncensored} onClick={() => { setUncensored(true); void searchModels(query, true); }}>Unfiltered</button></div><span className="marketplace-model-capacity">{localCapacity?.gpu?.totalBytes ? `${formatSize(localCapacity.gpu.totalBytes)} dedicated VRAM` : "VRAM not reported"}{localCapacity?.gpu?.availabilityScope === "application-budget" && localCapacity.gpu.availableBytes != null ? ` · ${formatSize(localCapacity.gpu.availableBytes)} app budget headroom` : ""} · {localCapacity?.ramTotalBytes ? `${formatSize(localCapacity.ramTotalBytes)} RAM` : "RAM not reported"}</span></div>
    <div className="marketplace-model-size-filters" role="group" aria-label="Filter models by download size"><button type="button" className={size === "Any size" ? "is-active" : ""} aria-pressed={size === "Any size"} onClick={() => setSize("Any size")}>All sizes</button><button type="button" className={size === "Fits my PC" ? "is-active" : ""} disabled={!localCapacity?.ramAvailableBytes && !localCapacity?.gpu?.availableBytes} title={!localCapacity?.ramAvailableBytes && !localCapacity?.gpu?.availableBytes ? "Available RAM and GPU memory have not been measured" : "Estimated model weights plus 20% overhead; context and runtime memory are additional"} aria-pressed={size === "Fits my PC"} onClick={() => setSize("Fits my PC")}>Weights likely fit <small>estimate</small></button><button type="button" className={size === "Tiny" ? "is-active" : ""} aria-pressed={size === "Tiny"} onClick={() => setSize("Tiny")}>Tiny <small>≤4 GB</small></button><button type="button" className={size === "Small" ? "is-active" : ""} aria-pressed={size === "Small"} onClick={() => setSize("Small")}>Small <small>4–10 GB</small></button><button type="button" className={size === "Medium" ? "is-active" : ""} aria-pressed={size === "Medium"} onClick={() => setSize("Medium")}>Medium <small>10–20 GB</small></button><button type="button" className={size === "Big" ? "is-active" : ""} aria-pressed={size === "Big"} onClick={() => setSize("Big")}>Big <small>&gt;20 GB</small></button><button type="button" className={measuredOnly ? "is-active" : ""} aria-pressed={measuredOnly} onClick={() => setMeasuredOnly((current) => !current)}>Measured on this PC</button></div>
    <details className="marketplace-model-filter-disclosure"><summary><span>More filters</span><small>{appliedFilterCount ? `${appliedFilterCount} active` : "Optional"}</small></summary><div className="marketplace-model-controls marketplace-model-filters"><label>Task<select value={taskFilter} onChange={(event) => setTaskFilter(event.target.value)}>{taskOptions.map((option) => <option key={option}>{option}</option>)}</select></label><label>Provider<select value={provider} onChange={(event) => setProvider(event.target.value)}>{providerOptions.map((option) => <option key={option}>{option}</option>)}</select></label><label>Library<select value={libraryFilter} onChange={(event) => setLibraryFilter(event.target.value)}>{libraryOptions.map((option) => <option key={option}>{option}</option>)}</select></label><label>Install path<select value={appFilter} onChange={(event) => setAppFilter(event.target.value)}>{appOptions.map((option) => <option key={option}>{option}</option>)}</select></label><label>Context<select value={contextFilter} onChange={(event) => setContextFilter(event.target.value)}><option>Any context</option><option>1M-class window</option></select></label><div className="marketplace-filter-footer"><span>{modelLoading ? "Catalog search in progress" : `${visibleModels.length} matching models`}</span>{appliedFilterCount > 0 && <Button variant="ghost" type="button" onClick={clearFilters}>Clear filters</Button>}</div></div></details>
    <p className="marketplace-honesty">Fit is a weights estimate (download size + 20%). Context cache and runtime memory depend on model architecture and settings, so a likely fit is not a guarantee.</p>{provider === "Ollama" && <p className="marketplace-honesty">Ollama shows reviewed library entries here, not the entire registry.</p>}
    {modelError && <p className="marketplace-honesty" role="status">{modelError}</p>}
    {installStatus && <div className="marketplace-honesty marketplace-download-status" role="status"><span>{installStatus}</span>{installing && <Button variant="ghost" type="button" onClick={() => void cancelModelInstall()}>Cancel download</Button>}{installNeedsInventoryReview && !installing && <Button variant="secondary" type="button" onClick={reviewInstalledModels}>Check installed models</Button>}</div>}
    {reviewModel && <div className="marketplace-install-review marketplace-model-review" role="dialog" aria-label={reviewModel.requiresAirLlm ? "Review AirLLM model route" : reviewModel.reviewedPackage ? "Review Ollama download" : "Verify model installation"}><p className="section-kicker">{reviewModel.requiresAirLlm ? "AIRLLM ROUTE REVIEW" : reviewModel.reviewedPackage ? "DOWNLOAD REVIEW" : "INSTALLATION REVIEW"}</p><strong>{reviewModel.repository}</strong><span>{reviewModel.reviewedPackage?.publisher ?? reviewModel.source} · {formatDownloadSize(reviewModel)}{!reviewModel.reviewedPackage && ` · ${reviewModel.downloads.toLocaleString()} downloads`}</span>{!reviewModel.reviewedPackage && <span>{modelFitSummary(reviewModel)}</span>}<dl className="marketplace-review-facts" aria-label="Package review"><div><dt>Package contents</dt><dd>{reviewModel.files?.length ? `${reviewModel.files.length} published file${reviewModel.files.length === 1 ? "" : "s"}: ${reviewModel.files.slice(0, 3).map((file) => file.path).join(" · ")}${reviewModel.files.length > 3 ? " · and more" : ""}` : reviewModel.requiresAirLlm ? "Transformers model weights and runtime metadata" : "Model weights and local runtime metadata"}</dd></div><div><dt>Requested access</dt><dd>Write to the selected local model cache only; no project files, credentials, shell, or tool grants.</dd></div><div><dt>Integrity</dt><dd>{reviewModel.reviewedPackage ? "Ollama resolves this tag at download time. Skai does not pin the tag or verify it still matches the reviewed digest." : reviewModel.files?.length && reviewModel.files.every((file) => file.sha256) ? `${reviewModel.files.length} publisher SHA-256 checksums available` : "Publisher checksum not published; review the source before installing."}</dd></div><div><dt>License</dt><dd>{reviewModel.license || "License not published by the catalog"}</dd></div>{reviewModel.reviewedPackage && <><div><dt>Model capabilities</dt><dd>{reviewModel.reviewedPackage.capabilities}</dd></div><div><dt>Runtime requirement</dt><dd>{reviewModel.reviewedPackage.runtimeRequirement}</dd></div><div><dt>Reviewed upstream SHA-256</dt><dd>{reviewModel.reviewedPackage.reviewedArtifact}<br /><code>{reviewModel.reviewedPackage.reviewedSha256}</code></dd></div></>}</dl><span>{reviewModel.requiresAirLlm ? `This Transformers model will use the optional AirLLM route. ${airLlmReady === true ? "AirLLM is ready." : airLlmReady === false ? "Install AirLLM from Marketplace → Tools before using this route." : "Checking AirLLM readiness…"} Model weights download from Hugging Face on first use and may require substantial disk space. Inference can be much slower than Ollama or LM Studio.` : reviewModel.reviewedPackage ? "Confirm to let the selected local Ollama server download this package from its upstream registry. Skai will not start the model or select it for Chat." : installRouteAvailable(reviewModel) ? `This uses ${reviewModel.installRoute} with your active ${activeLocalRuntime} runtime. No download starts until you confirm this local installation.` : `This package needs ${reviewModel.installRoute}, but your active runtime is ${activeLocalRuntime}. Switch the local runtime in Settings before installing; this prevents a download request that would fail.`}</span><div className="marketplace-model-actions">{reviewModel.requiresAirLlm && <Button variant="secondary" type="button" onClick={openAirLlmSetup}>Open AirLLM setup</Button>}<Button variant="ghost" type="button" data-review-return-focus onClick={() => setReviewModel(null)}>Cancel</Button><Button variant="primary" type="button" disabled={reviewModel.requiresAirLlm ? !onSelectAirLlmModel || airLlmReady !== true : !reviewModel.installable || installing !== null || !installRouteAvailable(reviewModel)} onClick={() => { const model = reviewModel; setReviewModel(null); if (model.requiresAirLlm) useAirLlmModel(model); else void installModel(model); }}>{reviewModel.requiresAirLlm ? "Use with AirLLM" : reviewModel.reviewedPackage ? "Confirm Ollama download" : "Confirm and install locally"}</Button></div></div>}
    {showCuratedPreview ? <section className="marketplace-install-review" aria-label="Curated preview"><h4>Starter shortlist</h4><p role="status">Curated preview only. Catalog search is still running.</p><ul>{curatedPreview.map((name) => <li key={name}>{name}</li>)}</ul></section>
      : measuredOnly && filteredModels.length > 0 && visibleModels.length === 0
      ? <EmptyState title="No measured models match" description="No rows in these results have a saved benchmark on this PC." action={<Button variant="secondary" type="button" onClick={() => setMeasuredOnly(false)}>Show all catalog models</Button>} />
      : filteredModels.length === 0 ? <EmptyState title={modelLoading ? "Searching model sources…" : modelError ? "Search could not complete" : "No matching models"} description={modelLoading ? "Checking the available catalogs. Results will appear here when the search finishes." : modelError ? "Check your connection, adjust the search, or try again." : "Change the task, provider, install path, or size filters."} action={modelError && <Button variant="secondary" type="button" onClick={() => void searchModels()}>Try again</Button>} /> : (
      <><div className="marketplace-model-list-toolbar"><span>{visibleModels.length} models{measuredOnly ? " measured locally" : ""}</span><label>Sort<select value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option>Popular</option><option>Smallest</option><option>Largest</option><option>Longest context</option></select></label></div><div className="marketplace-model-card-grid" aria-label="Marketplace model results">
        {visibleModels.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize).map((model) => {
          const runtimeReady = installRouteAvailable(model) && model.installable;
          const resourceEstimate = estimateModelResources(model, localCapacity);
          const measured = benchmarkByKey[benchmarkKey(model)];
          const measuredPresentation = measured ? presentBenchmark(measured) : null;
          const publishedLicense = model.license?.trim();
          const visibleTags = model.tags.slice(0, 3).join(" · ") || (model.requiresAirLlm ? "Transformers weights" : model.installRoute);
          return <article className="marketplace-model-card" key={model.id}>
            <div className="marketplace-model-card-heading"><span className="marketplace-row-icon"><NavIcon name="model" /></span><div><h4>{model.reviewedPackage ? model.name : model.repository}</h4><p>{model.reviewedPackage?.publisher ?? model.source} · {visibleTags}</p></div></div>
            <div className="marketplace-model-card-meta"><StatusBadge tone={runtimeReady ? model.reviewedPackage ? "neutral" : "success" : "warning"}>{runtimeReady ? model.reviewedPackage ? "Ollama responding" : "Runtime available" : model.requiresAirLlm ? airLlmReady ? "AirLLM ready" : "Optional AirLLM needed" : activeRuntimeAvailable === false ? "Configured runtime unavailable" : `Needs ${model.installRoute}`}</StatusBadge><span title={publishedLicense ? `Published license: ${publishedLicense}` : "The catalog did not publish license metadata; review the upstream source before installing."}><StatusBadge tone={publishedLicense ? "neutral" : "warning"}>{publishedLicense ? publishedLicense : "License review"}</StatusBadge></span><span>{formatDownloadSize(model)}</span><span>{model.contextLength ? `${model.contextLength.toLocaleString()} max context` : "Context not published"}</span></div>
            {model.reviewedPackage && <p className="marketplace-model-fit">{model.reviewedPackage.capabilities}</p>}<p className="marketplace-model-fit">{resourceEstimate.label} · package size is only a rough guide; runtime and context need additional memory.</p>{measuredPresentation?.state === "measured" && <p className="marketplace-model-benchmark" role="status">{measuredPresentation.sourceLabel} · {measuredPresentation.samplesLabel} · {measuredPresentation.latencyLabel} · {measuredPresentation.throughputLabel}</p>}
            <details className="marketplace-model-card-details"><summary>Model details</summary><dl><div><dt>Install path</dt><dd>{model.requiresAirLlm ? "Optional AirLLM runtime" : model.installRoute}</dd></div><div><dt>License</dt><dd className={publishedLicense ? undefined : "is-review-required"}>{publishedLicense || "Not published by catalog · review upstream terms"}</dd></div>{model.reviewedPackage ? <><div><dt>Exact tag</dt><dd>{model.repository}</dd></div><div><dt>Runtime requirement</dt><dd>{model.reviewedPackage.runtimeRequirement}</dd></div></> : <div><dt>Downloads</dt><dd>{model.downloads.toLocaleString()}</dd></div>}<div><dt>Device fit</dt><dd>{modelFitSummary(model)}</dd></div></dl></details>
            <div className="marketplace-model-card-actions"><span>{model.uncensored && <StatusBadge tone="warning">Abliterated</StatusBadge>}</span><Button variant="primary" type="button" disabled={!runtimeReady || installing !== null} aria-label={model.reviewedPackage && runtimeReady ? `Review Ollama download for ${model.name}` : undefined} onClick={() => setReviewModel(model)}>{runtimeReady ? model.reviewedPackage ? "Review Ollama download" : `Get · ${formatSize(model.sizeBytes)}` : "Not available here"}</Button></div>
            {model.requiresAirLlm && !airLlmReady && <Button variant="ghost" type="button" onClick={openAirLlmSetup}>Open AirLLM setup</Button>}
          </article>;
        })}
      </div><nav className="marketplace-model-more" aria-label="Model result pages">
        <span role="status" aria-live="polite">Showing {pageIndex * pageSize + 1}–{Math.min((pageIndex + 1) * pageSize, visibleModels.length)} of {visibleModels.length} returned models · Page {pageIndex + 1} of {pageCount}</span>
        <label>Per page <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
          {[12, 24, 48].map((count) => <option key={count} value={count}>{count}</option>)}
        </select></label>
        <Button variant="secondary" type="button" disabled={pageIndex === 0} onClick={() => setPage({ scope: pageScope, index: pageIndex - 1 })}>Previous page</Button>
        <Button variant="secondary" type="button" disabled={pageIndex >= pageCount - 1} onClick={() => setPage({ scope: pageScope, index: pageIndex + 1 })}>Next page</Button>
      </nav></>
    )}
  </section>;
}
