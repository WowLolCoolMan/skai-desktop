import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { inventoryRouteKey } from "../../services/localRouteEvidence";
import { useLocalRouteReadFence } from "../../services/useLocalRouteReadFence";
import type { Model, Route } from "../../app/types";
import type { RuntimeHealth } from "../../../shared/contracts";
import { Button, Card, PageHeader, StatusBadge } from "../../components/ui/Primitives";
import { isAirLlmProvider, isLocalEndpoint, isLocalProvider } from "../../services/localOnly";
import { request } from "../catalog/marketplaceRequest";
import "./LocalChatSetup.css";

type ChecklistId = "privacy" | "verifiedSample";
type SampleState = { scope: string; phase: "running" | "failed" | "verified"; detail?: string };
type DemoWorkflow = "task" | "git" | "media";
type OnboardingPageProps = {
  connection: "checking" | "ready" | "error";
  health: RuntimeHealth | null;
  selectedModel: string;
  endpoint: string;
  returnedFromMarketplace: boolean;
  onConsumeReturn: () => void;
  onBrowseModels: () => void;
  onChooseModel: (model: Model) => void;
  provider: string;
  projectCount: number;
  connectedFolderCount: number;
  ramTotalBytes: number | null;
  onNavigate: (route: Route) => void;
};

const PROGRESS_KEY = "skai.onboarding.progress.v1";
const COMPLETED_KEY = "skai.onboarding.completed.v1";

function readProgress(): Set<ChecklistId> {
  try {
    const value = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((item): item is ChecklistId => item === "privacy" || item === "verifiedSample") : []);
  } catch { return new Set(); }
}

