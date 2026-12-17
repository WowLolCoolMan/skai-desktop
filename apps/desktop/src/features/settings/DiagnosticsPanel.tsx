import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { version as rendererPackageVersion } from "../../../package.json";
import type { AgentResponse } from "../../../shared/contracts";
import type { Route } from "../../app/types";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import "./DiagnosticsPanel.css";

type DiagnosticCard = {
  id: string;
  label: string;
  detail: string;
  state: "ready" | "warning" | "error" | "unknown";
};

type DiagnosticsSnapshot = {
  reportId: string;
  capturedAt: string;
  cards: DiagnosticCard[];
};

type DiagnosticsPanelProps = {
  onNavigate?: (route: Route) => void;
};

const fixDestinations: Partial<Record<DiagnosticCard["id"], { label: string; route: Route }>> = {
  "models.runtime.status": { label: "Set up models", route: "models" },
  "voice.status": { label: "Set up voice", route: "marketplace" },
  "image.runtime.status": { label: "Set up images", route: "images" },
  "system.capacity": { label: "Review models", route: "models" },
};

function tone(state: DiagnosticCard["state"]): "success" | "warning" | "danger" | "neutral" {
  return state === "ready" ? "success" : state === "error" ? "danger" : state === "warning" ? "warning" : "neutral";
}

function stateLabel(state: DiagnosticCard["state"]) {
  return state === "ready" ? "Ready" : state === "error" ? "Needs attention" : state === "warning" ? "Review" : "Unknown";
}

