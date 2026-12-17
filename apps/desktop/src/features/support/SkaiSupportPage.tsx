import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AgentResponse } from "../../../shared/contracts";
import { navigateSupportSession, routeFromLocation, SKAI_SUPPORT_ID, supportSessionId } from "../../app/navigation";
import type { Model } from "../../app/types";
import { Button, Card, EmptyState } from "../../components/ui/Primitives";
import { isLocalEndpoint } from "../../services/localOnly";
import { SupportWorkbench } from "../personas/SupportWorkbench";
import { SupportReflectionTimeline, type SupportReflectionMemoryStatus } from "../personas/SupportReflectionTimeline";
import { SUPPORT_ENABLED_KEY, SUPPORT_SHORTCUT_KEY } from "../personas/supportVisibility";
import type { SupportModelRoute, SupportSessionStore, SupportTurn } from "./supportSessionStore";
import supportOfflineSources from "../../../../../supportOfflineSources.json";

type Status = "checking" | "unknown" | "available" | "not-added";
const supportDirectSources = supportOfflineSources.filter(source => source.url)
  .map(({ id, title, publisher }) => ({ id, title, publisher }));
const localProviders = new Set(["ollama", "lm studio", "local api", "local", "llama.cpp"]);
const normalizeProvider = (provider: string) => provider.trim().toLowerCase();
const normalizeEndpoint = (endpoint: string) => endpoint.trim().replace(/\/$/, "");

function sameRoute(a: SupportModelRoute, b: SupportModelRoute) {
  return a.model === b.model && normalizeProvider(a.provider) === normalizeProvider(b.provider)
    && normalizeEndpoint(a.endpoint) === normalizeEndpoint(b.endpoint);
}

function isDiscoveredLocalRoute(route: SupportModelRoute, models: Model[]) {
  if (!route.model.trim() || !localProviders.has(normalizeProvider(route.provider)) || !isLocalEndpoint(route.endpoint)) return false;
  const parsed = new URL(route.endpoint);
  if (parsed.username || parsed.password) return false;
  return models.some(item => item.model === route.model && item.provider && item.endpoint &&
    sameRoute({ model: item.model, provider: item.provider, endpoint: item.endpoint }, route));
}

function optedIn() {
  try { return localStorage.getItem(SUPPORT_ENABLED_KEY) === "1"; } catch { return false; }
}

function SupportCitations({ ids }: { ids: string[] }) {
  const cited = supportDirectSources.filter(source => ids.includes(source.id));
  if (!cited.length) return null;
  // References are reading context, not a browser action. Exposing a native
  // link would give it alternate open gestures outside any React click gate.
  return <details data-support-references>
    <summary>Reviewed sources ({cited.length})</summary>
    <ul aria-label="Reviewed references">{cited.map(source => <li key={source.id}>
      <span>{source.title}</span> · {source.publisher}
    </li>)}</ul>
    <small>References are shown as text. Skai Support does not open websites.</small>
  </details>;
}

type Props = SupportModelRoute & {
  models: Model[];
  store: SupportSessionStore;
  foreground: boolean;
  onModels: () => void;
};

