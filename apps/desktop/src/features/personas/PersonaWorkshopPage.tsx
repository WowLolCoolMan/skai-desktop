import type { Model } from "../../app/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AgentResponse, DesktopConversation, DesktopPersona, DesktopPersonaSource } from "../../../shared/contracts";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "../../components/ui/Primitives";
import { navigate, navigatePersonaWorkshop, personaWorkshopLocation, type PersonaWorkshopPage as WorkshopPage } from "../../app/navigation";
import { voiceProfiles, speakNativeResponse, waitForLocalSpeechToFinish, selectedVoiceSettings } from "../../services/nativeTts";
import { isLocalEndpoint } from "../../services/localOnly";
import { PersonasPage } from "./PersonasPage";
import { SupportWorkbench } from "./SupportWorkbench";
import { SUPPORT_ENABLED_KEY, SUPPORT_SHORTCUT_KEY } from "./supportVisibility";
import { SupportReflectionTimeline, type SupportReflectionMemoryStatus } from "./SupportReflectionTimeline";
import type { SupportReflection } from "../../../../../supportReflectionModel";
import supportOfflineSources from "../../../../../supportOfflineSources.json";

type SupportTurnMetadata = { sourceIds?: string[]; usedReflections?: true };
type ThreadMessage = { role: "user" | "assistant"; content: string } & SupportTurnMetadata;
type WorkshopThread = Omit<DesktopConversation, "messages"> & { messages: Array<DesktopConversation["messages"][number] & SupportTurnMetadata> };
type GroupResult = { turns?: Array<{ personaId: string; personaName: string; content: string }>; researchFindings?: Array<{ title: string; url: string; excerpt: string }> };
const DEFAULT_OLLAMA_ENDPOINT = "http://127.0.0.1:11434/v1";
const PERSONA_LIBRARY_SELECTION_KEY = "skai.persona.librarySelection";
const LOCAL_SUPPORT_PERSONA_ID = "skai-local-support";
const supportDirectSources = supportOfflineSources.filter((source) => source.url);

function SupportCitations({ ids }: { ids: string[] }) {
  const cited = supportDirectSources.filter((source) => ids.includes(source.id));
  if (!cited.length) return null;
  return <details>
    <summary>Reviewed sources ({cited.length})</summary>
    <ul>{cited.map((source) => <li key={source.id}>
      <a href={source.url} target="_blank" rel="noreferrer" onClick={(event) => {
        if (!window.confirm("Open this reviewed source in your browser?")) event.preventDefault();
      }}>{source.title}</a> · {source.publisher}
    </li>)}</ul>
  </details>;
}

function isLocalSupportProvider(value: string) {
  return ["ollama", "lm studio", "local api", "local", "llama.cpp"].includes(value.trim().toLocaleLowerCase());
}

function isModelConnectionFailure(response: AgentResponse) {
  return !response.ok && /ECONNREFUSED|actively refused|connection refused|failed to fetch|fetch failed/i.test(response.error?.message ?? "");
}

