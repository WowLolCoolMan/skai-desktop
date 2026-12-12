import { useEffect, useState } from "react";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import type { Route } from "../../app/types";
import type {
  ModelFitCapacitySnapshot,
  ModelFitPlan,
  ModelFitQueueItem,
  ModelFitQueueRequest,
  ModelFitRoleFootprint,
  ModelFitRoleKey,
  ModelFitWorkType,
} from "./model-fit-types";
// @ts-expect-error The saved fixture-driven planner is reused as plain JavaScript.
import { planModelFit } from "./model-fit-planner.mjs";

type Props = {
  provider: string;
  endpoint: string;
  model: string;
  imageEndpoint: string;
  imageWorkflow: string;
  onNavigate: (route: Route) => void;
};

const unknownMemory = () => ({
  ramBytes: null,
  ramEvidence: "unknown" as const,
  vramBytes: null,
  vramEvidence: "unknown" as const,
});

function roleModel(runtime: string, id: string) {
  return {
    runtime,
    id,
    placement: { mode: "unknown", weightRamBytes: null, weightVramBytes: null, weightEvidence: "unknown" },
    contextCachePerSession: { ramBytes: null, vramBytes: null },
    contextEvidence: "unknown",
    peakBuffersPerSession: { ramBytes: null, vramBytes: null },
    peakEvidence: "unknown",
  };
}

function currentRoles(props: Props) {
  return {
    chat: { enabled: true, model: roleModel(props.provider, props.model), sessionsToAdmit: 1 },
    coding: { enabled: true, model: roleModel(props.provider, props.model), sessionsToAdmit: 1 },
    subagents: { enabled: true, model: roleModel("unassigned-local-runtime", "unassigned-subagent-model"), sessionsToAdmit: 2 },
    image: { enabled: true, model: roleModel("local-image-runtime", props.imageWorkflow || "unidentified-image-workflow"), sessionsToAdmit: 1 },
    companionLlm: { enabled: false },
    companionStt: { enabled: false },
    companionTts: { enabled: true, model: roleModel("local-voice-runtime", "os-native-tts"), sessionsToAdmit: 1 },
  };
}

function currentFootprints(props: Props): ModelFitRoleFootprint[] {
  const base = (role: ModelFitRoleKey, runtime: string, modelId: string, sessionsToAdmit: number): ModelFitRoleFootprint => ({
    role,
    runtime,
    modelId,
    placement: "unknown",
    sessionsToAdmit,
    weights: unknownMemory(),
    contextPerSession: unknownMemory(),
    peakBuffersPerSession: unknownMemory(),
  });
  return [
    base("chat", props.provider, props.model, 1),
    base("coding", props.provider, props.model, 1),
    base("subagents", "unassigned-local-runtime", "unassigned-subagent-model", 2),
    base("image", "local-image-runtime", props.imageWorkflow || "unidentified-image-workflow", 1),
    base("companionTts", "local-voice-runtime", "os-native-tts", 1),
  ];
}

function localEndpointFor(workType: ModelFitWorkType, props: Props): string | null {
  if (workType === "chat" || workType === "coding" || workType === "subagents") return props.endpoint || null;
  if (workType === "image") return props.imageEndpoint || null;
  return null;
}

function routeFor(workType: ModelFitWorkType): ModelFitQueueItem["route"] {
  if (workType === "coding" || workType === "subagents") return "coding";
  if (workType === "image") return "images";
  if (workType === "companionTts") return "settings";
  return "chat";
}

function formatBytes(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "unknown";
  if (value < 1024 ** 3) return (value / 1024 ** 2).toFixed(0) + " MiB";
  return (value / 1024 ** 3).toFixed(1) + " GiB";
}

function stateLabel(plan: ModelFitPlan): string {
  if (plan.state === "fits") return "Fits (" + plan.confidence + ")";
  if (plan.state === "pressure") return "Pressure";
  if (plan.state === "unsupported") return "Unsupported placement";
  return "Unknown";
}

function roleLabel(role: string): string {
  const labels: Record<string, string> = {
    chat: "Chat",
    coding: "Coding",
    subagents: "Subagents",
    image: "Image generation",
    companionTts: "Local voice",
    companionLlm: "Voice assistant model",
    companionStt: "Voice transcription",
  };
  return labels[role] ?? role;
}