export function SkaiSupportPage({ models, endpoint, model, provider, store, foreground, onModels }: Props) {
  const { sessions, pending, reminderVisible, optIn, action } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [sessionId, setSessionId] = useState(supportSessionId);
  const [status, setStatus] = useState<Status>("checking");
  const [savedOptIn] = useState(optedIn);
  const enabled = optIn ?? savedOptIn;
  const working = action !== null;
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [notesStatus, setNotesStatus] = useState<SupportReflectionMemoryStatus>("checking");
  const [includeReflectionsFor, setIncludeReflectionsFor] = useState<string | null>(null);
  const [reflectionRequest, setReflectionRequest] = useState<{ id: string; view: "timeline" | "insights" }>();
  const statusEpoch = useRef(0);
  const composer = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const keepAtBottom = useRef(true);
  const selected = { model, endpoint, provider };
  const localReady = isDiscoveredLocalRoute(selected, models);
  const available = enabled && status === "available";
  const session = available ? sessions.find(item => item.id === sessionId) : undefined;
  const sessionRouteReady = Boolean(session && localReady && sameRoute(session.route, selected));
  const replyInFlight = session && pending?.id === session.id ? pending : null;
  const visibleTurns = session ? replyInFlight ? [...session.messages, replyInFlight.preview] : session.messages : [];

  const request = useCallback((method: string, params?: Record<string, unknown>): Promise<AgentResponse> => window.skaiAgent?.request(method, params) ?? Promise.resolve({
    v: 1, id: SKAI_SUPPORT_ID, ok: false, error: { code: "BRIDGE_UNAVAILABLE", message: "The local agent bridge is unavailable." },
  }), []);
  const refresh = useCallback(async () => {
    const epoch = ++statusEpoch.current;
    setStatus("checking");
    try {
      const response = await request("support.persona.status");
      const result = response.result as { installed?: boolean; localOnly?: boolean; persona?: { id?: string } } | null;
      const next = response.ok && result?.localOnly === true
        ? result.installed === false ? "not-added" : result.installed === true && (!result.persona || result.persona.id === SKAI_SUPPORT_ID) ? "available" : "unknown"
        : "unknown";
      if (epoch === statusEpoch.current) setStatus(next);
      return next;
    } catch {
      if (epoch === statusEpoch.current) setStatus("unknown");
      return "unknown";
    }
  }, [request]);

  useEffect(() => {
    void refresh();
    const updateRoute = () => {
      if (routeFromLocation() !== "skai-support") return;
      setSessionId(supportSessionId());
      setSettings(false);
    };
    const syncOptIn = (event: StorageEvent) => {
      if (event.key !== SUPPORT_ENABLED_KEY && event.key !== null) return;
      const next = optedIn();
      store.setOptIn(next);
      if (!next) store.clear();
      void refresh();
    };
    window.addEventListener("popstate", updateRoute);
    window.addEventListener("storage", syncOptIn);
    return () => {
      statusEpoch.current++;
      window.removeEventListener("popstate", updateRoute);
      window.removeEventListener("storage", syncOptIn);
    };
  }, [refresh, store]);

  useEffect(() => {
    setIncludeReflectionsFor(null);
    setReflectionRequest(undefined);
    keepAtBottom.current = true;
  }, [sessionId]);
  useEffect(() => {
    if (!session) return;
    let current = true;
    setNotesStatus("checking");
    void request("support.notes.status").then(response => {
      if (!current) return;
      const result = response.result as { available?: boolean; localOnly?: boolean } | undefined;
      setNotesStatus(response.ok && result?.localOnly === true && result.available === false ? "unavailable" : "unverified");
    }).catch(() => { if (current) setNotesStatus("unverified"); });
    return () => { current = false; };
  }, [session?.id, request]);

  useEffect(() => {
    function update() {
      store.reminder.setActive(Boolean(session) && !settings && foreground && routeFromLocation() === "skai-support"
        && document.visibilityState === "visible" && document.hasFocus());
    }
    update();
    window.addEventListener("focus", update);
    const pause = () => store.reminder.setActive(false);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", update);
    return () => {
      store.reminder.setActive(false);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", update);
    };
  }, [foreground, session?.id, settings, store]);
  useEffect(() => {
    if (transcript.current && keepAtBottom.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [sessionId, visibleTurns.length, replyInFlight, settings]);

  const enable = async () => {
    if ((status !== "available" && status !== "not-added") || !store.startAction("enable")) return;
    setError(null);
    try {
      const current = await refresh();
      if (current === "unknown") throw new Error("Skai couldn’t verify Support. Check availability and try again.");
      if (current === "not-added") {
        const response = await request("support.persona.install");
        if (!response.ok) throw new Error("Skai Support could not be enabled. Check availability and try again.");
        if (await refresh() !== "available") throw new Error("Skai couldn’t verify Support after enabling it. Check availability and try again.");
      }
      store.setOptIn(true);
      try { localStorage.setItem(SUPPORT_ENABLED_KEY, "1"); } catch { /* Opt-in lasts only in this workspace without storage. */ }
      window.dispatchEvent(new Event("skai:support-visibility"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Skai Support could not be enabled.");
    } finally { store.endAction(); }
  };

  const remove = async () => {
    if (store.getSnapshot().action || !window.confirm("Remove Skai Support? Its open sessions and reflections will be discarded.") || !store.startAction("remove")) return;
    setError(null);
    try {
      const response = await request("support.persona.remove");
      const receipt = response.result as { installed?: boolean; localOnly?: boolean } | undefined;
      if (!response.ok || receipt?.installed !== false || receipt.localOnly !== true) throw new Error("Skai Support could not be removed. Check availability and try again.");
      statusEpoch.current++;
      store.clear();
      setIncludeReflectionsFor(null); setReflectionRequest(undefined);
      store.setOptIn(false); setStatus("not-added");
      try { localStorage.removeItem(SUPPORT_ENABLED_KEY); localStorage.removeItem(SUPPORT_SHORTCUT_KEY); } catch { /* Removed from this view. */ }
      window.dispatchEvent(new Event("skai:support-visibility"));
      if (routeFromLocation() === "skai-support") navigateSupportSession(null, true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Skai Support could not be removed.");
    } finally { store.endAction(); }
  };

  const newSession = () => {
    if (!available || !localReady || store.getSnapshot().action || routeFromLocation() !== "skai-support") return;
    const id = "support-thread-" + (window.crypto?.randomUUID?.() ?? Date.now() + "-" + Math.random().toString(16).slice(2));
    store.add(id, selected);
    navigateSupportSession(id);
  };

  const send = async () => {
    if (!session || !sessionRouteReady || store.getSnapshot().action || routeFromLocation() !== "skai-support" || supportSessionId() !== session.id) return;
    const live = store.getSnapshot().sessions.find(item => item.id === session.id);
    const text = live?.draft.trim();
    if (!live || !text || store.getSnapshot().pending) return;
    const command = text.toLowerCase().replace(/’/g, "'").replace(/[?!.]+$/, "");
    const view = command === "what do you think you know about me" ? "insights" : command === "let's make a timeline" ? "timeline" : null;
    if (view) {
      setReflectionRequest({ id: live.id, view });
      store.setDraft(live.id, "");
      store.setError(live.id, null);
      return;
    }
    const token = store.beginReply(live.id);
    if (!token) return;
    // A reply that may repeat notes never enters future context automatically.
    const reflectionInputs = includeReflectionsFor === live.id ? live.reflections.slice(-8).map(({ kind, text }) => ({ kind, text })) : [];
    setIncludeReflectionsFor(null);
    const next: SupportTurn[] = [...live.messages, { role: "user", content: text }];
    const messages = next.filter(item => !item.usedReflections).map(({ role, content }) => ({ role, content }));
    try {
      const response = await request("chat.complete", {
        ...live.route, personaId: SKAI_SUPPORT_ID, responseMode: "think", messages,
        ...(reflectionInputs.length ? { supportReflections: reflectionInputs } : {}),
      });
      const result = response.result as { content?: unknown; sourceIds?: unknown } | null;
      if (!response.ok || typeof result?.content !== "string" || !result.content.trim()) throw new Error("The selected local model couldn’t reply. Your draft is here when you’re ready to try again.");
      const sourceIds = Array.isArray(result.sourceIds) ? result.sourceIds.filter((id): id is string => typeof id === "string") : [];
      store.finishReply(token, { messages: [...next, { role: "assistant", content: result.content, sourceIds, ...(reflectionInputs.length ? { usedReflections: true } : {}) }] });
    } catch {
      // Avoid presenting backend error text that could contain local details.
      store.finishReply(token, { error: "The selected local model couldn’t reply. Check the model and try again. No cloud model was used.", attemptedText: text });
    }
  };

  const sessionContent = session && <section className="support-conversation" aria-labelledby="support-session-title">
    <header className="support-session-heading">
      <div><p className="section-kicker">PRIVATE REFLECTION</p><h2 id="support-session-title">Reflection session</h2>
        <p>Local model: <strong>{session.route.model}</strong> · {session.route.provider}</p></div>
      <div><Button type="button" variant="secondary" disabled={!localReady || working} onClick={newSession}>New session</Button>
        <Button type="button" variant="ghost" onClick={() => navigateSupportSession(null)}>Support home</Button></div>
    </header>
    <Card className="support-transcript">
      <div ref={transcript} className="support-transcript-scroll" role="log" aria-label="Private reflection conversation" tabIndex={0} onScroll={event => {
        const body = event.currentTarget;
        keepAtBottom.current = body.scrollHeight - body.scrollTop - body.clientHeight < 42;
      }}>
        {visibleTurns.length ? visibleTurns.map((item, index) => <article className={"support-message is-" + item.role} key={index}>
          <strong>{item.role === "user" ? "You" : "Skai Support · AI"}</strong><p>{item.content}</p>
          {item.role === "assistant" && item.sourceIds && <SupportCitations ids={item.sourceIds} />}
        </article>) : <EmptyState title="What’s on your mind?" description="Start wherever it feels comfortable. You decide what to share." />}
      </div>
      {replyInFlight && <p className="support-reply-status" role="status">Your local model is replying…</p>}
    </Card>
    {!sessionRouteReady && <div className="support-route-notice"><p role="status">This session is bound to its original local model and endpoint. Select them again to keep writing, or start a new session with a different verified local model.</p><Button variant="secondary" type="button" onClick={onModels}>Choose a local model</Button></div>}
    {session.error && <p className="form-error" role="alert">{session.error}</p>}
    <form className="support-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
      <label htmlFor="skai-support-message">Message Skai Support</label>
      <div><textarea ref={composer} id="skai-support-message" rows={2} value={session.draft} onChange={event => store.setDraft(session.id, event.target.value)}
        placeholder="Write what you want to talk through…" aria-describedby="support-composer-note"
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        <Button type="submit" disabled={!!pending || working || !sessionRouteReady || !session.draft.trim()}>Send</Button></div>
      <small id="support-composer-note">Session only. Shift+Enter for a new line.</small>
    </form>
    {includeReflectionsFor === session.id && <p className="settings-help" role="status">Reflection entries are included in your next reply only.</p>}
    <SupportReflectionTimeline key={session.id} events={session.reflections} memoryStatus={notesStatus}
      onChange={entries => { store.setReflections(session.id, entries); if (!entries.length) setIncludeReflectionsFor(null); }}
      openRequest={reflectionRequest?.id === session.id ? { view: reflectionRequest.view } : undefined}
      useNextReply={includeReflectionsFor === session.id}
      onUseNextReply={enabledNext => setIncludeReflectionsFor(enabledNext ? session.id : null)} compact />
  </section>;

  return <SupportWorkbench enabled={available} status={status} busy={working} localReady={localReady} currentModel={localReady ? model : null}
    error={error} expired={!!sessionId && status !== "checking" && !session} session={sessionContent} sessionId={session?.id}
    settings={settings} onSettingsChange={setSettings} reminderVisible={reminderVisible} onDismissReminder={() => {
      store.reminder.dismiss();
      composer.current?.focus({ preventScroll: true });
    }}
    onEnable={() => void enable()} onRecheck={() => { setError(null); void refresh(); }} onBegin={newSession} onRemove={() => void remove()}
    onDiscard={session ? () => {
      if (!window.confirm("Discard this Support session? Its messages and reflections cannot be recovered.")) return;
      store.discard(session.id); navigateSupportSession(null, true);
    } : undefined}
    onModels={onModels} threads={sessions.map((item, index) => ({ id: item.id, label: "Session " + (sessions.length - index) }))}
    onResume={navigateSupportSession} request={request} />;
}