export function PersonaWorkshopPage({ personas: initialPersonas, models = [], endpoint, model, provider }: { personas: DesktopPersona[]; models?: Model[]; endpoint: string; model: string; provider: string }) {
  const [personas, setPersonas] = useState(initialPersonas);
  const [personasLoading, setPersonasLoading] = useState(true);
  const [duplicatingPersonaId, setDuplicatingPersonaId] = useState<string | null>(null);
  const [location, setLocation] = useState(personaWorkshopLocation);
  const [selectedLibraryPersonaId, setSelectedLibraryPersonaId] = useState<string | null>(() => {
    try { return localStorage.getItem(PERSONA_LIBRARY_SELECTION_KEY); }
    catch { return null; }
  });
  const [threads, setThreads] = useState<WorkshopThread[]>([]);
  const [reflectionsByThread, setReflectionsByThread] = useState<Record<string, SupportReflection[]>>({});
  const [reflectionMemoryStatus, setReflectionMemoryStatus] = useState<SupportReflectionMemoryStatus>("checking");
  const [includeReflectionsFor, setIncludeReflectionsFor] = useState<string | null>(null);
  const [reflectionRequest, setReflectionRequest] = useState<{ threadId: string; view: "timeline" | "insights" }>();
  const [threadLoading, setThreadLoading] = useState(true);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupName, setGroupName] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [research, setResearch] = useState(false);
  const [speakGroup, setSpeakGroup] = useState(false);
  const [findings, setFindings] = useState<GroupResult["researchFindings"]>([]);
  const [memory, setMemory] = useState<{ enabled: boolean; turns: Array<{ atUtc: string; role: string; content: string }> } | null>(null);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [moreResearchOpen, setMoreResearchOpen] = useState(false);
  const [moreResearchFocus, setMoreResearchFocus] = useState("");
  const [moreResearchSources, setMoreResearchSources] = useState<DesktopPersonaSource[]>([]);
  const [moreResearchBusy, setMoreResearchBusy] = useState(false);
  const [personaRetentionMinutes, setPersonaRetentionMinutes] = useState(60);
  const [retentionSaving, setRetentionSaving] = useState(false);
  const [retentionStatus, setRetentionStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sandboxPrompt, setSandboxPrompt] = useState("");
  const [sandboxReply, setSandboxReply] = useState("");
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [supportStatus, setSupportStatus] = useState<"checking" | "unknown" | "installed" | "not-installed">("checking");
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportEnabled, setSupportEnabled] = useState(() => { try { return localStorage.getItem(SUPPORT_ENABLED_KEY) === "1"; } catch { return false; } });
  const personasRequestRef = useRef(0);
  const threadsRequestRef = useRef(0);
  const supportDraftRevision = useRef(0);
  const supportRemovalEpoch = useRef(0);
  const request = useCallback((method: string, params?: Record<string, unknown>): Promise<AgentResponse> => window.skaiAgent?.request(method, params) ?? Promise.resolve({ v: 1, id: `persona-${method}`, ok: false, error: { code: "BRIDGE_UNAVAILABLE", message: "The Electron agent bridge is unavailable." } }), []);
  const supportPersona = personas.find((item) => item.id === LOCAL_SUPPORT_PERSONA_ID) ?? null;
  const supportAvailable = Boolean(supportPersona) && supportStatus === "installed";
  const groupPersonas = useMemo(() => personas.filter((item) => item.id !== LOCAL_SUPPORT_PERSONA_ID), [personas]);
  const inSupport = location.page === "support";
  // The default model name can exist before any local models are installed.
  // Require discovery evidence from this exact provider and address.
  const supportIsLocalReady = Boolean(model.trim()) && isLocalEndpoint(endpoint) && isLocalSupportProvider(provider)
    && models.some((item) => item.model === model && item.provider?.trim().toLowerCase() === provider.trim().toLowerCase()
      && item.endpoint?.trim().replace(/\/$/, "") === endpoint.trim().replace(/\/$/, ""));
  const refreshSupportStatus = useCallback(async () => {
    setSupportStatus("checking");
    try {
      const response = await request("support.persona.status");
      const result = response.result as { installed?: unknown; localOnly?: unknown } | null;
      setSupportStatus(response.ok && result?.localOnly === true && typeof result.installed === "boolean"
        ? result.installed ? "installed" : "not-installed"
        : "unknown");
    } catch {
      setSupportStatus("unknown");
    }
  }, [request]);
  const refreshPersonas = useCallback(async () => {
    const requestId = ++personasRequestRef.current;
    setPersonasLoading(true);
    try {
      const response = await request("persona.list");
      if (requestId !== personasRequestRef.current) return;
      if (response.ok) setPersonas((response.result as { personas?: DesktopPersona[] }).personas ?? []);
      else setError(response.error?.message ?? "Personas could not be refreshed.");
    } catch (reason) {
      if (requestId !== personasRequestRef.current) return;
      setError(reason instanceof Error ? reason.message : "Personas could not be refreshed.");
    } finally {
      if (requestId === personasRequestRef.current) setPersonasLoading(false);
    }
  }, [request]);
  const persona = personas.find((item) => item.id === location.personaId) ?? null;
  const libraryPersona = groupPersonas.find((item) => item.id === selectedLibraryPersonaId) ?? groupPersonas[0] ?? null;
  useEffect(() => {
    if (groupPersonas.length === 0) return;
    const routePersona = location.page === "library" ? location.personaId : null;
    const candidate = (routePersona && groupPersonas.some((item) => item.id === routePersona) ? routePersona : null)
      ?? (selectedLibraryPersonaId && groupPersonas.some((item) => item.id === selectedLibraryPersonaId) ? selectedLibraryPersonaId : null)
      ?? groupPersonas[0].id;
    if (candidate !== selectedLibraryPersonaId) setSelectedLibraryPersonaId(candidate);
    try { localStorage.setItem(PERSONA_LIBRARY_SELECTION_KEY, candidate); } catch { /* storage is best-effort */ }
  }, [location.page, location.personaId, groupPersonas, selectedLibraryPersonaId]);
  const selectLibraryPersona = (personaId: string) => {
    setSelectedLibraryPersonaId(personaId);
    try { localStorage.setItem(PERSONA_LIBRARY_SELECTION_KEY, personaId); } catch { /* storage is best-effort */ }
  };
  const activeThread = threads.find((item) => item.id === location.conversationId && (
    inSupport ? supportEnabled && supportAvailable && item.personaId === LOCAL_SUPPORT_PERSONA_ID && item.id.startsWith("support-thread-") && !item.isPersonaGroup
      : item.personaId !== LOCAL_SUPPORT_PERSONA_ID && !item.id.startsWith("support-thread-")
  )) ?? null;
  // The Workshop route is explicitly scoped to a persona. Keep that identity as
  // a recovery path for older or partially migrated conversation records that
  // have lost their PersonaId metadata; group threads remain metadata-only.
  const activePersonaId = activeThread && !activeThread.isPersonaGroup
    ? activeThread.personaId ?? location.personaId
    : null;
  useEffect(() => {
    if (activePersonaId !== LOCAL_SUPPORT_PERSONA_ID) return;
    let active = true;
    setReflectionMemoryStatus("checking");
    void request("support.notes.status").then((response) => {
      if (!active) return;
      const status = response.result as { localOnly?: boolean; available?: boolean } | undefined;
      setReflectionMemoryStatus(response.ok && status?.localOnly === true && status.available === false
        ? "unavailable" : "unverified");
    }).catch(() => { if (active) setReflectionMemoryStatus("unverified"); });
    return () => { active = false; };
  }, [activePersonaId, request]);
  const messages: ThreadMessage[] = (activeThread?.messages ?? []).filter((item) => item.role === "user" || item.role === "assistant").map(({ role, content, sourceIds, usedReflections }) => ({ role: role as ThreadMessage["role"], content, sourceIds, usedReflections })).filter((item, index, all) => index === 0 || !(item.role === "user" && all[index - 1].role === "user" && item.content.trim() === all[index - 1].content.trim()));
  useEffect(() => {
    setDraft("");
    setFindings([]);
    setResearch(false);
    setSpeakGroup(false);
    setIncludeReflectionsFor(null);
    setReflectionRequest(undefined);
    setError(null);
  }, [location.conversationId, inSupport]);

  useEffect(() => {
    const update = () => setLocation(personaWorkshopLocation());
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  // Persona Workshop only exposes active threads. Archived conversations remain
  // recoverable through backup/export surfaces, but must not reappear in the
  // Workshop after a reload or inflate its conversation count.
  const loadThreads = useCallback(async (includeArchived = false) => {
    const requestId = ++threadsRequestRef.current;
    setThreadLoading(true);
    try {
      const response = await request("conversations.list", { scope: "persona", includeArchived });
      if (requestId !== threadsRequestRef.current) return;
      if (response.ok) {
        const persisted = (response.result as DesktopConversation[]) ?? [];
        // Support chats are intentionally transient until encrypted storage is ready.
        // Keep an in-memory thread visible during this session, but never rehydrate it
        // from the ordinary conversation store.
        setThreads((current) => [
          ...current.filter((item) => item.personaId === LOCAL_SUPPORT_PERSONA_ID && item.id.startsWith("support-thread-")),
          ...persisted.filter((item) => item.personaId !== LOCAL_SUPPORT_PERSONA_ID),
        ]);
        setThreadError(null);
      }
      else setThreadError(response.error?.message ?? "Persona conversations could not be loaded.");
    } catch (reason) {
      if (requestId !== threadsRequestRef.current) return;
      setThreadError(reason instanceof Error ? reason.message : "Persona conversations could not be loaded.");
    } finally {
      if (requestId === threadsRequestRef.current) setThreadLoading(false);
    }
  }, [request]);
  useEffect(() => { if (!inSupport) void loadThreads(); }, [inSupport, loadThreads]);
  useEffect(() => { void refreshPersonas(); }, [refreshPersonas]);
  useEffect(() => { void refreshSupportStatus(); }, [refreshSupportStatus]);
  useEffect(() => {
    let active = true;
    void request("settings.get").then((response) => {
      if (!active || !response.ok) return;
      const value = (response.result as { personaConversationRetentionMinutes?: number }).personaConversationRetentionMinutes;
      if ([15, 60, 240, 1440, 10080].includes(value ?? 60)) setPersonaRetentionMinutes(value ?? 60);
    });
    return () => { active = false; };
  }, [request]);

  const updatePersonaRetention = async (value: number) => {
    const previous = personaRetentionMinutes;
    setPersonaRetentionMinutes(value); setRetentionSaving(true); setRetentionStatus("");
    try {
      const settingsResponse = await request("settings.get");
      if (!settingsResponse.ok) throw new Error(settingsResponse.error?.message ?? "Current settings could not be read.");
      const settings = settingsResponse.result as { endpoint: string; model: string; provider: string };
      const response = await request("settings.save", { endpoint: settings.endpoint, model: settings.model, provider: settings.provider, personaConversationRetentionMinutes: value });
      if (!response.ok) throw new Error(response.error?.message ?? "Retention setting could not be saved.");
      setRetentionStatus("Saved locally");
    } catch (reason) {
      setPersonaRetentionMinutes(previous);
      setRetentionStatus(reason instanceof Error ? reason.message : "Retention setting could not be saved.");
    } finally { setRetentionSaving(false); }
  };
  useEffect(() => { if (location.page !== "chat") setError(null); }, [location.page]);

  useEffect(() => {
    if (location.page !== "memories" || !persona) return;
    let alive = true;
    setMemory(null);
    void request("persona.memory.list", { id: persona.id }).then((response) => {
      if (!alive) return;
      if (response.ok) setMemory(response.result as typeof memory);
      else setError(response.error?.message ?? "Persona memories could not be loaded.");
    }).catch(() => { if (alive) setError("Persona memories could not be loaded."); });
    return () => { alive = false; };
  }, [location.page, persona?.id, request]);

  const open = (page: WorkshopPage, personaId: string | null = null, conversationId: string | null = null) => navigatePersonaWorkshop(page, personaId, conversationId);
  const beginThread = async (personaIds: string[], group: boolean, selectedOverride?: DesktopPersona) => {
    const selected = selectedOverride && !group ? [selectedOverride] : (group ? groupPersonas : personas).filter((item) => personaIds.includes(item.id));
    if ((!group && selected.length !== 1) || (group && selected.length < 2)) {
      setError(group ? "One or more selected personas are no longer available. Refresh the library and choose them again." : "That persona is no longer available. Refresh the library and try again.");
      await refreshPersonas();
      return;
    }
    if (!group && selected[0].id !== LOCAL_SUPPORT_PERSONA_ID) selectLibraryPersona(selected[0].id);
    const title = group ? (groupName.trim() || selected.map((item) => item.name).join(" + ")) : `Chat with ${selected[0].name}`;
    if (!group && personaIds[0] === LOCAL_SUPPORT_PERSONA_ID) {
      if (!inSupport || !supportEnabled || !supportAvailable) return;
      if (!supportIsLocalReady) {
        setError("Skai Support needs a local Ollama or LM Studio model before it can start. Choose a local model first; it will never fall back to a cloud route.");
        return;
      }
      const id = `support-thread-${window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
      const createdThread: DesktopConversation = {
        id, title, mode: "ChatBot", responseMode: "think", model, modelProvider: provider,
        personaId: LOCAL_SUPPORT_PERSONA_ID, personaName: selected[0].name, personaIds: [], isPersonaGroup: false,
        messages: [], updatedAt: new Date().toISOString(), pinned: false, archived: false, tags: [],
      };
      setThreads((current) => [createdThread, ...current.filter((thread) => thread.id !== id)]);
      setError(null);
      open("support", LOCAL_SUPPORT_PERSONA_ID, id);
      return;
    }
    const response = await request("conversation.save", { title, mode: "ChatBot", responseMode: "think", model, modelProvider: provider, messages: [], ...(group ? { isPersonaGroup: true, personaIds } : { personaId: personaIds[0] }) });
    if (!response.ok) { setError(response.error?.message ?? "A persona thread could not be created."); return; }
    const saved = response.result as { id: string; updatedAt?: string };
    const id = saved.id;
    const createdThread: DesktopConversation = {
      id, title, mode: "ChatBot", responseMode: "think", model, modelProvider: provider,
      personaId: group ? null : personaIds[0], personaName: group ? "Persona group" : selected[0].name,
      personaIds: group ? [...personaIds] : [], isPersonaGroup: group, messages: [],
      updatedAt: saved.updatedAt ?? new Date().toISOString(), pinned: false, archived: false, tags: [],
    };
    setThreads((current) => [createdThread, ...current.filter((thread) => thread.id !== id)]);
    setError(null);
    open("chat", group ? null : personaIds[0], id);
    void loadThreads(false);
  };
  const enableSupport = () => {
    setSupportEnabled(true);
    try { localStorage.setItem(SUPPORT_ENABLED_KEY, "1"); } catch { /* in-memory opt-in only */ }
    window.dispatchEvent(new Event("skai:support-visibility"));
  };
  const installSupportPersona = async () => {
    if (supportBusy) return;
    if (supportAvailable) { enableSupport(); return; }
    setSupportBusy(true); setError(null);
    try {
      const response = await request("support.persona.install");
      if (!response.ok) throw new Error(response.error?.message ?? "Skai Support could not be installed.");
      const installedPersona = (response.result as { persona?: DesktopPersona }).persona;
      if (installedPersona) setPersonas((current) => current.some((item) => item.id === installedPersona.id) ? current.map((item) => item.id === installedPersona.id ? installedPersona : item) : [installedPersona, ...current]);
      await refreshPersonas();
      await refreshSupportStatus();
      enableSupport();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Skai Support could not be installed.");
    } finally { setSupportBusy(false); }
  };
  const removeSupportPersona = async () => {
    if (supportBusy || !window.confirm("Remove Skai Support? Its in-memory conversation will be cleared and it will stay removed after restart.")) return;
    supportRemovalEpoch.current += 1;
    if (activePersonaId === LOCAL_SUPPORT_PERSONA_ID) setDraft("");
    setSupportBusy(true); setError(null);
    try {
      const response = await request("support.persona.remove");
      if (!response.ok) throw new Error(response.error?.message ?? "Skai Support could not be removed.");
      setThreads((current) => current.filter((thread) => thread.personaId !== LOCAL_SUPPORT_PERSONA_ID));
      setReflectionsByThread({});
      setIncludeReflectionsFor(null);
      setReflectionRequest(undefined);
      setSupportStatus("not-installed");
      setSelectedLibraryPersonaId((current) => current === LOCAL_SUPPORT_PERSONA_ID ? null : current);
      setSupportEnabled(false);
      try { localStorage.removeItem(SUPPORT_ENABLED_KEY); localStorage.removeItem(SUPPORT_SHORTCUT_KEY); } catch { /* in-memory preference remains cleared */ }
      window.dispatchEvent(new Event("skai:support-visibility"));
      if (personaWorkshopLocation().personaId === LOCAL_SUPPORT_PERSONA_ID) open("support", LOCAL_SUPPORT_PERSONA_ID);
      await refreshPersonas();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Skai Support could not be removed.");
    } finally { setSupportBusy(false); }
  };
  const openExistingThread = (thread: DesktopConversation) => {
    if (thread.personaId === LOCAL_SUPPORT_PERSONA_ID) { open("support", LOCAL_SUPPORT_PERSONA_ID, thread.id); return; }
    if (!thread.isPersonaGroup && thread.personaId) selectLibraryPersona(thread.personaId);
    open("chat", thread.personaId ?? null, thread.id);
  };
  const removeThreadFromWorkshop = async (thread: DesktopConversation) => {
    if (!window.confirm("Remove this persona conversation?")) return;
    if (thread.personaId === LOCAL_SUPPORT_PERSONA_ID) {
      setThreads((current) => current.filter((item) => item.id !== thread.id));
      setReflectionsByThread((current) => {
        const next = { ...current };
        delete next[thread.id];
        return next;
      });
      supportRemovalEpoch.current += 1;
      setDraft("");
      open("support", LOCAL_SUPPORT_PERSONA_ID);
      return;
    }
    const response = await request("conversation.metadata.save", { id: thread.id, archived: true });
    if (response.ok) {
      void loadThreads(false);
      open("threads");
    } else setError(response.error?.message ?? "The conversation could not be archived.");
  };
  const saveMessages = async (id: string, title: string, next: ThreadMessage[], personaIds: string[], group: boolean) => {
    const response = await request("conversation.save", { id, title, mode: "ChatBot", responseMode: "think", model, modelProvider: provider, messages: next, ...(group ? { isPersonaGroup: true, personaIds } : { personaId: personaIds[0] }) });
    if (!response.ok) throw new Error(response.error?.message ?? "The persona conversation could not be saved.");
    await loadThreads(false);
  };
  const persistUserMessage = async (id: string, title: string, next: ThreadMessage[], personaIds: string[], group: boolean) => {
    const response = await request("conversation.save", { id, title, mode: "ChatBot", responseMode: "think", model, modelProvider: provider, messages: next, ...(group ? { isPersonaGroup: true, personaIds } : { personaId: personaIds[0] }) });
    if (!response.ok) throw new Error(response.error?.message ?? "The persona conversation could not be saved.");
  };
  const send = async () => {
    const text = draft.trim();
    if (!text || busy || !activeThread) return;
    const isGroup = Boolean(activeThread.isPersonaGroup);
    const isLocalSupport = !isGroup && activePersonaId === LOCAL_SUPPORT_PERSONA_ID;
    if (isLocalSupport && supportBusy) return;
    if (isLocalSupport) {
      const command = text.toLowerCase().replace(/’/g, "'").replace(/[?!.]+$/, "");
      const view = command === "what do you think you know about me" ? "insights"
        : command === "let's make a timeline" ? "timeline" : null;
      if (view) {
        setReflectionRequest({ threadId: activeThread.id, view });
        setDraft("");
        setError(null);
        return;
      }
    }
    const draftRevision = supportDraftRevision.current;
    const removalEpoch = supportRemovalEpoch.current;
    const personaIds = isGroup ? (activeThread.personaIds ?? []) : activePersonaId ? [activePersonaId] : [];
    const participants = personas.filter((item) => personaIds.includes(item.id));
    if (!participants.length) { setError("This thread no longer has an available persona."); return; }
    if (isLocalSupport && !supportIsLocalReady) {
      setError("Skai Support is local-only. Choose a local Ollama or LM Studio model before sending; no cloud fallback is used.");
      return;
    }
    const nextMessages = [...messages, { role: "user" as const, content: text }].filter((item, index, all) => index === 0 || !(item.role === "user" && all[index - 1].role === "user" && item.content.trim() === all[index - 1].content.trim()));
    const supportReflections = isLocalSupport && includeReflectionsFor === activeThread.id
      ? (reflectionsByThread[activeThread.id] ?? []).slice(-8).map(({ kind, text }) => ({ kind, text })) : [];
    if (isLocalSupport) setIncludeReflectionsFor(null);
    setBusy(true); setError(null); setDraft("");
    try {
      if (!isLocalSupport) await persistUserMessage(activeThread.id, activeThread.title, nextMessages, personaIds, isGroup);
      if (isGroup) {
        const promptMessages = nextMessages.map((item) => ({ role: item.role, content: item.content }));
        let response = await request("persona.group.complete", { personaIds, research, messages: promptMessages, endpoint, model, provider });
        if (!isLocalSupport && isModelConnectionFailure(response) && endpoint.trim().replace(/\/$/, "").toLocaleLowerCase() !== DEFAULT_OLLAMA_ENDPOINT) {
          response = await request("persona.group.complete", { personaIds, research, messages: promptMessages, endpoint: DEFAULT_OLLAMA_ENDPOINT, model, provider: "Ollama" });
          if (response.ok) void request("settings.save", { endpoint: DEFAULT_OLLAMA_ENDPOINT, provider: "Ollama", model });
        }
        if (!response.ok) throw new Error(response.error?.message ?? "The persona group could not respond.");
        const result = response.result as GroupResult;
        setFindings(result.researchFindings ?? []);
        const turns = result.turns ?? [];
        const complete = [...nextMessages, ...turns.map((turn) => ({ role: "assistant" as const, content: `[${turn.personaName}]: ${turn.content}` }))];
        await saveMessages(activeThread.id, activeThread.title, complete, personaIds, true);
        if (speakGroup) for (const turn of turns) { const voiceId = participants.find((item) => item.id === turn.personaId)?.voiceProfileId; await speakNativeResponse(turn.content, true, voiceId || selectedVoiceSettings().profileId); await waitForLocalSpeechToFinish(); }
      } else {
        const currentPersona = participants[0];
        // Replies that could echo explicitly shared reflection text stay out of later model context.
        const promptMessages = nextMessages.filter((item) => !isLocalSupport || !item.usedReflections).map(({ role, content }) => ({ role, content }));
        let response = await request("chat.complete", { provider, endpoint, model, personaId: currentPersona.id, messages: promptMessages, responseMode: "think", ...(supportReflections.length ? { supportReflections } : {}) });
        if (isLocalSupport && removalEpoch !== supportRemovalEpoch.current) return;
        if (!isLocalSupport && isModelConnectionFailure(response) && endpoint.trim().replace(/\/$/, "").toLocaleLowerCase() !== DEFAULT_OLLAMA_ENDPOINT) {
          response = await request("chat.complete", { provider: "Ollama", endpoint: DEFAULT_OLLAMA_ENDPOINT, model, personaId: currentPersona.id, messages: promptMessages, responseMode: "think" });
          if (response.ok) void request("settings.save", { endpoint: DEFAULT_OLLAMA_ENDPOINT, provider: "Ollama", model });
        }
        if (!response.ok) throw new Error(response.error?.message ?? "The persona could not respond.");
        if (isLocalSupport && removalEpoch !== supportRemovalEpoch.current) return;
        const result = response.result as { content: string; sourceIds?: string[] };
        const reply = result.content ?? "";
        const sourceIds = isLocalSupport && Array.isArray(result.sourceIds) ? result.sourceIds.filter((id) => typeof id === "string") : [];
        const complete = [...nextMessages, { role: "assistant" as const, content: reply,
          ...(sourceIds.length ? { sourceIds } : {}),
          ...(supportReflections.length ? { usedReflections: true as const } : {}),
        }];
        if (isLocalSupport) {
          setThreads((current) => current.map((thread) => thread.id === activeThread.id ? { ...thread, messages: complete, updatedAt: new Date().toISOString() } : thread));
        } else {
          await saveMessages(activeThread.id, activeThread.title, complete, personaIds, false);
        }
        if (!isLocalSupport && currentPersona.voiceProfileId) void speakNativeResponse(reply, true, currentPersona.voiceProfileId);
      }
    } catch (reason) {
      // A late reply failure must not insert one workspace's draft or error into another.
      const current = personaWorkshopLocation();
      if (current.conversationId !== activeThread.id || current.page !== (isLocalSupport ? "support" : "chat")
        || (isLocalSupport && removalEpoch !== supportRemovalEpoch.current)) return;
      setError(reason instanceof Error ? reason.message : "The persona response failed.");
      if (isLocalSupport) {
        if (draftRevision === supportDraftRevision.current) setDraft((current) => current || text);
      }
      else setDraft(text);
    }
    finally { setBusy(false); }
  };
  const clearMemory = async () => {
    if (!persona) return;
    setMemoryBusy(true);
    const response = await request("persona.memory.clear", { id: persona.id });
    if (response.ok) {
      setClearConfirm(false);
      const refreshed = await request("persona.memory.list", { id: persona.id });
      if (refreshed.ok) setMemory(refreshed.result as typeof memory);
    }
    else setError(response.error?.message ?? "Persona memories could not be cleared.");
    setMemoryBusy(false);
  };
  const findMorePersonaSources = async () => {
    if (!persona || moreResearchBusy) return;
    setMoreResearchBusy(true); setError(null); setMoreResearchSources([]);
    const response = await request("persona.research", { query: persona.name, subjectType: persona.subjectType ?? "person", notes: moreResearchFocus.trim(), sourceUrls: [] });
    if (response.ok) {
      const result = response.result as { sources?: DesktopPersonaSource[] };
      const known = new Set(persona.sources.map((source) => source.url.toLowerCase()));
      setMoreResearchSources((result.sources ?? []).filter((source) => !known.has(source.url.toLowerCase())));
    } else setError(response.error?.message ?? "More sources could not be found.");
    setMoreResearchBusy(false);
  };
  const savePersonaSource = async (source: DesktopPersonaSource) => {
    if (!persona) return;
    const response = await request("persona.source.add", { personaId: persona.id, ...source });
    if (response.ok) { await refreshPersonas(); setMoreResearchSources((items) => items.filter((item) => item.url !== source.url)); }
    else setError(response.error?.message ?? "The source could not be saved.");
  };
  const duplicatePersona = async (source: DesktopPersona) => {
    if (duplicatingPersonaId) return;
    setDuplicatingPersonaId(source.id);
    setError(null);
    const response = await request("persona.save", { persona: {
      ...source,
      id: "",
      name: `${source.name} copy`,
      personalContinuityEnabled: false,
      interactionCount: 0,
      researchPassCount: 0,
      lastResearchAtUtc: null,
      lastResearchSummary: "",
      latestDistillation: null,
      researchHistory: [],
      updatedAtUtc: new Date().toISOString(),
    } });
    if (!response.ok) {
      setError(response.error?.message ?? "The persona could not be duplicated.");
      setDuplicatingPersonaId(null);
      return;
    }
    const duplicate = (response.result as { persona?: DesktopPersona }).persona;
    if (!duplicate?.id) {
      setError("The persona was saved, but Skai did not return the new profile.");
      setDuplicatingPersonaId(null);
      return;
    }
    setPersonas((current) => [duplicate, ...current.filter((item) => item.id !== duplicate.id)]);
    setSelectedLibraryPersonaId(duplicate.id);
    setDuplicatingPersonaId(null);
  };
  const exportPersona = (source: DesktopPersona) => {
    const scrub = (value: string) => value
      .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [redacted]")
      .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})\b/g, "[redacted credential]")
      .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[redacted private key]")
      .replace(/((?:api[_-]?key|token|secret|password)\s*[:=]\s*)[^\s,;]+/gi, "$1[redacted]");
    const definition = {
      format: "skai-persona/v1",
      exportedAtUtc: new Date().toISOString(),
      persona: Object.fromEntries(Object.entries({ name: source.name, subjectType: source.subjectType, roles: source.roles, voice: source.voice, personality: source.personality, thinkingStyle: source.thinkingStyle, interactionStyle: source.interactionStyle, values: source.values, knowledge: source.knowledge, evidenceBoundaries: source.evidenceBoundaries, timeline: source.timeline, instructions: source.instructions, voiceProfileId: source.voiceProfileId, presetId: source.presetId, skillIds: source.skillIds, memoryScope: source.memoryScope }).map(([key, value]) => [key, typeof value === "string" ? scrub(value) : value])),
      excluded: ["source material", "research excerpts", "conversation memory", "project identity", "provider credentials", "tool permissions"],
    };
    const blob = new Blob([JSON.stringify(definition, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${source.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "persona"}.skai-persona.json`; anchor.click(); URL.revokeObjectURL(url);
  };
  const importPersona = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { format?: string; persona?: Record<string, unknown> };
      if (parsed.format !== "skai-persona/v1" || !parsed.persona || typeof parsed.persona !== "object") throw new Error("Choose a Skai persona definition file.");
      const text = (key: string) => typeof parsed.persona?.[key] === "string" ? String(parsed.persona[key]).slice(0, key === "instructions" ? 12000 : 8000) : "";
      const array = (key: string) => Array.isArray(parsed.persona?.[key]) ? parsed.persona[key].filter((item): item is string => typeof item === "string").slice(0, 8) : [];
      const imported = { id: "", name: text("name").trim(), sourceMode: "own-material", subjectType: text("subjectType") === "character" ? "character" : "person", instructions: text("instructions"), roles: text("roles"), voice: text("voice"), personality: text("personality"), thinkingStyle: text("thinkingStyle"), interactionStyle: text("interactionStyle"), values: text("values"), knowledge: text("knowledge"), evidenceBoundaries: text("evidenceBoundaries"), timeline: text("timeline"), voiceProfileId: text("voiceProfileId"), presetId: text("presetId"), skillIds: array("skillIds"), memoryScope: text("memoryScope") === "workspace" ? "workspace" : "persona", sourceMaterial: [text("roles"), text("personality"), text("thinkingStyle")].filter(Boolean).join("\n\n"), personalContinuityEnabled: false, progressiveResearchEnabled: false, sources: [], verifiedQuotes: [] };
      if (!imported.name || !(imported.instructions || imported.roles || imported.personality)) throw new Error("This persona definition is missing a name or profile instructions.");
      const response = await request("persona.save", { persona: imported });
      if (!response.ok) throw new Error(response.error?.message ?? "The persona definition could not be imported.");
      await refreshPersonas(); setError(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The persona definition could not be imported."); }
  };
  const testPersona = async () => {
    if (!libraryPersona || !sandboxPrompt.trim() || sandboxBusy) return;
    setSandboxBusy(true); setSandboxReply(""); setError(null);
    try {
      const response = await request("chat.complete", { provider, endpoint, model, personaId: libraryPersona.id, personaTestSandbox: true, messages: [{ role: "user", content: sandboxPrompt.trim() }], responseMode: "think" });
      if (!response.ok) throw new Error(response.error?.message ?? "The persona test could not complete.");
      setSandboxReply((response.result as { content?: string }).content ?? "");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The persona test could not complete."); }
    finally { setSandboxBusy(false); }
  };
  const restorePersonaVersion = async (versionId: string) => {
    if (!libraryPersona || restoreBusy) return;
    if (!window.confirm(`Restore this saved version of ${libraryPersona.name}? Current conversation memories will stay unchanged.`)) return;
    setRestoreBusy(true);
    const response = await request("persona.restoreVersion", { id: libraryPersona.id, versionId });
    if (response.ok) { const restored = (response.result as { persona?: DesktopPersona }).persona; if (restored) setPersonas((current) => current.map((item) => item.id === restored.id ? restored : item)); setError(null); }
    else setError(response.error?.message ?? "That persona version could not be restored.");
    setRestoreBusy(false);
  };
  const removePersonaResearch = async (source: DesktopPersonaSource, removeExcerpt: boolean) => {
    if (!persona) return;
    const affectsProfile = !persona.profileEvidenceUrls?.length || persona.profileEvidenceUrls.includes(source.url);
    const resetNotice = affectsProfile ? " The generated profile fields will also be cleared so this evidence cannot keep influencing replies; rebuild them from the remaining sources." : "";
    const action = (removeExcerpt ? "Remove this saved research excerpt? The source link will stay." : "Remove this source and its saved research excerpt from the persona?") + resetNotice;
    if (!window.confirm(action)) return;
    const response = await request("persona.source.remove", { personaId: persona.id, url: source.url, removeExcerpt });
    if (response.ok) {
      const result = response.result as { profileNeedsRebuild?: boolean };
      if (result.profileNeedsRebuild) setError("The evidence changed, so generated profile fields were cleared. Rebuild the profile before starting another persona conversation.");
      await refreshPersonas();
    }
    else setError(response.error?.message ?? "The research source could not be changed.");
  };
  const deletePersona = async () => {
    if (!persona || !window.confirm(`Remove ${persona.name} and its persona card?`)) return;
    const response = await request("persona.remove", { id: persona.id });
    if (!response.ok) { setError(response.error?.message ?? "Persona could not be removed."); return; }
    if (!(response.result as { removed?: boolean }).removed) { setError("The persona was not found, so nothing was removed."); await refreshPersonas(); return; }
    const affected = threads.filter((thread) => thread.personaId === persona.id || thread.personaIds?.includes(persona.id));
    await Promise.all(affected.map((thread) => request("conversation.metadata.save", { id: thread.id, archived: true })));
    await Promise.all([refreshPersonas(), loadThreads()]); open("library");
  };
  const toggleGroupPersona = (id: string) => setGroupIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  const threadItems = useMemo(() => threads.filter((item) => item.personaId !== LOCAL_SUPPORT_PERSONA_ID && !item.id.startsWith("support-thread-")), [threads]);
  const supportThreads = threads.filter((item) => item.personaId === LOCAL_SUPPORT_PERSONA_ID && item.id.startsWith("support-thread-") && !item.isPersonaGroup);
  const retentionControl = <label className="persona-retention-setting"><span>Keep locally</span><select aria-label="Persona conversation retention" value={personaRetentionMinutes} disabled={retentionSaving} onChange={(event) => void updatePersonaRetention(Number(event.target.value))}><option value={15}>15 minutes</option><option value={60}>1 hour · default</option><option value={240}>4 hours</option><option value={1440}>1 day</option><option value={10080}>7 days</option></select>{retentionStatus && <small role="status">{retentionSaving ? "Saving…" : retentionStatus}</small>}</label>;
  const sidebar = <nav className="persona-workshop-nav" aria-label="Skai Personas pages">
    <button type="button" className={location.page === "library" ? "is-active" : ""} aria-current={location.page === "library" ? "page" : undefined} onClick={() => open("library")}>Persona library</button>
    <button type="button" className={location.page === "threads" ? "is-active" : ""} aria-current={location.page === "threads" ? "page" : undefined} onClick={() => open("threads")}>All conversations <span>{threadItems.length}</span></button>
    <button type="button" className={location.page === "groups" ? "is-active" : ""} aria-current={location.page === "groups" ? "page" : undefined} onClick={() => open("groups")}>Persona groups</button>
    {location.personaId && <><p>{persona?.name ?? "Selected persona"}</p>{persona && <><button type="button" className={location.page === "chat" ? "is-active" : ""} onClick={() => { const existing = threads.find((item) => item.personaId === persona.id); existing ? open("chat", persona.id, existing.id) : void beginThread([persona.id], false); }}>Chat with {persona.name}</button>{persona.id !== LOCAL_SUPPORT_PERSONA_ID && <><button type="button" className={location.page === "settings" || location.page === "knowledge" || location.page === "memories" ? "is-active" : ""} onClick={() => open("settings", persona.id)}>Persona settings</button><button type="button" className={location.page === "memories" ? "is-active" : ""} onClick={() => open("memories", persona.id)}>Memories</button><button type="button" className={location.page === "knowledge" ? "is-active" : ""} onClick={() => open("knowledge", persona.id)}>Knowledge base</button><button type="button" onClick={() => void deletePersona()}>Remove persona</button></>} {persona.id === LOCAL_SUPPORT_PERSONA_ID && <button type="button" onClick={() => void removeSupportPersona()} disabled={supportBusy}>Remove Skai Support</button>}</>}</>}
    {location.conversationId && activeThread && <><p>THIS THREAD</p><button type="button" onClick={() => { const title = window.prompt("Rename this persona conversation", activeThread.title)?.trim(); if (!title) return; void request("conversation.metadata.save", { id: activeThread.id, title }).then((response) => { if (response.ok) void loadThreads(); else setError(response.error?.message ?? "The conversation could not be renamed."); }); }}>Rename conversation</button><button type="button" onClick={() => void removeThreadFromWorkshop(activeThread)}>Remove from Workshop</button></>}
  </nav>;

  const supportCanAdd = !supportPersona && supportStatus === "not-installed";
  const supportChecking = supportStatus === "checking";
  let content;
  if (location.page === "create" || location.page === "settings") {
    content = <PersonasPage endpoint={endpoint} model={model} provider={provider} editingPersona={location.page === "settings" ? persona : null} onChanged={() => { void refreshPersonas(); void loadThreads(); }} onCancel={() => open("library", null)} onSaved={(saved) => { void refreshPersonas(); open("settings", saved.id); }} />;
  } else if (location.page === "library") {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Meet your personas" description="Build a cast of characters, then give each one its own conversations, voice, memories, and reference material." actions={<div className="persona-library-import-actions"><label className="ui-button ui-button-secondary persona-import-button">Import definition<input type="file" accept="application/json,.json" onChange={(event) => { const file = event.currentTarget.files?.[0]; void importPersona(file); event.currentTarget.value = ""; }} /></label>{libraryPersona && libraryPersona.id !== LOCAL_SUPPORT_PERSONA_ID && <Button variant="secondary" type="button" onClick={() => exportPersona(libraryPersona)}>Export definition</Button>}<Button type="button" onClick={() => open("create")}>New persona</Button></div>} />
      <div className="persona-support-link"><span>Looking for private reflection?</span><Button type="button" variant="ghost" onClick={() => open("support", LOCAL_SUPPORT_PERSONA_ID)}>Open Skai Support</Button></div>
      {groupPersonas.length && libraryPersona ? <div className="persona-library-detail-layout"><nav className="persona-library-picker" aria-label="Personas">{groupPersonas.map((item) => <button type="button" key={item.id} className={item.id === libraryPersona.id ? "is-selected" : ""} aria-pressed={item.id === libraryPersona.id} onClick={() => selectLibraryPersona(item.id)}><span className="persona-avatar" aria-hidden="true">{item.name.trim().slice(0, 1).toUpperCase()}</span><span><strong>{item.name}</strong><small>{item.roles || item.personality || "A persona ready for a conversation."}</small></span></button>)}</nav><Card className="persona-library-detail"><div className="persona-library-detail-heading"><div className="persona-avatar" aria-hidden="true">{libraryPersona.name.trim().slice(0, 1).toUpperCase()}</div><div><h2>{libraryPersona.name}</h2><p>{libraryPersona.roles || libraryPersona.personality || "A persona ready for a conversation."}</p>{libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID && <StatusBadge tone="success">Local only</StatusBadge>}</div><div className="persona-library-profile-actions">{libraryPersona.id !== LOCAL_SUPPORT_PERSONA_ID && <><Button variant="ghost" type="button" disabled={duplicatingPersonaId !== null} onClick={() => void duplicatePersona(libraryPersona)}>{duplicatingPersonaId === libraryPersona.id ? "Duplicating…" : "Duplicate"}</Button><Button variant="ghost" type="button" aria-label={`Edit ${libraryPersona.name}`} onClick={() => open("settings", libraryPersona.id)}>Edit profile</Button></>}{libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID && <Button variant="ghost" type="button" disabled={supportBusy} onClick={() => void removeSupportPersona()}>Remove</Button>}</div></div><dl className="persona-library-profile-fields"><div><dt>Name</dt><dd>{libraryPersona.name}</dd></div><div><dt>Description</dt><dd>{libraryPersona.roles || libraryPersona.personality || "A reusable assistant for your conversations."}</dd></div><div><dt>Instructions</dt><dd>{libraryPersona.instructions || libraryPersona.interactionStyle || "Use the saved profile and source material to guide this conversation."}</dd></div></dl><div className="persona-library-effective-scope"><strong>Effective access</strong><span>{libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID ? "Requires a selected local model. Cloud routes and automatic fallback are disabled." : `Uses the selected chat model and this persona profile with ${libraryPersona.sources.length} saved source${libraryPersona.sources.length === 1 ? "" : "s"}. Any available chat model is supported.`}</span><small>Persona chats have no project-file, shell, or tool access. Memory is scoped to this persona only: {libraryPersona.personalContinuityEnabled ? "personal continuity enabled" : "personal continuity off"}. No persona-specific skills or tools are bound.</small></div><details className="persona-instruction-provenance"><summary>Instruction sources</summary><ul><li><strong>Persona profile</strong><span>Saved instructions, response style, knowledge, and evidence boundaries</span></li><li><strong>Persona knowledge</strong><span>{libraryPersona.sourceMaterial ? "Your supplied material" : "No private source material is attached"}; {libraryPersona.sources.length} saved research sources</span></li><li><strong>Project instructions</strong><span>None in Persona Workshop</span></li><li><strong>Skills and tools</strong><span>None are attached to persona conversations</span></li><li><strong>Current prompt</strong><span>Added only when you run the private test below or start a conversation</span></li></ul></details>{(libraryPersona.versions?.length ?? 0) > 0 && <details className="persona-version-history"><summary>Previous versions ({libraryPersona.versions?.length})</summary><ul>{libraryPersona.versions?.map((version) => <li key={version.versionId}><span>{new Date(version.createdAtUtc).toLocaleString()} · {version.name}</span><Button variant="secondary" type="button" disabled={restoreBusy} onClick={() => void restorePersonaVersion(version.versionId)}>{restoreBusy ? "Restoring…" : "Restore"}</Button></li>)}</ul><small>Restoring a profile keeps its persona memories and conversation history intact.</small></details>}{libraryPersona.id !== LOCAL_SUPPORT_PERSONA_ID && <section className="persona-test-sandbox" aria-label="Persona test sandbox"><div><strong>Test this persona</strong><span>Private preview using the currently selected chat model. It does not save a thread, write files, or invoke tools.</span></div><textarea value={sandboxPrompt} onChange={(event) => setSandboxPrompt(event.target.value)} placeholder="Ask a one-off test question…" rows={2} /><Button type="button" disabled={!sandboxPrompt.trim() || sandboxBusy} onClick={() => void testPersona()}>{sandboxBusy ? "Testing…" : "Run private test"}</Button>{sandboxReply && <div className="persona-sandbox-reply"><strong>Preview response</strong><p>{sandboxReply}</p></div>}</section>}<div className="persona-library-start"><Button type="button" disabled={libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID && (!supportAvailable || !supportIsLocalReady)} onClick={() => { const existing = threads.find((thread) => thread.personaId === libraryPersona.id); existing ? open("chat", libraryPersona.id, existing.id) : void beginThread([libraryPersona.id], false); }}>{libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID ? "Start local support chat" : "Start conversation"}</Button><span>{libraryPersona.id === LOCAL_SUPPORT_PERSONA_ID ? (supportIsLocalReady ? "Starts an in-memory local-only conversation. It is not written to ordinary history or exports." : "Select a local model to start. Support will not switch to a cloud provider.") : "Starts a new conversation using this persona. The persona applies to this conversation only."}</span></div></Card></div> : <Card><EmptyState title={personasLoading ? "Loading your personas" : "Your persona library is ready"} description={personasLoading ? "Checking your saved profiles on this device." : "Create a persona from your own material or add a carefully reviewed public research profile."} action={!personasLoading && <Button type="button" onClick={() => open("create")}>Create your first persona</Button>} /></Card>}</section>;
  } else if (location.page === "threads") {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Conversations" description="Persona threads stay on this device for your chosen time, then expire automatically. They are separate from regular Chat and Coding history." actions={<div className="persona-retention-header-actions">{retentionControl}<Button type="button" onClick={() => open("library")}>Choose a persona</Button></div>} />{threadError && <p className="form-error" role="alert">{threadError}</p>}{threadLoading ? <Card><p className="settings-help">Loading persona conversations…</p></Card> : threadItems.length ? <div className="persona-thread-list">{threadItems.map((thread) => <button key={thread.id} type="button" onClick={() => openExistingThread(thread)}><span className="persona-thread-avatar">{thread.isPersonaGroup ? "✦" : (personas.find((item) => item.id === thread.personaId)?.name ?? "P").slice(0, 1)}</span><span><strong>{thread.title}</strong><small>{thread.isPersonaGroup ? (thread.personaIds ?? []).map((id) => personas.find((item) => item.id === id)?.name ?? "Persona").join(" · ") : personas.find((item) => item.id === thread.personaId)?.name ?? "Persona"}</small></span><time>{new Date(thread.updatedAt).toLocaleDateString()}</time></button>)}</div> : <Card><EmptyState title="No persona conversations yet" description="Start chatting from a persona card or create a group conversation." action={<Button type="button" onClick={() => open("library")}>Browse personas</Button>} /></Card>}</section>;
  } else if (location.page === "groups") {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Persona groups" description="Bring two or more personas into a shared conversation. Group threads expire with your retention setting and never write into individual persona memories." actions={retentionControl} />
      <Card className="persona-group-setup"><div><h2>Choose your cast</h2><p>Select at least two personas to start a shared thread.</p></div>{groupPersonas.length ? <><div className="persona-group-picker" role="group" aria-label="Choose personas for this conversation">{groupPersonas.map((item) => <label className={`persona-group-choice${groupIds.includes(item.id) ? " is-selected" : ""}`} key={item.id}><input type="checkbox" checked={groupIds.includes(item.id)} onChange={() => toggleGroupPersona(item.id)} /><span className="persona-group-choice-avatar" aria-hidden="true">{item.name.trim().slice(0, 1).toUpperCase()}</span><span><strong>{item.name}</strong><small>{item.roles || item.personality || "Ready to join the conversation"}</small></span></label>)}</div><p className="settings-help" role="status">{groupIds.length} selected · choose at least 2 personas</p></> : <EmptyState title="Create your first persona" description="Persona groups need at least two personas. Create profiles first, then bring them together here." action={<Button type="button" onClick={() => open("create")}>Create a persona</Button>} />}<label className="settings-field"><span>Group thread name</span><input value={groupName} onChange={(event) => setGroupName(event.target.value)} placeholder={groupIds.map((id) => personas.find((item) => item.id === id)?.name).filter(Boolean).join(" + ") || "A conversation with the group"} /></label><label className="persona-continuity-choice"><input type="checkbox" checked={research} onChange={(event) => setResearch(event.target.checked)} /><span><strong>Research shared context</strong><small>Temporary source-backed research. It is not added to persona memories.</small></span></label><label className="persona-continuity-choice"><input type="checkbox" checked={speakGroup} onChange={(event) => setSpeakGroup(event.target.checked)} /><span><strong>Read replies aloud</strong><small>Each reply uses that persona’s assigned voice.</small></span></label><Button type="button" disabled={groupIds.length < 2} onClick={() => void beginThread(groupIds, true)}>Start group conversation</Button></Card>
      <h2 className="persona-section-heading">Saved group conversations</h2><div className="persona-thread-list">{threads.filter((thread) => thread.isPersonaGroup).length ? threads.filter((thread) => thread.isPersonaGroup).map((thread) => <button key={thread.id} type="button" onClick={() => open("chat", null, thread.id)}><span className="persona-thread-avatar">✦</span><span><strong>{thread.title}</strong><small>{(thread.personaIds ?? []).map((id) => personas.find((item) => item.id === id)?.name ?? "Persona").join(" · ")}</small></span><time>{new Date(thread.updatedAt).toLocaleDateString()}</time></button>) : <p className="settings-help">No saved group conversations yet.</p>}</div>
    </section>;
  } else if (location.page === "memories" && persona) {
    content = <section className="persona-workshop-content"><PageHeader eyebrow={`PERSONA WORKSHOP · ${persona.name}`} title="Memories" description="Review this persona’s personal continuity. Group conversations and knowledge sources are stored separately." actions={<Button variant="secondary" type="button" onClick={() => setClearConfirm(true)} disabled={!memory?.turns.length || memoryBusy}>Clear all memories</Button>} />
      {!persona.personalContinuityEnabled ? <Card><EmptyState title="Personal memories are off" description="This persona was created without personal continuity. Its profile and source material still shape conversations." /></Card> : <Card>{memoryBusy || !memory ? <p className="settings-help">Loading saved memories…</p> : memory.turns.length ? <div className="persona-memory-list">{memory.turns.map((turn, index) => <article key={`${turn.atUtc}-${index}`}><span>{turn.role === "assistant" ? persona.name : "You"}</span><time>{new Date(turn.atUtc).toLocaleString()}</time><p>{turn.content}</p></article>)}</div> : <EmptyState title="No memories saved" description="As you chat, this persona’s enabled continuity can retain recent context here." />}</Card>}
      {clearConfirm && <div className="persona-confirm-backdrop" role="presentation"><section className="persona-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="clear-memory-title"><h2 id="clear-memory-title">Clear all memories for {persona.name}?</h2><p>This permanently removes the saved personal continuity turns. The persona profile and knowledge sources stay intact.</p><div><Button variant="ghost" type="button" onClick={() => setClearConfirm(false)}>Keep memories</Button><Button variant="danger" type="button" disabled={memoryBusy} onClick={() => void clearMemory()}>{memoryBusy ? "Clearing…" : "Clear all memories"}</Button></div></section></div>}
    </section>;
  } else if (location.page === "knowledge" && persona) {
    const records = [{ label: "Profile instructions", value: persona.instructions }, { label: "Personality and values", value: persona.personality }, { label: "Roles and subjects", value: persona.roles }, { label: "Timeline", value: persona.timeline }, { label: "Provided material", value: persona.sourceMaterial }].filter((record) => record.value.trim());
    content = <section className="persona-workshop-content"><PageHeader eyebrow={`PERSONA WORKSHOP · ${persona.name}`} title="Knowledge base" description="Review the profile information and sources that shape this persona’s replies." actions={<div className="persona-knowledge-actions"><Button variant="secondary" type="button" onClick={() => { setMoreResearchOpen((open) => !open); setMoreResearchSources([]); }}>Find more sources</Button><Button type="button" onClick={() => open("settings", persona.id)}>Edit profile</Button></div>} />
      {moreResearchOpen && <Card className="persona-more-research"><div><h2>Deepen this research</h2><p>Search more public material about {persona.name}. Skai checks multiple research angles; review each result before adding it.</p></div><div className="persona-more-research-form"><input value={moreResearchFocus} onChange={(event) => setMoreResearchFocus(event.target.value)} placeholder={persona.subjectType === "character" ? "e.g. film dialogue, canon history, character arc" : "e.g. podcast interviews, long-form conversations, public speeches"} /><Button type="button" disabled={moreResearchBusy || persona.sources.length >= 32} onClick={() => void findMorePersonaSources()}>{moreResearchBusy ? "Searching sources…" : "Search more"}</Button></div>{persona.sources.length >= 32 && <p className="settings-help">This persona has reached its 32-source limit. Remove a source before adding more.</p>}{moreResearchSources.length > 0 && <div className="persona-more-research-results">{moreResearchSources.map((source) => <article key={source.url}><div><strong>{source.title}</strong><small>{source.type} · {source.authorOrPublisher || source.url}</small>{source.excerpt && <p>{source.excerpt}</p>}</div><a href={source.url} target="_blank" rel="noreferrer">Open ↗</a><Button variant="secondary" type="button" disabled={persona.sources.length >= 32} onClick={() => void savePersonaSource(source)}>Add source</Button></article>)}</div>}</Card>}
      <p className="settings-help persona-evidence-note">Removing a source or excerpt removes it from saved research. It does not automatically rewrite profile details already reviewed; use Edit profile to update those.</p><div className="persona-knowledge-grid">{records.map((record) => <Card key={record.label}><h2>{record.label}</h2><p className="persona-knowledge-copy">{record.value}</p></Card>)}<Card><h2>Reference sources <small>({persona.sources.length}/32)</small></h2>{persona.sources.length ? <ul className="persona-source-list">{persona.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a><small>{source.type} · {source.reliabilityNote}</small>{source.excerpt && <p>{source.excerpt}</p>}<div className="persona-source-actions">{source.excerpt && <Button variant="ghost" type="button" onClick={() => void removePersonaResearch(source, true)}>Remove excerpt</Button>}<Button variant="ghost" type="button" onClick={() => void removePersonaResearch(source, false)}>Remove source</Button></div></li>)}</ul> : <p className="settings-help">No external sources. This persona uses only its saved profile and your material.</p>}</Card><Card><h2>Verified quotes</h2>{persona.verifiedQuotes.length ? persona.verifiedQuotes.map((quote) => <blockquote key={quote.sourceId}>{quote.text}<cite>{quote.attribution}</cite></blockquote>) : <p className="settings-help">No verified quotes have been added.</p>}</Card></div>
    </section>;
  } else if ((location.page === "chat" || inSupport) && activeThread) {
    const isGroup = Boolean(activeThread.isPersonaGroup);
    const isLocalSupport = !isGroup && activePersonaId === LOCAL_SUPPORT_PERSONA_ID;
    const participants = personas.filter((item) => isGroup ? activeThread.personaIds?.includes(item.id) : item.id === activeThread.personaId);
    content = <section className="persona-workshop-content persona-chat-content">{isLocalSupport ? <header className="support-session-heading"><div><h2>Reflection session</h2><p>Reflection entries are only included when you choose.</p></div><div><Button type="button" onClick={() => void beginThread([LOCAL_SUPPORT_PERSONA_ID], false)}>New session</Button><Button type="button" variant="ghost" onClick={() => open("support", LOCAL_SUPPORT_PERSONA_ID)}>Support home</Button></div></header> :
        <PageHeader eyebrow={isGroup ? "PERSONA GROUP THREAD" : "PERSONA THREAD"} title={activeThread.title} description={participants.map((item) => item.name).join(" · ")} actions={<>{!isGroup && activePersonaId && <Button type="button" onClick={() => void beginThread([activePersonaId], false)}>New thread</Button>}<Button variant="ghost" type="button" onClick={() => open("threads")}>All conversations</Button></>} />}
      {isGroup && <div className="persona-thread-controls"><label><input type="checkbox" checked={research} onChange={(event) => setResearch(event.target.checked)} /> Research shared context</label><label><input type="checkbox" checked={speakGroup} onChange={(event) => setSpeakGroup(event.target.checked)} /> Read replies aloud</label></div>}
      <Card className="persona-chat-transcript">{messages.length ? messages.map((item, index) => <article className={`persona-chat-message is-${item.role}`} key={`${index}-${item.role}`}>
        <strong>{item.role === "user" ? "You" : isGroup ? item.content.match(/^\[([^\]]+)\]:/)?.[1] ?? "Persona" : participants[0]?.name ?? "Persona"}</strong>
        <p>{item.role === "assistant" && isGroup ? item.content.replace(/^\[[^\]]+\]:\s*/, "") : item.content}</p>
        {isLocalSupport && item.role === "assistant" && item.sourceIds && <SupportCitations ids={item.sourceIds} />}
      </article>) : <EmptyState title="Start the conversation" description={isLocalSupport ? "This support thread stays in memory for this session only. It is never written to ordinary Chat history or exports." : "This thread is saved in Persona Workshop and stays separate from normal chats."} />}{busy && <p className="settings-help">{isGroup ? "The group is replying…" : `${participants[0]?.name ?? "Your persona"} is thinking…`}</p>}</Card>
      {isLocalSupport && <SupportReflectionTimeline key={activeThread.id}
        events={reflectionsByThread[activeThread.id] ?? []}
        memoryStatus={reflectionMemoryStatus}
        onChange={(entries) => {
          setReflectionsByThread((current) => ({ ...current, [activeThread.id]: entries }));
          if (!entries.length) setIncludeReflectionsFor(null);
        }}
        openRequest={reflectionRequest?.threadId === activeThread.id ? reflectionRequest : undefined}
        useNextReply={includeReflectionsFor === activeThread.id}
        onUseNextReply={(enabled) => setIncludeReflectionsFor(enabled ? activeThread.id : null)}
        compact
      />}
      {isGroup && findings?.length ? <section className="persona-group-findings" aria-label="Shared research"><div className="persona-group-findings-header"><div><p className="section-kicker">CONTEXT</p><h3>Shared research</h3></div><span>{findings.length} sources</span></div><div className="persona-group-findings-grid">{findings.map((finding) => <article key={finding.url}><a href={finding.url} target="_blank" rel="noreferrer">{finding.title}</a><p>{finding.excerpt || "Public source selected for group context."}</p><small>{finding.url}</small></article>)}</div></section> : null}
      {isLocalSupport && includeReflectionsFor === activeThread.id && <p className="settings-help" role="status">Reflection entries are included in your next reply only.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}<form className="persona-chat-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}><textarea value={draft} onChange={(event) => {
        if (isLocalSupport) supportDraftRevision.current += 1;
        setDraft(event.target.value);
      }} aria-label={isLocalSupport ? "Message Skai Support" : "Message persona"} placeholder={`Message ${isGroup ? "the group" : participants[0]?.name ?? "your persona"}…`} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} /><Button type="submit" disabled={busy || !draft.trim()}>{busy ? "Replying…" : "Send"}</Button></form>
      {!isGroup && persona && persona.id !== LOCAL_SUPPORT_PERSONA_ID && <div className="persona-chat-subnav"><Button variant="ghost" type="button" onClick={() => open("settings", persona.id)}>Settings</Button><Button variant="ghost" type="button" onClick={() => open("memories", persona.id)}>Memories</Button><Button variant="ghost" type="button" onClick={() => open("knowledge", persona.id)}>Knowledge base</Button></div>}
    </section>;
  } else if ((location.page === "chat" && threadLoading) || (location.personaId && personasLoading)) {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Loading your workshop" description="Checking your saved personas and conversations on this device." /><Card><p className="settings-help">Your local workshop data is loading…</p></Card></section>;
  } else if (location.page === "chat") {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Conversation unavailable" description={threadError || "This persona conversation may have expired or been removed."} actions={<><Button variant="secondary" type="button" onClick={() => open("groups")}>Persona groups</Button><Button type="button" onClick={() => open("threads")}>All conversations</Button></>} /><Card><p className="settings-help">Your personas are still in the library. You can start a new group conversation there.</p></Card></section>;
  } else if (location.personaId) {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Persona unavailable" description={personasLoading ? "Checking your saved personas…" : "This persona may have been removed. Your other personas and group conversations are unchanged."} actions={<><Button variant="secondary" type="button" onClick={() => open("groups")}>Persona groups</Button><Button type="button" onClick={() => open("library")}>Back to library</Button></>} /></section>;
  } else {
    content = <section className="persona-workshop-content"><PageHeader eyebrow="PERSONA WORKSHOP" title="Page unavailable" description="This Persona Workshop page is unavailable." actions={<Button type="button" onClick={() => open("library")}>Back to library</Button>} /></section>;
  }

  if (inSupport) return <SupportWorkbench
    enabled={supportEnabled && supportAvailable}
    status={supportChecking ? "checking" : supportAvailable ? "available" : supportCanAdd ? "not-added" : "unknown"}
    busy={supportBusy}
    localReady={supportIsLocalReady}
    currentModel={supportIsLocalReady ? model : null}
    error={error}
    expired={Boolean(location.conversationId && !activeThread)}
    session={activeThread ? content : undefined}
    onEnable={() => void installSupportPersona()}
    onRecheck={() => { void Promise.all([refreshSupportStatus(), refreshPersonas()]); }}
    onBegin={() => void beginThread([LOCAL_SUPPORT_PERSONA_ID], false)}
    onRemove={() => void removeSupportPersona()}
    onDiscard={activeThread ? () => void removeThreadFromWorkshop(activeThread) : undefined}
    onModels={() => navigate("models")}
    threads={supportThreads.map((thread, index) => ({ id: thread.id, label: "Session " + (supportThreads.length - index) }))}
    onResume={(id) => open("support", LOCAL_SUPPORT_PERSONA_ID, id)}
    request={request}
  />;
  return <main className="app-content feature-page persona-workshop-page"><header className="persona-workshop-header"><div><p className="section-kicker">SKAI PERSONAS</p><h1>Skai Personas</h1><span>Profiles, group stories, memories, and knowledge — together in one place.</span></div>{location.page !== "create" && <Button variant="ghost" type="button" onClick={() => open("create")}>＋ Create persona</Button>}</header><div className="persona-workshop-layout">{sidebar}<div className="persona-workshop-main">{content}</div></div>{error && location.page !== "chat" && <div className="persona-workshop-error" role="alert">{error}<button type="button" onClick={() => setError(null)} aria-label="Dismiss">×</button></div>}</main>;
}