function redactDiagnosticText(value: string) {
  return value
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [redacted]")
    .replace(/(https?:\/\/)([^/\s:@]+):([^@\s/]+)@/gi, "$1$2:[redacted]@")
    .replace(/\b(api[-_ ]?key|token|secret|password|authorization)\b\s*[:=]\s*[^\s,;]+/gi, "$1: [redacted]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})\b/g, "[redacted credential]")
    .slice(0, 800);
}

function createReportId() {
  return typeof crypto?.randomUUID === "function"
    ? crypto.randomUUID()
    : `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DiagnosticsPanel({ onNavigate }: DiagnosticsPanelProps) {
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const request = useCallback(async (method: string): Promise<AgentResponse | undefined> => {
    return window.skaiAgent?.request(method);
  }, []);

  const refresh = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true); setError(""); setNotice("");
    try {
      const entries = await Promise.all([
        ["runtime.health", "Agent Host", "Protocol and local bridge availability"],
        ["system.capacity", "Local capacity", "RAM, GPU, and loaded-model telemetry"],
        ["models.runtime.status", "Model runtime", "Whether the selected local provider responds"],
        ["voice.status", "Voice runtime", "Local speech and playback readiness"],
        ["image.runtime.status", "Image runtime", "Local image workflow readiness"],
      ] as const).then(async (checks) => Promise.all(checks.map(async ([method, label, detail]) => {
        try {
          const response = await request(method);
          if (!response?.ok) return { id: method, label, detail: response?.error?.message ?? detail, state: "error" as const };
          const result = response.result as Record<string, unknown> | null;
          const available = result && Object.values(result).some((value) => value === true || value === "ready" || value === "healthy" || value === "available");
          return { id: method, label, detail: available ? detail : `${detail} · response received`, state: available ? "ready" as const : "warning" as const };
        } catch (cause) {
          return { id: method, label, detail: cause instanceof Error ? cause.message : "The local check failed.", state: "error" as const };
        }
      })));
      setSnapshot({ reportId: createReportId(), capturedAt: new Date().toISOString(), cards: entries });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [request]);

  useEffect(() => { void refresh(); }, [refresh]);

  const summary = useMemo(() => {
    if (!snapshot) return "No snapshot yet";
    const ready = snapshot.cards.filter((card) => card.state === "ready").length;
    return `${ready}/${snapshot.cards.length} checks ready`;
  }, [snapshot]);

  const copySummary = async () => {
    if (!snapshot) return;
    const text = ["Skai local diagnostics", `Report: ${snapshot.reportId}`, `Captured: ${snapshot.capturedAt}`, ...snapshot.cards.map((card) => `${card.label}: ${stateLabel(card.state)} — ${redactDiagnosticText(card.detail)}`)].join("\n");
    const copied = await window.skaiAgent?.clipboard?.writeText(text);
    setNotice(copied ? "Diagnostic summary copied to the local clipboard." : "Clipboard access is unavailable in this session.");
  };

  const downloadReport = () => {
    if (!snapshot) return;
    const report = {
      format: "skai-diagnostics.v1",
      reportId: snapshot.reportId,
      capturedAt: snapshot.capturedAt,
      exportedAt: new Date().toISOString(),
      checks: snapshot.cards.map((card) => ({ id: card.id, label: card.label, state: card.state, detail: redactDiagnosticText(card.detail) })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `skai-diagnostics-${new Date().toISOString().replace(/[.:]/g, "-")}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setNotice("Redacted diagnostics report downloaded. It contains check results only; no prompts or credentials.");
  };

  return <section className="diagnostics-panel" aria-labelledby="diagnostics-panel-title">
    <div className="diagnostics-panel-heading">
      <div><p className="section-kicker">DEVELOPER DIAGNOSTICS</p><h3 id="diagnostics-panel-title">Local health snapshot</h3><p>Run a read-only check across the bridge, model, voice, image, and capacity runtimes. Nothing is uploaded.</p></div>
      <StatusBadge tone={snapshot ? (snapshot.cards.some((card) => card.state === "error") ? "warning" : "success") : "neutral"}>{summary}</StatusBadge>
    </div>
    <details className="diagnostics-build-evidence">
      <summary>View build evidence</summary>
      <p>This renderer declares a version. Different builds can declare the same version, and local health checks cannot tell them apart.</p>
      <dl>
        <div><dt>Renderer version</dt><dd><code>{rendererPackageVersion}</code></dd></div>
        <div><dt>Source commit</dt><dd>Unknown</dd></div>
        <div><dt>Package identity</dt><dd>Unknown</dd></div>
        <div><dt>Installed build</dt><dd>Not verified</dd></div>
      </dl>
    </details>
    <div className="diagnostics-panel-actions"><Button variant="secondary" type="button" disabled={busy} onClick={() => void refresh()}>{busy ? "Checking locally…" : "Refresh checks"}</Button><Button variant="ghost" type="button" disabled={!snapshot} onClick={() => void copySummary()}>Copy summary</Button><Button variant="ghost" type="button" disabled={!snapshot} onClick={downloadReport}>Download report</Button>{snapshot && <span className="settings-help" data-diagnostics-report-id={snapshot.reportId}>Captured {new Date(snapshot.capturedAt).toLocaleTimeString()} · Report {snapshot.reportId.slice(0, 8)}</span>}</div>
    {snapshot && <div className="diagnostics-card-grid" aria-label="Local diagnostic checks">{snapshot.cards.map((card) => {
      const fix = card.state !== "ready" ? fixDestinations[card.id] : undefined;
      return <article className={`diagnostics-card is-${card.state}`} key={card.id}><div className="diagnostics-card-copy"><strong>{card.label}</strong><small>{card.detail}</small></div><div className="diagnostics-card-actions"><StatusBadge tone={tone(card.state)}>{stateLabel(card.state)}</StatusBadge>{fix && onNavigate ? <Button variant="primary" type="button" title={`Fix ${card.label}`} aria-label={`Fix ${card.label}`} onClick={() => onNavigate(fix.route)}>{fix.label}</Button> : card.state !== "ready" ? <Button variant="ghost" type="button" title={`Retry ${card.label} check`} aria-label={`Retry ${card.label} check`} onClick={() => void refresh()}>Retry</Button> : null}</div></article>;
    })}</div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="settings-help" role="status">{notice}</p>}
  </section>;
}
