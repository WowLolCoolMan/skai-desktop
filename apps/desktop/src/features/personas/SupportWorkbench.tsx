import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AgentResponse } from "../../../shared/contracts";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import { SupportVoiceCallSurface } from "./SupportVoiceCallSurface";
import "./SupportWorkbench.css";

import { SUPPORT_SHORTCUT_KEY } from "./supportVisibility";
type SupportStatus = "checking" | "unknown" | "available" | "not-added";
type Props = {
  enabled: boolean;
  status: SupportStatus;
  busy: boolean;
  localReady: boolean;
  currentModel: string | null;
  error?: string | null;
  expired: boolean;
  session?: ReactNode;
  onEnable: () => void;
  onRecheck: () => void;
  onBegin: () => void;
  onRemove: () => void;
  onModels: () => void;
  onDiscard?: () => void;
  threads: { id: string; label: string }[];
  onResume: (id: string) => void;
  request: (method: string, params?: Record<string, unknown>) => Promise<AgentResponse>;
};

export function SupportWorkbench(props: Props) {
  const { enabled, status, busy, localReady, currentModel, error, expired, session, onEnable, onRecheck, onBegin, onRemove, onModels, onDiscard, threads, onResume, request } = props;
  const [showVoiceSetup, setShowVoiceSetup] = useState(false);
  const [pin, setPin] = useState(() => { try { return localStorage.getItem(SUPPORT_SHORTCUT_KEY) === "1"; } catch { return false; } });
  const title = useRef<HTMLHeadingElement>(null);
  const continueRef = useRef<HTMLDivElement>(null);
  const focusContinue = useRef(false);
  const hasSession = Boolean(session);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    setShowVoiceSetup(false);
  }, [hasSession]);
  useEffect(() => {
    if (enabled && focusContinue.current) {
      focusContinue.current = false;
      (continueRef.current?.querySelector("button") ?? title.current)?.focus();
    }
    if (!enabled) setShowVoiceSetup(false);
  }, [enabled]);
  const toggleShortcut = (value: boolean) => {
    setPin(value);
    try { localStorage.setItem(SUPPORT_SHORTCUT_KEY, value ? "1" : "0"); } catch { /* preference unavailable */ }
    window.dispatchEvent(new Event("skai:support-visibility"));
  };
  return <main className="app-content feature-page support-workbench" aria-labelledby="skai-support-title">
    <div className="support-workbench-inner">
      <header className="support-top">
        <span className="support-emblem"><NavIcon name="chat" /></span>
        <div><h1 id="skai-support-title" tabIndex={-1} ref={title}>Skai Support</h1><p>Private space for reflection</p></div>
        <StatusBadge tone={enabled ? "success" : "neutral"}>{enabled ? "On this device" : "Optional"}</StatusBadge>
      </header>
      {hasSession ? <>
        <div className="support-session-note"><span>Not a therapist or clinician. This session is not saved.</span>{onDiscard && <Button type="button" variant="ghost" disabled={busy} onClick={onDiscard}>Discard session</Button>}</div>
        {session}
      </> : <div className="support-home">
        {expired && <p className="support-inline-note" role="status">That session is no longer here. Support sessions are not restored from your chat history.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <section className="support-start" aria-labelledby="support-start-title">
          <div>
            <h2 id="support-start-title">{enabled ? "Start a private session" : "Make space to think"}</h2>
            <p>{enabled ? "Talk through what’s on your mind using a local model. This is an AI, not a therapist or clinician." : "An optional space to write things down and think them through with a local AI. Skai Support is not a therapist or clinician."}</p>
            {enabled && <p role="status" className="support-model-status">{localReady ? <>Selected local model <strong>{currentModel}</strong></> : "Choose a local model to start. Support will not fall back to the cloud."}</p>}
          </div>
          <div className="support-start-actions" ref={continueRef}>
            {enabled ? localReady ? <Button type="button" variant="primary" onClick={onBegin}><NavIcon name="plus" />New session</Button> : <Button type="button" variant="primary" onClick={onModels}>Choose a local model</Button>
              : status === "unknown" ? <Button type="button" onClick={onRecheck}>Check availability</Button>
              : <Button type="button" variant="primary" disabled={busy || status === "checking"} onClick={() => { focusContinue.current = true; onEnable(); }}>{busy ? "Enabling…" : status === "checking" ? "Checking availability…" : "Enable Support"}</Button>}
          </div>
        </section>
        <section className="support-boundaries" aria-label="Privacy and controls">
          <div><strong>Local model only</strong><span>No cloud fallback, project tools or web search.</span></div>
          <div><strong>No saved history</strong><span>Messages and reflections stay in memory. They are not added to Chat history or exports.</span></div>
        </section>
        {enabled && threads.length > 0 && <section className="support-session-list" aria-labelledby="support-sessions-title">
          <h2 id="support-sessions-title">Open in this workspace</h2>
          {threads.map((thread) => <Button key={thread.id} type="button" variant="secondary" onClick={() => onResume(thread.id)}>{thread.label}<NavIcon name="arrow-right" /></Button>)}
        </section>}
        {enabled && <details className="support-preferences">
          <summary>Support settings</summary>
          <div className="support-preferences-body">
            <label><input type="checkbox" checked={pin} onChange={(event) => toggleShortcut(event.target.checked)} />Show in Skai Tray</label>
            {localReady && <><Button type="button" variant="secondary" onClick={() => setShowVoiceSetup((visible) => !visible)} aria-expanded={showVoiceSetup}>{showVoiceSetup ? "Hide local voice setup" : "Check local voice setup"}</Button>{showVoiceSetup && <SupportVoiceCallSurface request={request} />}</>}
            <Button type="button" variant="ghost" disabled={busy} onClick={onRemove}>Remove Skai Support</Button>
          </div>
        </details>}
      </div>}
    </div>
  </main>;
}