export function ModelFitSettings(props: Props) {
  const [snapshot, setSnapshot] = useState<ModelFitCapacitySnapshot | null>(null);
  const [plan, setPlan] = useState<ModelFitPlan | null>(null);
  const [queue, setQueue] = useState<ModelFitQueueItem[]>([]);
  const [selectedWorkType, setSelectedWorkType] = useState<ModelFitWorkType>("chat");
  const [title, setTitle] = useState("");
  const [payload, setPayload] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [releasedText, setReleasedText] = useState("");

  const refreshQueue = async () => {
    const response = await window.serverRockAgent?.request("model.fit.queue.list");
    if (response?.ok) setQueue((response.result as ModelFitQueueItem[]) ?? []);
    else if (response?.error?.message) setMessage(response.error.message);
  };

  const checkFit = async (): Promise<ModelFitPlan | null> => {
    const response = await window.serverRockAgent?.request("model.fit.capacity");
    if (!response?.ok) {
      setMessage(response?.error?.message ?? "Local capacity could not be read.");
      return null;
    }
    const nextSnapshot = response.result as ModelFitCapacitySnapshot;
    const nextPlan = planModelFit({
      roles: currentRoles(props),
      hardware: nextSnapshot,
      engineCapabilities: {},
      currentJobs: [],
      evaluatedAtUtc: new Date().toISOString(),
    }) as ModelFitPlan;
    setSnapshot(nextSnapshot);
    setPlan(nextPlan);
    setMessage("");
    return nextPlan;
  };

  useEffect(() => { void refreshQueue(); }, []);

  const enqueue = async () => {
    if (!plan || plan.state === "fits" || !title.trim() || !payload.trim() || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const request: ModelFitQueueRequest = {
        workType: selectedWorkType,
        title: title.trim(),
        payload,
        route: routeFor(selectedWorkType),
        endpoint: localEndpointFor(selectedWorkType, props),
        roles: currentFootprints(props),
        plan: {
          state: plan.state,
          confidence: plan.confidence,
          suggestion: plan.suggestion,
          advisoryOnly: true,
          reservesMemory: false,
          changesRuntime: false,
          resources: plan.resources,
          incremental: plan.incremental,
          reasons: plan.reasons,
        },
      };
      const response = await window.serverRockAgent?.request("model.fit.queue.enqueue", request as unknown as Record<string, unknown>);
      if (!response?.ok) throw new Error(response?.error?.message ?? "The local queue could not save this work.");
      setTitle("");
      setPayload("");
      setMessage("Saved locally. It will stay waiting through restart and will not start automatically.");
      await refreshQueue();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The local queue could not save this work.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    const response = await window.serverRockAgent?.request("model.fit.queue.cancel", { id });
    if (!response?.ok) setMessage(response?.error?.message ?? "The queued work could not be cancelled.");
    else {
      setMessage("Queued work cancelled.");
      await refreshQueue();
    }
  };

  const release = async (item: ModelFitQueueItem) => {
    setBusy(true);
    try {
      const fresh = await checkFit();
      if (!fresh || fresh.state !== "fits") {
        setMessage("The latest local check is still " + (fresh ? stateLabel(fresh).toLowerCase() : "unavailable") + ". The work remains queued.");
        return;
      }
      const response = await window.serverRockAgent?.request("model.fit.queue.release", {
        id: item.id,
        fitState: fresh.state,
        endpoint: item.endpoint,
      });
      if (!response?.ok) throw new Error(response?.error?.message ?? "The queued work could not be released.");
      const result = response.result as { released?: boolean; item?: ModelFitQueueItem | null };
      if (!result.released || !result.item) {
        setMessage("The queued work remains waiting because its local route or fit state changed.");
        return;
      }
      setReleasedText(result.item.payload);
      setMessage("Ready to copy below for an explicit local start; no work was started.");
      props.onNavigate(result.item.route);
      await refreshQueue();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The queued work could not be released.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-callout model-fit-settings" aria-labelledby="model-fit-heading">
      <strong id="model-fit-heading">Shared local Model Fit</strong>
      <span>Check Chat, Coding, subagents, image generation, and local voice together. Weights can be shared only for the same runtime/model; each session keeps its own context and peak buffers.</span>
      <div className="settings-model-actions">
        <Button variant="secondary" type="button" disabled={busy} onClick={() => void checkFit()}>{busy ? "Checking…" : "Check local fit"}</Button>
        {plan && <StatusBadge tone={plan.state === "fits" ? "success" : plan.state === "pressure" ? "warning" : "neutral"}>{stateLabel(plan)}</StatusBadge>}
      </div>
      {plan && <div className="settings-provider-list model-fit-role-list" aria-label="Model Fit role results">
        {plan.roles.filter((role) => role.enabled).map((role) => <div className="settings-provider-row" key={role.role}>
          <span><strong>{roleLabel(role.role)}</strong><small>{role.runtime ?? "Runtime unknown"} / {role.modelId ?? "Model unknown"} · {role.sessionsToAdmit ?? "?"} session(s)</small></span>
          <StatusBadge tone={role.state === "estimated" ? "warning" : role.state === "unsupported" ? "warning" : role.state === "unknown" ? "neutral" : "success"}>{role.state === "estimated" ? "Estimated" : role.state === "unsupported" ? "Unsupported" : role.state === "unknown" ? "Unknown" : role.state}</StatusBadge>
        </div>)}
        <p className="settings-help">A combined fit needs role memory estimates, placement, loaded-model residency, and free VRAM or an application budget. Missing inputs stay unknown.</p>
      </div>}
      {plan && snapshot && <div className="settings-help" role="status" aria-live="polite">
        <strong>RAM: {formatBytes(plan.resources.ram.availableBytes)} available · added {formatBytes(plan.incremental.total.ramBytes)}</strong>
        <span>VRAM: {formatBytes(plan.resources.vram.availableBytes)} available · added {formatBytes(plan.incremental.total.vramBytes)}</span>
        <span>{plan.reasons.slice(0, 4).join(" ") || "Shared weights are counted once. Existing occupancy is informational and is not subtracted twice."}</span>
        <span>{snapshot.measurementNote ?? "Capacity is read locally. No resource is reserved by this advisory."}</span>
        <span>Evidence: RAM {snapshot.evidence.ramAvailable} · CPU {snapshot.evidence.cpuUtilization} · VRAM {snapshot.evidence.gpuAvailable} · loaded identities {snapshot.evidence.loadedModelIdentity} · placement {snapshot.evidence.modelPlacement}.</span>
      </div>}
      <p className="settings-help">Unknown or pressure never means “fits.” The queue stores work locally, does not contact cloud services, does not evict or replace models, and never starts work automatically.</p>
      {plan && plan.state !== "fits" && <div className="settings-fit-queue-form">
        <label>Work type
          <select value={selectedWorkType} onChange={(event) => setSelectedWorkType(event.target.value as ModelFitWorkType)}>
            <option value="chat">Chat</option>
            <option value="coding">Coding</option>
            <option value="subagents">Subagents</option>
            <option value="image">Image generation</option>
            <option value="companionTts">Local voice</option>
          </select>
        </label>
        <label>Queue title
          <input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Short local label" />
        </label>
        <label>Work to keep locally
          <textarea value={payload} maxLength={50000} onChange={(event) => setPayload(event.target.value)} rows={3} placeholder="The request stays on this device until you explicitly release it." />
        </label>
        <Button variant="secondary" type="button" disabled={busy || !title.trim() || !payload.trim()} onClick={() => void enqueue()}>{busy ? "Saving…" : "Queue this work"}</Button>
      </div>}
      {message && <p className="settings-help" role="status">{message}</p>}
      {releasedText && <label>Ready to copy<textarea readOnly value={releasedText} rows={3} /></label>}
      {queue.length > 0 && <div className="model-fit-queue-list" aria-label="Waiting local work">
        <strong>Waiting locally ({queue.length})</strong>
        {queue.map((item) => <div className="settings-model-actions" key={item.id}>
          <span><strong>{item.title}</strong><small>{item.workType} · {item.fitState} · {item.reason}</small></span>
          <Button variant="secondary" type="button" disabled={busy} onClick={() => void release(item)}>Recheck and release</Button>
          <Button variant="ghost" type="button" disabled={busy} onClick={() => void cancel(item.id)}>Cancel</Button>
        </div>)}
      </div>}
    </section>
  );
}
