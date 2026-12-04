import { useMemo, useState } from "react";
import type { Model, Route } from "../../app/types";
import type { RuntimeHealth } from "../../../shared/contracts";
import { Button, Card, PageHeader, StatusBadge } from "../../components/ui/Primitives";
import { isAirLlmProvider } from "../../services/localOnly";

type ChecklistId = "privacy" | "sample";
type DemoWorkflow = "task" | "git" | "media";
type OnboardingPageProps = {
  connection: "checking" | "ready" | "error";
  health: RuntimeHealth | null;
  models: Model[];
  airLlmReady?: boolean | null;
  selectedModel: string;
  provider: string;
  projectCount: number;
  connectedFolderCount: number;
  ramTotalBytes: number | null;
  onNavigate: (route: Route) => void;
  onSendSample: (prompt: string) => void;
};

const PROGRESS_KEY = "skai.onboarding.progress.v1";
const COMPLETED_KEY = "skai.onboarding.completed.v1";
const samplePrompt = "In one short reply, introduce yourself and suggest one useful thing I can do with this local workspace.";

function readProgress(): Set<ChecklistId> {
  try {
    const value = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((item): item is ChecklistId => item === "privacy" || item === "sample") : []);
  } catch { return new Set(); }
}

export function OnboardingPage({ connection, health, models, airLlmReady = null, selectedModel, provider, projectCount, connectedFolderCount, ramTotalBytes, onNavigate, onSendSample }: OnboardingPageProps) {
  const [progress, setProgress] = useState(readProgress);
  const [showDemo, setShowDemo] = useState(false);
  const [demoWorkflow, setDemoWorkflow] = useState<DemoWorkflow>("task");
  const [showNavigationGuide, setShowNavigationGuide] = useState(() => localStorage.getItem("skai.onboarding.navigation-guide-dismissed.v1") !== "true");
  const visibleModels = useMemo(() => airLlmReady === true ? models : models.filter((model) => !isAirLlmProvider(model.provider)), [airLlmReady, models]);
  const hasModel = visibleModels.length > 0;
  const runtimeReady = connection === "ready";
  const selectedModelEntry = models.find((item) => item.model === selectedModel);
  const displaySelectedModel = (isAirLlmProvider(provider) || isAirLlmProvider(selectedModelEntry?.provider)) && airLlmReady !== true ? "optional runtime unavailable" : selectedModel || "configured model";
  const recommendedModel = useMemo(() => {
    if (!visibleModels.length) return null;
    const selected = visibleModels.find((item) => item.model === selectedModel);
    if (selected) return { model: selected, reason: "Your current selection is the safest recommendation because it is already configured." };
    const candidates = [...visibleModels].sort((a, b) => (a.sizeBytes ?? Number.MAX_SAFE_INTEGER) - (b.sizeBytes ?? Number.MAX_SAFE_INTEGER));
    const small = candidates.find((item) => item.sizeBytes != null && item.sizeBytes < 8 * 1024 ** 3);
    return { model: small ?? candidates[0], reason: small ? "Advisory: the smallest discovered model is a reasonable starting point for this machine." : "Advisory: choose a discovered model and check its memory requirements before loading it." };
  }, [selectedModel, visibleModels]);
  const complete = new Set<ChecklistId>(progress);
  const checklist = [
    { id: "runtime", title: "Connect the local agent", detail: connection === "ready" ? "Agent Host is responding." : connection === "checking" ? "Checking the local runtime…" : "The local agent is not connected yet.", done: runtimeReady, action: connection === "error" ? "Retry in Settings" : "Runtime details", route: "settings" as Route },
    { id: "model", title: "Choose a chat model", detail: hasModel ? `${visibleModels.length} local model${visibleModels.length === 1 ? "" : "s"} discovered · ${(isAirLlmProvider(provider) || isAirLlmProvider(selectedModelEntry?.provider)) && airLlmReady !== true ? "optional runtime unavailable" : provider}` : "No local models have been discovered yet.", done: hasModel, action: "Browse models", route: "models" as Route },
    { id: "workspace", title: "Connect a project folder", detail: connectedFolderCount ? `${connectedFolderCount} connected folder${connectedFolderCount === 1 ? "" : "s"} across ${projectCount} project${projectCount === 1 ? "" : "s"}.` : "Optional for chat. Connect a folder when you want project-aware coding tools.", done: connectedFolderCount > 0, action: "Open projects", route: "projects" as Route },
    { id: "privacy", title: "Review what stays local", detail: "Chat uses your configured local model. Network features such as web search or external integrations are separate capabilities and can send data outside this device when enabled.", done: complete.has("privacy"), action: complete.has("privacy") ? "Reviewed" : "Mark reviewed", route: null },
    { id: "sample", title: "Try a safe sample chat", detail: hasModel ? "Sends one short prompt to the selected chat model. It does not ask for file or project changes." : "Discover a local chat model first. The sample only runs against a model visible to Skai.", done: complete.has("sample"), action: complete.has("sample") ? "Sent" : "Send sample", route: null },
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
    localStorage.removeItem(PROGRESS_KEY);
    localStorage.removeItem(COMPLETED_KEY);
    localStorage.removeItem("skai.onboarding.navigation-guide-dismissed.v1");
    setProgress(new Set());
    setShowNavigationGuide(true);
  };

  return <div className="feature-page onboarding-page">
    <PageHeader eyebrow="GETTING STARTED" title="Make Skai yours" description="A short, optional setup path. You can skip any step and return here from Extras whenever you need it." actions={<Button variant="ghost" onClick={skipOptional}>Skip for now</Button>} />
    {showNavigationGuide && <aside className="onboarding-navigation-guide" aria-label="Navigation guide"><div><strong>Find your way around</strong><span>Home is for chat, Projects connects folders, Coding combines agent work with files and Git, and Extras contains tools, memory, usage, and media workflows.</span></div><Button variant="ghost" aria-label="Dismiss navigation guide" onClick={() => { localStorage.setItem("skai.onboarding.navigation-guide-dismissed.v1", "true"); setShowNavigationGuide(false); }}>Dismiss</Button></aside>}
    <div className="onboarding-grid">
      <Card className="onboarding-checklist-card">
        <div className="onboarding-card-heading"><div><p className="section-kicker">YOUR SETUP</p><h2>Ready when you are</h2></div><StatusBadge tone={doneCount === checklist.length ? "success" : "neutral"}>{doneCount} of {checklist.length} complete</StatusBadge></div>
        <div className="onboarding-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={checklist.length} aria-valuenow={doneCount}><span style={{ width: `${doneCount / checklist.length * 100}%` }} /></div>
        <ol className="onboarding-checklist">{checklist.map((item) => <li key={item.id} className={item.done ? "is-complete" : ""}>
          <span className="onboarding-check-icon" aria-hidden="true">{item.done ? "✓" : <span>{checklist.findIndex((step) => step.id === item.id) + 1}</span>}</span>
          <div className="onboarding-check-copy"><strong>{item.title}</strong><p>{item.detail}</p></div>
          {item.route ? <Button variant="secondary" onClick={() => onNavigate(item.route!)}>{item.action}</Button> : item.id === "privacy" ? <Button variant="secondary" onClick={() => updateProgress("privacy")}>{item.action}</Button> : <Button variant={item.done ? "secondary" : "primary"} disabled={!runtimeReady || !hasModel} onClick={() => { onSendSample(samplePrompt); updateProgress("sample"); }}>{item.action}</Button>}
        </li>)}</ol>
        <div className="onboarding-footer"><span>Setup progress is stored on this device. Resetting it does not remove chats, projects, or installed models.</span><Button variant="ghost" onClick={resetOnboarding}>Reset checklist</Button></div>
      </Card>

      <div className="onboarding-side-column">
        <Card className="onboarding-card onboarding-recommendation">
          <div className="onboarding-card-heading"><div><p className="section-kicker">MODEL MATCH</p><h2>A practical starting point</h2></div></div>
          {recommendedModel ? <><strong className="onboarding-model-name">{recommendedModel.model.displayName || recommendedModel.model.model}</strong><p>{recommendedModel.reason}</p><div className="onboarding-model-meta"><span>{recommendedModel.model.provider ?? provider}</span><span>{recommendedModel.model.capabilities.join(" · ") || "Text generation"}</span><span>{recommendedModel.model.sizeBytes == null ? "Size not reported" : `${(recommendedModel.model.sizeBytes / 1024 ** 3).toFixed(1)} GB on disk`}</span></div><Button variant="secondary" onClick={() => onNavigate("models")}>Compare available models</Button></> : <><p>No local chat models are visible yet. Start or configure a supported runtime, then discover its models.</p><Button variant="secondary" onClick={() => onNavigate("models")}>Discover models</Button></>}
          {ramTotalBytes != null && <small className="onboarding-advisory">System memory detected: {(ramTotalBytes / 1024 ** 3).toFixed(1)} GB. Model fit is advisory; actual memory use depends on context, quantization, and runtime.</small>}
        </Card>
        <Card className="onboarding-card onboarding-capabilities">
          <div className="onboarding-card-heading"><div><p className="section-kicker">AVAILABLE HERE</p><h2>What Skai can do now</h2></div><StatusBadge tone={runtimeReady ? "success" : "warning"}>{runtimeReady ? "Local agent connected" : connection === "checking" ? "Checking" : "Needs setup"}</StatusBadge></div>
          <ul>{[
            ["Chat", runtimeReady ? `Ready · ${displaySelectedModel}` : "Connect the local agent to begin"],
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