export function OnboardingPage({ connection, health, selectedModel, provider, endpoint, returnedFromMarketplace, onConsumeReturn, onBrowseModels, onChooseModel, projectCount, connectedFolderCount, ramTotalBytes, onNavigate }: OnboardingPageProps) {
  const [progress, setProgress] = useState(readProgress);
  const [showDemo, setShowDemo] = useState(false);
  const [demoWorkflow, setDemoWorkflow] = useState<DemoWorkflow>("task");
  const [showNavigationGuide, setShowNavigationGuide] = useState(() => localStorage.getItem("skai.onboarding.navigation-guide-dismissed.v1") !== "true");
  const runtimeReady = connection === "ready";
  const localRoute = isLocalEndpoint(endpoint) && isLocalProvider(provider) && !isAirLlmProvider(provider);
  const canCheckModels = runtimeReady && localRoute;
  const routeKey = JSON.stringify([inventoryRouteKey(provider, endpoint), canCheckModels]);
  const beginInventoryRead = useLocalRouteReadFence(routeKey);
  const [inventory, setInventory] = useState<{ route: string; state: "checking" | "checked" | "unavailable" | "mismatch" | "error"; models?: Model[] } | null>(null);
  const [choice, setChoice] = useState("");
  const [returnCheckPending, setReturnCheckPending] = useState(returnedFromMarketplace);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { setInventory(null); setChoice(""); }, [routeKey]);
  const currentInventory = inventory?.route === routeKey ? inventory : null;
  const inventoryState = currentInventory?.state;
  const routeModels = currentInventory?.models ?? [];
  const selectedLocalModel = canCheckModels ? routeModels.find((item) => item.model === selectedModel) : undefined;
  const chosenModel = routeModels.find((item) => item.model === choice) ?? routeModels[0];
  const sampleReady = Boolean(selectedLocalModel) && inventoryState === "checked";
  const sampleSupported = Boolean(health?.capabilities.includes("chat.complete.setup-sample"));
  const sampleScope = JSON.stringify([routeKey, sampleReady ? selectedLocalModel?.model : null, sampleSupported]);
  const activeSample = useRef<{ scope: string; id: string } | null>(null);
  const [sample, setSample] = useState<SampleState | null>(null);
  const currentSample = sample?.scope === sampleScope ? sample : null;
  const abandonSample = () => {
    const active = activeSample.current;
    if (!active || active.scope !== sampleScope) return;
    activeSample.current = null;
    void request("chat.cancel", { operationId: active.id }).catch(() => undefined);
  };
  useLayoutEffect(() => {
    setSample(null);
    return abandonSample;
  }, [sampleScope]);

  const sendSample = async () => {
    if (!sampleReady || !selectedLocalModel || !sampleSupported || progress.has("verifiedSample") || activeSample.current) return;
    const operation = { scope: sampleScope, id: crypto.randomUUID() };
    activeSample.current = operation;
    const model = selectedLocalModel.model;
    setSample({ scope: sampleScope, phase: "running" });
    const isCurrent = () => activeSample.current === operation;
    try {
      const reply = await request("chat.complete", { provider, endpoint, model, operationId: operation.id, setupSample: true });
      if (!isCurrent()) return;
      const result = reply.ok ? reply.result as { provider?: unknown; model?: unknown; endpoint?: unknown; content?: unknown; fallback?: unknown; cancelled?: unknown } | null : null;
      if (!result || result.cancelled === true || result.fallback !== false || result.model !== model ||
        typeof result.provider !== "string" || typeof result.endpoint !== "string" ||
        inventoryRouteKey(result.provider, result.endpoint) !== inventoryRouteKey(provider, endpoint) ||
        typeof result.content !== "string" || !result.content.trim()) throw new Error("Unverified local sample.");
      setSample({ scope: sampleScope, phase: "verified", detail: result.content.slice(0, 2_048) });
      const next = readProgress().add("verifiedSample");
      try { localStorage.setItem(PROGRESS_KEY, JSON.stringify([...next])); } catch { /* This session can still show a verified reply. */ }
      setProgress(next);
    } catch {
      if (isCurrent()) setSample({ scope: sampleScope, phase: "failed" });
    } finally {
      if (isCurrent()) activeSample.current = null;
    }
  };
  const readLocalInventory = async () => {
    if (!canCheckModels) return;
    const ticket = beginInventoryRead(false);
    if (!ticket) return;
    setInventory({ route: routeKey, state: "checking" });
    try {
      // Presence of a process or an empty fallback inventory is not runtime readiness.
      const runtime = await request("models.runtime.status", { provider, endpoint });
      if (!ticket.isCurrent()) return;
      if (!runtime.ok) { setInventory({ route: routeKey, state: "error" }); return; }
      const evidence = runtime.result as { provider?: unknown; available?: boolean; status?: string } | null;
      if (evidence?.provider !== undefined && (typeof evidence.provider !== "string" || evidence.provider.trim().toLowerCase() !== provider.toLowerCase())) {
        setInventory({ route: routeKey, state: "mismatch" });
        return;
      }
      if (evidence?.available !== true || evidence.status !== "ready") {
        setInventory({ route: routeKey, state: "unavailable" });
        return;
      }
      const response = await request("models.list", { provider, endpoint });
      if (!ticket.isCurrent()) return;
      if (!response.ok || !Array.isArray(response.result)) { setInventory({ route: routeKey, state: "error" }); return; }
      const exact = new Map<string, Model>();
      for (const model of response.result as Model[]) {
        if (!model || typeof model.model !== "string" || !model.model.trim() || typeof model.provider !== "string" || model.provider.toLowerCase() !== provider.toLowerCase()
          || typeof model.endpoint !== "string" || !isLocalEndpoint(model.endpoint) || model.endpoint.trim().replace(/\/+$/, "") !== endpoint.trim().replace(/\/+$/, "")) continue;
        if (model.task !== "TextGeneration" && model.task !== "VisionLanguage"
          && !(Array.isArray(model.capabilities) && model.capabilities.some((item) => typeof item === "string" && /^(chat|text generation)$/i.test(item)))) continue;
        if (!exact.has(model.model)) exact.set(model.model, { ...model, provider, endpoint });
      }
      setInventory({ route: routeKey, state: "checked", models: [...exact.values()] });
    } catch {
      if (ticket.isCurrent()) setInventory({ route: routeKey, state: "error" });
    } finally {
      ticket.finish();
    }
  };
  const focusOnReturn = useRef(returnedFromMarketplace);
  useEffect(() => {
    if (!focusOnReturn.current) return;
    // The shell focuses the route first; defer this more specific return target.
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement?.id === "main-content") {
        primaryRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (returnedFromMarketplace) onConsumeReturn();
    // Only an explicit return from Marketplace queues a read. Opening or skipping setup does not.
    if (returnCheckPending && canCheckModels) {
      setReturnCheckPending(false);
      void readLocalInventory();
    }
  }, [returnedFromMarketplace, onConsumeReturn, returnCheckPending, canCheckModels, readLocalInventory]);

  const pending = connection === "checking" || inventoryState === "checking" || (returnCheckPending && canCheckModels);
  const runtimeNeedsAttention = inventoryState === "unavailable" || inventoryState === "mismatch";
  // Local API can list models, but Marketplace installs target Ollama or LM Studio.
  const emptyLocalApi = provider === "Local API" && inventoryState === "checked" && !chosenModel;
  const startRuntime = provider === "LM Studio" ? "Start the local server in LM Studio"
    : provider === "Ollama" ? "Start Ollama" : "Start your local server";
  const modelStatus = connection === "checking" ? "Connecting to the local agent…"
    : !runtimeReady ? "Skai cannot reach the local agent. Check the connection in Settings, then reopen setup."
    : !localRoute ? "In Settings, choose Models & Providers and select a local Ollama, LM Studio or Local API connection."
    : pending ? "Checking your local runtime for chat models…"
    : inventoryState === "mismatch" ? "A different runtime responded. Check the provider in Settings under Models & Providers, then recheck."
    : inventoryState === "unavailable" ? "Local runtime is unavailable. " + startRuntime + " and recheck, or update Models & Providers in Settings."
    : inventoryState === "error" ? "Could not check for models. Make sure your runtime is running and allows local connections, then retry."
    : selectedLocalModel ? selectedLocalModel.model + " is selected. Open Chat to try it."
    : chosenModel ? "Selecting a model won’t send a message or change your draft."
    : emptyLocalApi ? "No compatible chat models found. Load a chat model in your local server and recheck, or switch to Ollama or LM Studio in Settings under Models & Providers."
    : inventoryState === "checked" ? "No compatible chat models found. Install a chat model for " + provider + " in Marketplace, then choose “Return to chat setup”."
    : "Model availability has not been confirmed. This check lists installed models without downloading anything.";
  const openRuntimeSettings = () => onNavigate("settings");
  const nextStep = pending ? { label: "Checking…", action: () => {} }
    : !canCheckModels || runtimeNeedsAttention || emptyLocalApi ? { label: "Open runtime settings", action: openRuntimeSettings }
    : inventoryState === "error" ? { label: "Retry model check", action: readLocalInventory }
    : selectedLocalModel ? { label: "Open local Chat", action: () => onNavigate("chat") }
    : chosenModel ? { label: "Use " + (chosenModel.displayName || chosenModel.model), action: () => onChooseModel(chosenModel) }
    : inventoryState === "checked" ? { label: "Find models in Marketplace", action: onBrowseModels }
    : { label: "Check for models", action: readLocalInventory };
  const complete = new Set<ChecklistId>(progress);
  const checklist = [
    { id: "runtime", title: "Connect the local agent", detail: connection === "ready" ? "Agent Host is responding." : connection === "checking" ? "Checking the local runtime…" : "The local agent is not connected yet.", done: runtimeReady, action: "Open Settings", route: "settings" as Route },
    { id: "model", title: "Choose a chat model", detail: sampleReady ? "Your selected local model is available." : "Use the local chat check above, or manage your models here.", done: sampleReady, action: "Open Models", route: "models" as Route },
    { id: "workspace", title: "Connect a project folder", detail: connectedFolderCount ? `${connectedFolderCount} connected folder${connectedFolderCount === 1 ? "" : "s"} across ${projectCount} project${projectCount === 1 ? "" : "s"}.` : "Optional for chat. Connect a folder when you want project-aware coding tools.", done: connectedFolderCount > 0, action: "Open projects", route: "projects" as Route },
    { id: "privacy", title: "Review what stays local", detail: "Local chat runs on your device. Optional web searches and integrations can send data to other services.", done: complete.has("privacy"), action: complete.has("privacy") ? "Reviewed" : "Mark reviewed", route: null },
    { id: "sample", title: "Try a safe sample chat", detail: !sampleSupported ? "This build does not support a private setup sample. You can still open local Chat." : sampleReady ? "Tests the selected local model here without sending your chat, draft or files." : "Select an available model on the current local runtime before sending.", done: complete.has("verifiedSample"), action: complete.has("verifiedSample") ? "Sample verified" : currentSample?.phase === "running" ? "Checking sample" : currentSample?.phase === "failed" ? "Retry sample" : "Send sample", route: null },
  ];
  const doneCount = checklist.filter((item) => item.done).length;
  const updateProgress = (id: ChecklistId) => setProgress((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    localStorage.setItem(PROGRESS_KEY, JSON.stringify([...next]));
    return next;
  });
  const skipOptional = () => {
    localStorage.setItem(COMPLETED_KEY, "true");
    onNavigate("chat");
  };
  const resetOnboarding = () => {
    abandonSample();
    setSample(null);
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(COMPLETED_KEY);
    localStorage.removeItem("skai.onboarding.navigation-guide-dismissed.v1");
    setProgress(new Set());
    setShowNavigationGuide(true);
  };

  return <div className="feature-page onboarding-page">
    <PageHeader eyebrow="GETTING STARTED" title="Make Skai yours" description="Come back anytime from More → Help → Getting started." actions={<Button variant="ghost" onClick={skipOptional}>Skip for now</Button>} />
    <Card className="onboarding-card onboarding-recommendation" aria-labelledby="onboarding-chat-heading">
      <div className="onboarding-next-step">
        <p className="section-kicker">LOCAL CHAT SETUP{localRoute && <span> · {provider}</span>}</p>
        <h2 id="onboarding-chat-heading">{sampleReady ? "Try local Chat" : chosenModel && canCheckModels ? "Choose your chat model" : "Check your chat model"}</h2>
        <p id="onboarding-model-status" role="status">{modelStatus}</p>
        {ramTotalBytes != null && <small className="onboarding-advisory">System memory: {(ramTotalBytes / 1024 ** 3).toFixed(1)} GB. Model fit depends on context, quantization and runtime.</small>}
      </div>
      <div className="onboarding-next-controls">
        {canCheckModels && !selectedLocalModel && routeModels.length > 1 && <label className="onboarding-model-choice">Installed chat model
          <select value={chosenModel?.model ?? ""} onChange={(event) => setChoice(event.target.value)}>
            {routeModels.map((model) => <option key={model.model} value={model.model}>{model.displayName || model.model}</option>)}
          </select>
        </label>}
        <div className="onboarding-model-actions">
          <button ref={primaryRef} id="onboarding-check-models" type="button" className="ui-button ui-button-primary" aria-describedby="onboarding-model-status" aria-disabled={pending} onClick={() => { if (!pending) void nextStep.action(); }}>{nextStep.label}</button>
          {canCheckModels && !pending && (runtimeNeedsAttention || inventoryState === "checked") && <Button type="button" variant="secondary" onClick={() => { primaryRef.current?.focus(); void readLocalInventory(); }}>{runtimeNeedsAttention ? "Recheck runtime" : "Recheck models"}</Button>}
          {emptyLocalApi && canCheckModels && <Button variant="ghost" onClick={onBrowseModels}>Browse Marketplace</Button>}
        </div>
      </div>
    </Card>
    {showNavigationGuide && <aside className="onboarding-navigation-guide" aria-label="Navigation guide"><div><strong>Find your way around</strong><span>Use Home for chat and coding, Projects for folders, and Marketplace for models, skills, and tools. For runtime and model preferences, open Settings and choose Models & Providers.</span></div><Button variant="ghost" aria-label="Dismiss navigation guide" onClick={() => { localStorage.setItem("skai.onboarding.navigation-guide-dismissed.v1", "true"); setShowNavigationGuide(false); }}>Dismiss</Button></aside>}
    <div className="onboarding-grid">
      <Card className="onboarding-checklist-card">
        <div className="onboarding-card-heading"><div><p className="section-kicker">YOUR SETUP</p><h2>Setup checklist</h2></div><StatusBadge tone={doneCount === checklist.length ? "success" : "neutral"}>{doneCount} of {checklist.length} complete</StatusBadge></div>
        <div className="onboarding-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={checklist.length} aria-valuenow={doneCount}><span style={{ width: `${doneCount / checklist.length * 100}%` }} /></div>
        <ol className="onboarding-checklist">{checklist.map((item) => <li key={item.id} className={item.done ? "is-complete" : ""}>
          <span className="onboarding-check-icon" aria-hidden="true">{item.done ? "✓" : <span>{checklist.findIndex((step) => step.id === item.id) + 1}</span>}</span>
          <div className="onboarding-check-copy"><strong>{item.title}</strong><p>{item.detail}</p>{item.id === "sample" && currentSample?.phase === "failed" && <p role="alert">The local model didn’t return a verified sample. Check the runtime and retry.</p>}{item.id === "sample" && currentSample?.phase === "running" && <p role="status">Waiting for the local reply.</p>}{item.id === "sample" && currentSample?.phase === "verified" && <p role="status"><strong>Local reply:</strong> {currentSample.detail}</p>}</div>
          {item.route ? <Button variant="secondary" onClick={() => onNavigate(item.route!)}>{item.action}</Button> : item.id === "privacy" ? <Button variant="secondary" onClick={() => updateProgress("privacy")}>{item.action}</Button> : <Button variant="secondary" disabled={!sampleReady || !sampleSupported || item.done || currentSample?.phase === "running"} onClick={() => void sendSample()}>{item.action}</Button>}
        </li>)}</ol>
        <div className="onboarding-footer"><span>Setup progress is stored on this device. Resetting it does not remove chats, projects, or installed models.</span><Button variant="ghost" onClick={resetOnboarding}>Reset checklist</Button></div>
      </Card>

      <div className="onboarding-side-column">
        <Card className="onboarding-card onboarding-capabilities">
          <div className="onboarding-card-heading"><div><p className="section-kicker">AVAILABLE HERE</p><h2>What Skai can do now</h2></div><StatusBadge tone={runtimeReady ? "success" : "warning"}>{runtimeReady ? "Local agent connected" : connection === "checking" ? "Checking" : "Needs setup"}</StatusBadge></div>
          <ul>{[
            ["Chat", sampleReady ? "Model available" : "Needs a verified local model"],
            ["Project coding", connectedFolderCount ? `${connectedFolderCount} folder${connectedFolderCount === 1 ? "" : "s"} connected` : "Available after connecting a project folder"],
            ["Image creation", health?.capabilities.includes("image.generate") ? "Local image endpoint is available; check workflow readiness in Images" : "Check Images for local workflow setup"],
            ["Video and music", "Planned · workflows are not enabled yet"],
          ].map(([name, detail]) => <li key={name}><strong>{name}</strong><span>{detail}</span></li>)}</ul>
          <p className="onboarding-privacy-note">External services are opt-in. Skai labels local runtimes and network-connected integrations in their setup screens.</p>
        </Card>
      </div>

      <Card className="onboarding-demo-card">
        <div className="onboarding-card-heading"><div><p className="section-kicker">ISOLATED DEMO PROFILE</p><h2>Explore a sample workspace</h2><p>These fictional task, Git, and media examples stay in this page. They do not create projects, call tools, contact providers, or change your workspace.</p></div><Button variant="secondary" onClick={() => setShowDemo((value) => !value)} aria-expanded={showDemo}>{showDemo ? "Close demo" : "Open demo workspace"}</Button></div>
        {showDemo && <div className="onboarding-demo-workspace">
          <div className="onboarding-demo-tabs" role="tablist" aria-label="Demo workflow">
            {([ ["task", "Task"], ["git", "Git review"], ["media", "Visuals"] ] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={demoWorkflow === id} aria-controls="onboarding-demo-panel" className={demoWorkflow === id ? "is-active" : ""} onClick={() => setDemoWorkflow(id)}>{label}</button>)}
          </div>
          <section id="onboarding-demo-panel" role="tabpanel" className="onboarding-demo-panel">
            {demoWorkflow === "task" && <><div className="onboarding-demo-panel-heading"><div><span className="onboarding-demo-label">SAMPLE PROJECT · FIELD NOTES</span><h3>Polish the README</h3></div><StatusBadge tone="neutral">Proposed</StatusBadge></div><p>A task begins with a plan you can review before any project files are touched.</p><ol><li>Read the existing README and package scripts</li><li>Suggest a clearer setup section</li><li>Wait for approval before editing</li></ol><div className="onboarding-demo-callout">Demo only · no agent task was created</div></>}
            {demoWorkflow === "git" && <><div className="onboarding-demo-panel-heading"><div><span className="onboarding-demo-label">SAMPLE BRANCH · README-POLISH</span><h3>Review proposed changes</h3></div><StatusBadge tone="neutral">3 files</StatusBadge></div><p>Skai keeps review actions visible alongside the files and checks they affect.</p><ul className="onboarding-demo-files"><li><code>README.md</code><span>+8 −2</span></li><li><code>package.json</code><span>+1 −0</span></li><li><code>src/app.ts</code><span>+3 −1</span></li></ul><div className="onboarding-demo-callout">Demo only · no repository was opened and nothing was committed</div></>}
            {demoWorkflow === "media" && <><div className="onboarding-demo-panel-heading"><div><span className="onboarding-demo-label">SAMPLE VISUALS WORKSHOP</span><h3>Misty forest at sunrise</h3></div><StatusBadge tone="neutral">Preview</StatusBadge></div><p>Choose a workflow, provide a prompt, then review the generated result before saving it.</p><div className="onboarding-demo-media"><span aria-hidden="true">✦</span><strong>Your generated image or video appears here</strong><small>This placeholder is fictional; no generation request was sent.</small></div></>}
          </section>
          <div className="onboarding-demo-profile-note"><span aria-hidden="true">◉</span> Ephemeral preview profile · closing this page discards the example state</div>
        </div>}
      </Card>
    </div>
  </div>;
}
