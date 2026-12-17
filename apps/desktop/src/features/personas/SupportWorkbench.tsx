import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AgentResponse } from "../../../shared/contracts";
import { Button, StatusBadge } from "../../components/ui/Primitives";
import { NavIcon } from "../../components/ui/NavIcon";
import { SupportVoiceCallSurface } from "./SupportVoiceCallSurface";
import { SUPPORT_SHORTCUT_KEY } from "./supportVisibility";
import "./SupportWorkbench.css";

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
  sessionId?: string;
  settings: boolean;
  onSettingsChange: (open: boolean) => void;
  reminderVisible: boolean;
  onDismissReminder: () => void;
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

function readPin() {
  try { return localStorage.getItem(SUPPORT_SHORTCUT_KEY) === "1"; } catch { return false; }
}

export function SupportWorkbench(props: Props) {
  const { enabled, status, busy, localReady, currentModel, error, expired, session, sessionId,
    settings, onSettingsChange, reminderVisible, onDismissReminder, onEnable, onRecheck, onBegin, onRemove, onModels, onDiscard, threads, onResume, request } = props;
  const [showVoiceSetup, setShowVoiceSetup] = useState(false);
  const [pin, setPin] = useState(readPin);
  const scope = useRef<HTMLElement>(null);
  const previousWarningFocus = useRef<HTMLElement | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const settingsTitle = useRef<HTMLHeadingElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLDivElement>(null);
  const focusContinue = useRef(false);
  const focusSettingsButton = useRef(false);

  useEffect(() => {
    const before = document.activeElement;
    const frame = window.requestAnimationFrame(() => {
      const current = document.activeElement;
      // The deferred route focus must not pull a fast keyboard user out of
      // the composer (or an intentional focus move inside this workspace).
      if (!settings && !focusSettingsButton.current && current && scope.current?.contains(current)
        && (current !== before || current instanceof HTMLTextAreaElement)) return;
      const target = settings ? settingsTitle.current : focusSettingsButton.current ? settingsButton.current : title.current;
      focusSettingsButton.current = false;
      target?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [settings, sessionId]);
  useEffect(() => {
    if (enabled && focusContinue.current) {
      focusContinue.current = false;
      (continueRef.current?.querySelector("button") ?? title.current)?.focus();
    }
    if (!enabled || !settings) setShowVoiceSetup(false);
  }, [enabled, settings]);
  useEffect(() => {
    const refresh = () => setPin(readPin());
    window.addEventListener("skai:support-visibility", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("skai:support-visibility", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  useEffect(() => {
    const focused = document.activeElement;
    previousWarningFocus.current = reminderVisible && !settings && focused instanceof HTMLElement && scope.current?.contains(focused) ? focused : null;
  }, [reminderVisible, settings, sessionId]);
  const dismissReminder = () => {
    const previous = previousWarningFocus.current;
    onDismissReminder();
    if (previous?.isConnected) previous.focus({ preventScroll: true });
  };
  const toggleShortcut = (value: boolean) => {
    setPin(value);
    try { localStorage.setItem(SUPPORT_SHORTCUT_KEY, value ? "1" : "0"); } catch { /* Preference unavailable. */ }
    window.dispatchEvent(new Event("skai:support-visibility"));
  };
  const closeSettings = () => {
    focusSettingsButton.current = true;
    onSettingsChange(false);
  };

  return <section ref={scope} className="app-content feature-page support-workbench" aria-labelledby="skai-support-title"
    onKeyDown={event => {
      if (settings && event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault(); event.stopPropagation(); closeSettings();
      }
    }}>
    <div className="support-workbench-inner">
      <header className="support-top">
        <span className="support-emblem" aria-hidden="true"><NavIcon name="chat" /></span>
        <div className="support-top-title"><h1 id="skai-support-title" tabIndex={-1} ref={title}>Skai Support</h1><p>Private space for reflection</p></div>
        <StatusBadge tone={enabled ? "success" : "neutral"}>{enabled ? "On this device" : "Optional"}</StatusBadge>
        <button type="button" className="ui-button ui-button-ghost support-settings-trigger" ref={settingsButton}
          aria-expanded={settings} aria-controls="skai-support-preferences" onClick={() => settings ? closeSettings() : onSettingsChange(true)}>
          <NavIcon name="settings" />Support settings
        </button>
      </header>
      {error && <p className="form-error" role="alert">{error}</p>}
      <section id="skai-support-preferences" className="support-settings" aria-labelledby="support-settings-title" hidden={!settings}>
        {settings && <>
          <header><div><p className="section-kicker">ONLY FOR SKAI SUPPORT</p><h2 id="support-settings-title" tabIndex={-1} ref={settingsTitle}>Support settings</h2>
            <p>These controls are separate from Persona Workshop and your regular chats.</p></div>
            <Button variant="ghost" type="button" onClick={closeSettings}>Back to Support</Button></header>
          <div className="support-setting-row"><div><h3>Local model</h3><p>{currentModel ?? "No verified local model selected. No cloud fallback."}</p></div>
            <Button variant="secondary" type="button" onClick={onModels}>Choose a local model</Button></div>
          <div className="support-setting-row"><div><h3>Session privacy</h3><p>Messages, drafts, and reflection entries stay in memory while Skai is open. Nothing is saved to Chat history or exports.</p></div></div>
          {enabled && <div className="support-setting-row"><div><h3>Skai Tray shortcut</h3><p>More always lists Support, even if the shortcut is hidden.</p></div>
            <label className="support-pin"><input type="checkbox" checked={pin} onChange={(event) => toggleShortcut(event.target.checked)} />Show in Skai Tray</label></div>}
          <div className="support-setting-row"><div><h3>AI reminder</h3><p>Support is not qualified to provide therapy. A reminder appears every 30 minutes while you’re in an active Support conversation.</p></div></div>
          {enabled && localReady && <div className="support-settings-voice">
            <div className="support-setting-row"><div><h3>Local voice setup</h3><p>Readiness check only. Calling requires verified on-device speech and is not guaranteed.</p></div>
              <Button type="button" variant="secondary" onClick={() => setShowVoiceSetup((visible) => !visible)} aria-expanded={showVoiceSetup}>{showVoiceSetup ? "Hide local voice setup" : "Check local voice setup"}</Button></div>
            {showVoiceSetup && <SupportVoiceCallSurface request={request} />}
          </div>}
          {enabled && <div className="support-setting-row"><div><h3>Remove Support</h3><p>Discards open Support sessions, and removes the optional Tray shortcut. Other workspaces are unchanged.</p></div>
            <Button type="button" variant="danger" disabled={busy} onClick={onRemove}>Remove Skai Support</Button></div>}
        </>}
      </section>
      {!settings && (session ? <>
        <div className="support-session-note"><span>AI, not a therapist or clinician. This session is not saved.</span>{onDiscard && <Button type="button" variant="ghost" disabled={busy} onClick={onDiscard}>Discard session</Button>}</div>
        {reminderVisible && <div className="support-reminder">
          <p role="alert"><strong>30-minute reminder</strong> Skai Support is an AI and is not qualified to provide therapy.</p>
          <Button type="button" variant="ghost" onClick={dismissReminder}>Dismiss reminder</Button>
        </div>}
        {session}
      </> : <div className="support-home">
        {expired && <p className="support-inline-note" role="status">That session is no longer here. Support sessions are not restored from your chat history.</p>}
        <section className="support-start" aria-labelledby="support-start-title">
          <div>
            <p className="section-kicker">LOCAL · OPTIONAL · NOT CLINICAL CARE</p>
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
      </div>)}
    </div>
  </section>;
}
