import { VoiceModePreview } from "../catalog/VoiceModePreview";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DesktopProject, DesktopProjectActivityEvent, DesktopTask } from "../../../shared/contracts";
import type { Model } from "../../app/types";
import { isLocalEndpoint } from "../../services/localOnly";
import { createCompanionChatSession } from "./companionChatSession";
import { CompanionDesk } from "./CompanionDesk";
import { createCompanionDeskStore } from "./companionDeskStore";
import type { CompanionThreadChoice } from "./companionDeskThreadChoices";
import { createCompanionIncomingCallPolicy, isWithinQuietHours } from "./companionIncomingCallPolicy";
import { currentCompanionTextQuestion, grantedCompanionHistory, isCurrentCompanionProjectRead, type CompanionProjectActivity, type OpenedCompanionQuestion } from "./companionProjectTextAccess";
import { CompanionNameEditor } from "./CompanionNameEditor";
import { isolateCompanionDisplayName, readCompanionPreferences, writeCompanionSettings } from "./companionIdentity";
import { useCompanionDisplayName } from "./useCompanionDisplayName";
import "./companion.css";

type CompanionTab = "voice" | "activity" | "chat" | "settings" | "workspace";
type InAppGuide = "settings-tab" | "model-picker";
type CompanionMessage = { id: string; role: "you" | "skai"; text: string; at: string; sourceRunId?: string; sourceProjectId?: string };
type CompanionPrefs = { avatar: string; personality: string; voiceStyle: string; projectIds: string[]; trackedProjectId: string | null; trackingPaused: boolean; model: string; incomingCallsEnabled: boolean; doNotDisturb: boolean };
type AgentReply = { ok: boolean; result?: unknown; error?: { message?: string } };
type TaskQuietHours = { enabled: boolean; start: string; end: string };
const EMPTY_ACTIVITY: DesktopProjectActivityEvent[] = [];

const CHAT_KEY = "skai.companion.chat.v1";
// One in-memory notebook per renderer, shared only across its route changes.
const deskSession = createCompanionDeskStore({ nextId: () => crypto.randomUUID(), now: () => new Date().toISOString() });
const TASK_NOTIFICATION_PREFS_KEY = "skai.taskNotifications.preferences.v1";
const TASK_NOTIFICATION_PREFS_EVENT = "skai-task-notification-preferences-changed";
const AVATARS = ["✦", "●", "◆", "☾", "✿", "⚡"];
const COMPANION_LOCAL_PROVIDERS = new Set(["ollama", "lm studio", "local api", "local", "llama.cpp"]);
const emptyPrefs: CompanionPrefs = { avatar: "✦", personality: "Warm, direct, and practical", voiceStyle: "neutral", projectIds: [], trackedProjectId: null, trackingPaused: false, model: "", incomingCallsEnabled: false, doNotDisturb: false };

function readTaskQuietHours(): TaskQuietHours {
  try {
    const value = JSON.parse(localStorage.getItem(TASK_NOTIFICATION_PREFS_KEY) ?? "null") as (Partial<TaskQuietHours> & { quietHours?: boolean; quietStart?: string; quietEnd?: string }) | null;
    const valid = (time?: string) => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
    return { enabled: value?.quietHours === true, start: valid(value?.quietStart) ? value!.quietStart! : "22:00", end: valid(value?.quietEnd) ? value!.quietEnd! : "08:00" };
  } catch { return { enabled: false, start: "22:00", end: "08:00" }; }
}

function readWorkspaceSettings(): CompanionPrefs {
  const { name: _displayName, ...settings } = readCompanionPreferences();
  return { ...emptyPrefs, ...settings } as CompanionPrefs;
}
function writeJson(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private local preference storage can be unavailable */ } }
function localModel(model: Model) {
  const provider = `${model.provider ?? model.runtime ?? ""}`.trim().toLowerCase();
  return COMPANION_LOCAL_PROVIDERS.has(provider) && isLocalEndpoint(model.endpoint ?? "");
}
function modelKey(model: Model) {
  return `${model.provider ?? model.runtime ?? ""}\u001f${model.endpoint ?? ""}\u001f${model.model}`;
}
function taskState(status: string): { label: string; tone: string } {
  const normalized = status.toLowerCase().replace(/[ _]/g, "-");
  if (["completed", "succeeded", "success"].includes(normalized)) return { label: "Done", tone: "done" };
  if (["running", "executing", "in-progress"].includes(normalized)) return { label: "Running", tone: "running" };
  if (["waiting-approval", "awaiting-approval", "approval-required", "needs-approval"].includes(normalized)) return { label: "Needs approval", tone: "waiting" };
  if (["blocked", "failed", "error"].includes(normalized)) return { label: "Blocked", tone: "blocked" };
  return { label: status || "Tracking", tone: "waiting" };
}
function safeEventLabel(event: DesktopProjectActivityEvent) {
  const label = event.type.toLowerCase().replace(/[._-]+/g, " ").trim();
  return label ? label[0].toUpperCase() + label.slice(1) : "Project activity";
}
function formatTime(value?: string) {
  if (!value) return "Recent";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Recent" : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export function CompanionPage({ projects, tasks, models, onOpenVoiceSetup, listDeskThreads }: {
  projects: DesktopProject[]; tasks: DesktopTask[]; models: Model[]; onOpenVoiceSetup: () => void;
  listDeskThreads: (projectId: string, grantedProjectIds: readonly string[]) => readonly CompanionThreadChoice[];
}) {
  const companionName = useCompanionDisplayName();
  const titleId = useId();
  const [tab, setTab] = useState<CompanionTab>("voice");
  const [sampleCallRail, setSampleCallRail] = useState<HTMLDivElement | null>(null);
  const companionNav = useRef<HTMLElement>(null);
  const [guide, setGuide] = useState<InAppGuide | null>(null);
  const [guideNotice, setGuideNotice] = useState("");
  const guideId = useId();
  const guideStart = useRef<HTMLButtonElement>(null);
  const settingsGuideTarget = useRef<HTMLButtonElement>(null);
  const modelGuideTarget = useRef<HTMLSelectElement>(null);
  const eligibleTarget = (target: HTMLButtonElement | HTMLSelectElement | null) =>
    !!target?.isConnected && !target.disabled && !target.closest("[inert]") && target.getClientRects().length > 0;

  useLayoutEffect(() => {
    if (!guide) return;
    const target = guide === "settings-tab" ? settingsGuideTarget.current : modelGuideTarget.current;
    if (!target || !eligibleTarget(target)) {
      setGuide(null);
      setGuideNotice("SkaiFall stopped. The selected control is not available.");
      return;
    }
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    target.focus({ preventScroll: true });

    // Global Settings deliberately retains this route as an inert underlay.
    // End this walkthrough without moving focus in the dialog or ending a sample call.
    const mainContent = target.closest("#main-content");
    if (!mainContent) return;
    const context = new MutationObserver(() => {
      if (mainContent.hasAttribute("inert")) {
        setGuide(null);
        setGuideNotice("");
      }
    });
    context.observe(mainContent, { attributes: true, attributeFilter: ["inert"] });
    return () => context.disconnect();
  }, [guide, tab]);

  function stopGuide() {
    setGuide(null);
    setGuideNotice("");
    const opener = guideStart.current;
    if (eligibleTarget(opener)) opener?.focus();
    else companionNav.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus();
  }
  const [prefs, setPrefs] = useState(readWorkspaceSettings);
  const [messages, setMessages] = useState<CompanionMessage[]>(() => {
    try {
      const value = localStorage.getItem(CHAT_KEY);
      const saved: unknown = value ? JSON.parse(value) : [];
      return Array.isArray(saved) ? grantedCompanionHistory(saved as CompanionMessage[], prefs.projectIds) : [];
    } catch { return []; }
  });
  const [activity, setActivity] = useState<CompanionProjectActivity | null>(null);
  const [activityError, setActivityError] = useState("");
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const [incomingCall, setIncomingCall] = useState<OpenedCompanionQuestion | null>(null);
  const [incomingChatNotice, setIncomingChatNotice] = useState<OpenedCompanionQuestion | null>(null);
  const [taskQuietHours, setTaskQuietHours] = useState(readTaskQuietHours);
  const [confirmRun, setConfirmRun] = useState<DesktopTask | null>(null);
  const requestEpoch = useRef(0);
  const projectAccessEpoch = useRef(0);
  const trackedActivityProjectRef = useRef<string | null>(null);
  const chatDraftRevision = useRef(0);
  const chatBusyRef = useRef(false);
  const chatSessionRef = useRef<ReturnType<typeof createCompanionChatSession> | null>(null);
  const incomingCallPolicyRef = useRef(createCompanionIncomingCallPolicy());
  const confirmCancelRef = useRef<HTMLButtonElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const grantedProjects = useMemo(() => projects.filter((project) => prefs.projectIds.includes(project.id)), [projects, prefs.projectIds]);
  const trackedProject = grantedProjects.find((project) => project.id === prefs.trackedProjectId) ?? null;
  const projectTasks = useMemo(() => tasks.filter((task) => task.projectId && prefs.projectIds.includes(task.projectId)), [tasks, prefs.projectIds]);
  const trackedTasks = useMemo(() => projectTasks.filter((task) => task.projectId === trackedProject?.id), [projectTasks, trackedProject]);
  trackedActivityProjectRef.current = trackedProject?.id ?? null;
  const readAccess = useCallback(() => ({
    trackedProjectId: trackedActivityProjectRef.current, accessEpoch: projectAccessEpoch.current,
    grantedProjectIds: prefsRef.current.projectIds,
  }), []);
  const events = activity && isCurrentCompanionProjectRead(activity, readAccess()) ? activity.events : EMPTY_ACTIVITY;
  const visibleMessages = useMemo(() => grantedCompanionHistory(messages, prefs.projectIds), [messages, prefs.projectIds]);
  const currentQuestion = useCallback((notice: unknown) => {
    const now = new Date();
    return currentCompanionTextQuestion(notice, { access: readAccess(), activity, tasks: projectTasks,
      noticesAllowed: prefsRef.current.incomingCallsEnabled === true && prefsRef.current.doNotDisturb !== true
        && prefsRef.current.trackingPaused !== true
        && (!taskQuietHours.enabled || !isWithinQuietHours(taskQuietHours.start, taskQuietHours.end, now)), now: now.getTime() });
  }, [activity, projectTasks, readAccess, taskQuietHours]);
  const visibleIncomingChatNotice = currentQuestion(incomingChatNotice);
  const visibleIncomingCall = currentQuestion(incomingCall);
  const visibleConfirmRun = confirmRun && confirmRun.projectId === readAccess().trackedProjectId
    && projectTasks.some(task => task.id === confirmRun.id && task.projectId === confirmRun.projectId) ? confirmRun : null;
  const availableLocalModels = models.filter(localModel);
  const selectedModel = availableLocalModels.find((model) => modelKey(model) === prefs.model)
    ?? availableLocalModels.find((model) => model.model === prefs.model);

  useEffect(() => {
    const session = createCompanionChatSession({
      transport: {
        async complete(params) {
          return await window.skaiAgent?.request("chat.complete", params) as AgentReply | undefined
            ?? { ok: false, error: { message: "The local agent bridge is unavailable." } };
        },
        async cancel(operationId) {
          return await window.skaiAgent?.request("chat.cancel", { operationId }) as { ok: boolean } | undefined
            ?? { ok: false };
        },
      },
    });
    chatSessionRef.current = session;
    return () => {
      if (chatSessionRef.current === session) chatSessionRef.current = null;
      void session.dispose();
    };
  }, []);

  useEffect(() => {
    const refresh = () => setTaskQuietHours(readTaskQuietHours());
    window.addEventListener(TASK_NOTIFICATION_PREFS_EVENT, refresh);
    return () => window.removeEventListener(TASK_NOTIFICATION_PREFS_EVENT, refresh);
  }, []);

  useEffect(() => {
    const policy = incomingCallPolicyRef.current;
    const incomingCallsEnabled = prefs.incomingCallsEnabled === true;
    const doNotDisturb = prefs.doNotDisturb === true;
    const quietNow = taskQuietHours.enabled && isWithinQuietHours(taskQuietHours.start, taskQuietHours.end, new Date());
    const active = policy.current;
    if (!incomingCallsEnabled || doNotDisturb || quietNow || prefs.trackingPaused || !events.length
        || (active && !currentQuestion({ ...active, accessEpoch: projectAccessEpoch.current }))) {
      policy.dismiss();
      setIncomingCall(null);
      return;
    }
    const settings = { enabled: incomingCallsEnabled, doNotDisturb, grantedProjectIds: prefs.projectIds, quietHours: taskQuietHours };
    for (const event of [...events].sort((a, b) => b.sequence - a.sequence)) {
      const task = projectTasks.find((item) => item.id === event.runId && item.projectId === trackedProject?.id);
      if (!task || !trackedProject) continue;
      const offer = policy.observe({ eventId: event.eventId, runId: event.runId, projectId: trackedProject.id, eventType: event.type, timestamp: event.timestamp, payload: event.payload, task }, settings, trackedProject.name);
      const scoped = offer ? currentQuestion({ ...offer, accessEpoch: projectAccessEpoch.current }) : null;
      if (scoped) { setIncomingCall(scoped); return; }
      if (offer) policy.suppress();
    }
    setIncomingCall(null);
  }, [currentQuestion, events, projectTasks, trackedProject?.id, trackedProject?.name, prefs.incomingCallsEnabled, prefs.doNotDisturb, prefs.projectIds, prefs.trackingPaused, taskQuietHours]);

  // Rendering is gated above; this also discards invalid private text so a later grant cannot resurrect it.
  useLayoutEffect(() => {
    if (incomingChatNotice && !visibleIncomingChatNotice) setIncomingChatNotice(null);
    if (confirmRun && !visibleConfirmRun) setConfirmRun(null);
    if (visibleMessages.length !== messages.length) setMessages((current) => grantedCompanionHistory(current, prefsRef.current.projectIds));
  }, [incomingChatNotice, visibleIncomingChatNotice, confirmRun, visibleConfirmRun, visibleMessages.length, messages.length]);

  useEffect(() => {
    const deadline = Math.min(incomingCall?.expiresAt ?? Infinity, incomingChatNotice?.expiresAt ?? Infinity);
    if (!Number.isFinite(deadline)) return;
    const timeout = window.setTimeout(() => {
      const now = Date.now();
      incomingCallPolicyRef.current.expire(now);
      setIncomingCall((current) => current && now < current.expiresAt ? current : null);
      setIncomingChatNotice((notice) => notice && now < notice.expiresAt ? notice : null);
    }, Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [incomingCall?.expiresAt, incomingChatNotice?.expiresAt]);

  useEffect(() => { writeCompanionSettings(prefs); }, [prefs]);
  useEffect(() => { writeJson(CHAT_KEY, visibleMessages.slice(-120)); }, [visibleMessages]);
  useEffect(() => { const panel = messagesRef.current; if (panel) panel.scrollTop = panel.scrollHeight; }, [tab, visibleMessages.length]);
  useEffect(() => {
    if (!visibleConfirmRun) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    confirmCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setConfirmRun(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => { window.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [Boolean(visibleConfirmRun)]);

  const loadActivity = useCallback(async (projectId: string) => {
    const read = { projectId, accessEpoch: projectAccessEpoch.current };
    if (!isCurrentCompanionProjectRead(read, readAccess())) return;
    const epoch = ++requestEpoch.current;
    const stillCurrent = () => epoch === requestEpoch.current && isCurrentCompanionProjectRead(read, readAccess());
    setLoading(true);
    setActivityError("");
    try {
      const response = await window.skaiAgent?.request("project.activity.list", { id: projectId }) as AgentReply | undefined;
      if (!stillCurrent()) return;
      if (!response?.ok) throw new Error(response?.error?.message ?? "Project activity could not be loaded.");
      const result = response.result as { projectId?: string; activity?: DesktopProjectActivityEvent[] } | undefined;
      if (result?.projectId !== projectId || !Array.isArray(result.activity)) throw new Error("The activity response did not match the selected project.");
      const nextEvents = result.activity.filter((event) => event && typeof event.runId === "string" && typeof event.type === "string");
      setActivity({ ...read, events: nextEvents });
      return nextEvents;
    } catch (error) {
      if (stillCurrent()) { setActivity(null); setActivityError(error instanceof Error ? error.message : "Project activity is unavailable."); }
      return undefined;
    } finally { if (stillCurrent()) setLoading(false); }
  }, [readAccess]);

  useEffect(() => {
    if (!trackedProject) { requestEpoch.current++; setActivity(null); setActivityError(""); setLoading(false); return; }
    if (prefs.trackingPaused) { requestEpoch.current++; setLoading(false); return; }
    void loadActivity(trackedProject.id);
    const hasRunning = trackedTasks.some((task) => taskState(task.status).tone === "running");
    if (!hasRunning || prefs.trackingPaused) return;
    const timer = window.setInterval(() => void loadActivity(trackedProject.id), 15_000);
    return () => { window.clearInterval(timer); requestEpoch.current++; };
  }, [trackedProject?.id, trackedTasks, loadActivity, prefs.trackingPaused]);

  const appendMessage = (message: CompanionMessage) => setMessages((current) => [...current, message].slice(-120));
  const approveSummary = async () => {
    const run = visibleConfirmRun;
    if (!run?.projectId) return;
    const read = { projectId: run.projectId, accessEpoch: projectAccessEpoch.current };
    if (!isCurrentCompanionProjectRead(read, readAccess())) return;
    setConfirmRun(null);
    const refreshedEvents = await loadActivity(run.projectId);
    if (!refreshedEvents || !isCurrentCompanionProjectRead(read, readAccess())) return;
    const related = refreshedEvents.filter((event) => event.runId === run.id).slice(-8);
    const result = run.resultSummary?.trim();
    const lines = [
      `${run.title} — ${taskState(run.status).label.toLowerCase()}.`,
      result || "The run has no result summary yet.",
      related.length ? `Journal: ${related.map(safeEventLabel).join(" · ")}.` : "No journal events for this run were returned yet.",
      run.changedFiles?.length ? `Reported files: ${run.changedFiles.slice(0, 8).join(", ")}.` : "No changed-file list was reported.",
    ];
    appendMessage({ id: crypto.randomUUID(), role: "skai", text: lines.join("\n\n"), at: new Date().toISOString(), sourceRunId: run.id, sourceProjectId: run.projectId });
    setTab("chat");
  };
  const sendDraft = async () => {
    const text = draft.trim();
    if (!text || chatBusy || chatBusyRef.current) return;
    if (!selectedModel || !chatSessionRef.current) {
      setChatError("Choose a supported local model with a loopback endpoint in Settings. Companion will not use cloud fallback.");
      return;
    }
    const draftRevision = chatDraftRevision.current;
    const userMessage: CompanionMessage = { id: crypto.randomUUID(), role: "you", text, at: new Date().toISOString() };
    const nextMessages = [...visibleMessages, userMessage].filter((message, index, all) => index === 0 || !(message.role === "you" && all[index - 1].role === "you" && message.text.trim() === all[index - 1].text.trim()));
    const pendingMessageId = nextMessages.some((message) => message.id === userMessage.id) ? userMessage.id : null;
    setMessages(nextMessages);
    setDraft("");
    setChatError("");
    chatBusyRef.current = true;
    setChatBusy(true);
    try {
      const result = await chatSessionRef.current.send({
        provider: selectedModel.provider ?? selectedModel.runtime ?? "",
        endpoint: selectedModel.endpoint ?? "",
        model: selectedModel.model,
        messages: nextMessages,
      });
      if (result.status === "completed") {
        appendMessage({ id: crypto.randomUUID(), role: "skai", text: result.reply, at: new Date().toISOString() });
      } else if (result.status === "cancelled") {
        if (pendingMessageId) setMessages((current) => current.filter((message) => message.id !== pendingMessageId));
        if (draftRevision === chatDraftRevision.current) setDraft((current) => current || text);
        setChatError("The local reply was cancelled. Your draft is back in the composer.");
      } else {
        if (pendingMessageId) setMessages((current) => current.filter((message) => message.id !== pendingMessageId));
        if (draftRevision === chatDraftRevision.current) setDraft((current) => current || text);
        setChatError(result.status === "failed" ? result.message : "A local reply is already in progress.");
      }
    } catch (error) {
      if (pendingMessageId) setMessages((current) => current.filter((message) => message.id !== pendingMessageId));
      if (draftRevision === chatDraftRevision.current) setDraft((current) => current || text);
      setChatError(error instanceof Error ? error.message : "The local reply failed. No cloud fallback was used.");
    } finally { chatBusyRef.current = false; setChatBusy(false); }
  };
  const cancelChat = async () => {
    const session = chatSessionRef.current;
    if (!session || !chatBusyRef.current) return;
    if (!await session.cancel()) setChatError("The local host did not confirm cancellation. The reply is still being ignored if it arrives late; wait before sending again.");
  };
  const answerIncomingCall = () => {
    const policy = incomingCallPolicyRef.current;
    const offer = policy.current;
    if (!offer || !incomingCall || offer.eventId !== incomingCall.eventId || offer.blockerId !== incomingCall.blockerId) return;
    const notice = currentQuestion(incomingCall);
    if (!notice) {
      policy.dismiss();
      setIncomingCall(null);
      return;
    }
    const answer = policy.answer();
    if (!answer) return;
    setIncomingCall(null);
    setIncomingChatNotice(notice);
    setTab("chat");
  };
  const dismissIncomingCall = () => {
    const policy = incomingCallPolicyRef.current;
    if (!incomingCall || policy.current?.eventId !== incomingCall.eventId || policy.current.blockerId !== incomingCall.blockerId) return;
    policy.dismiss();
    setIncomingCall(null);
  };
  const invalidateTrackedActivity = () => {
    projectAccessEpoch.current++;
    requestEpoch.current++;
    trackedActivityProjectRef.current = null;
    incomingCallPolicyRef.current.dismiss();
    setActivity(null);
    setIncomingCall(null);
    setIncomingChatNotice(null);
    setConfirmRun(null);
    setLoading(false);
    setActivityError("");
  };
  const changeTrackedProject = (projectId: string | null, trackingPaused = false) => {
    if (prefsRef.current.trackedProjectId !== projectId) invalidateTrackedActivity();
    else if (trackingPaused) {
      requestEpoch.current++;
      incomingCallPolicyRef.current.dismiss();
      setIncomingCall(null);
      setIncomingChatNotice(null);
      setLoading(false);
    }
    setPrefs((current) => ({ ...current, trackedProjectId: projectId, trackingPaused }));
  };
  const setProjectGrant = (projectId: string, allowed: boolean) => {
    if (!allowed) {
      if (prefsRef.current.trackedProjectId === projectId) invalidateTrackedActivity();
      else setIncomingChatNotice((notice) => notice?.projectId === projectId ? null : notice);
      setMessages((current) => grantedCompanionHistory(current, prefsRef.current.projectIds.filter(id => id !== projectId)));
      deskSession.revokeProject(projectId);
    }
    setPrefs((current) => {
      const projectIds = allowed ? [...new Set([...current.projectIds, projectId])] : current.projectIds.filter((id) => id !== projectId);
      return { ...current, projectIds, trackedProjectId: current.trackedProjectId === projectId && !allowed ? null : current.trackedProjectId, trackingPaused: current.trackedProjectId === projectId && !allowed ? false : current.trackingPaused };
    });
  };

  return <main className="companion-page companion-workspace" aria-labelledby={titleId} onKeyDown={(event) => {
      if (event.key !== "Escape" || !guide) return;
      event.preventDefault();
      event.stopPropagation();
      stopGuide();
    }}>
    <header className="companion-header">
      <div className="companion-brand"><div className="companion-avatar" aria-hidden="true">{prefs.avatar}</div><div><p className="companion-eyebrow">YOUR COMPANION</p><h1 id={titleId}><bdi>{companionName}</bdi></h1><p className="companion-subtitle">Voice, private chat, and project updates.</p></div></div>
      <div className="companion-header-actions"><span className="companion-local-pill"><i /> Local-only</span><button className="companion-call-button" type="button" onClick={onOpenVoiceSetup}>Open Voice Setup</button></div>
    </header>

    <div>
    <div className="companion-guide-note" hidden={guide !== "settings-tab" && !guideNotice}>
      <p id={guide !== "model-picker" ? guideId : undefined} role="status">
        {guide === "settings-tab" ? <><strong>SkaiFall · 1 of 2</strong> Open the highlighted <b>Settings</b> tab. You’re in control.</> : guideNotice}
      </p>
      {guide === "settings-tab" && <button type="button" className="companion-secondary-button" onClick={stopGuide}>Stop SkaiFall</button>}
    </div>
    <nav ref={companionNav} className="companion-tabs" aria-label="Companion pages">
      {(["voice", "chat", "activity", "workspace", "settings"] as const).map((item) => <button key={item} type="button" aria-current={tab === item ? "page" : undefined}
        ref={item === "settings" ? settingsGuideTarget : undefined}
        aria-describedby={guide === "settings-tab" && item === "settings" ? guideId : undefined}
        data-skai-guide-target={guide === "settings-tab" && item === "settings" ? "settings" : undefined}
        onClick={(event) => {
          if (guide === "settings-tab" && item === "settings") {
            const target = settingsGuideTarget.current;
            if (!eligibleTarget(target) || event.currentTarget !== target) return stopGuide();
            setGuide("model-picker");
          } else if (item !== tab) {
            setGuide(null);
            setGuideNotice("");
          }
          setTab(item);
        }}>{item === "voice" ? "Voice Mode" : item === "activity" ? "Activity" : item === "chat" ? "Chat" : item === "workspace" ? "Workspace" : "Settings"}{item === "activity" && trackedTasks.some((task) => taskState(task.status).tone === "running") && <span className="companion-live-dot" aria-label="A project is running" />}</button>)}
    </nav>
    </div>
    <div className="companion-call-slot" ref={setSampleCallRail} />

    {visibleIncomingCall && <section className="companion-incoming-card" aria-label="Private project question, text only">
      <div className="companion-incoming-avatar" aria-hidden="true">?</div>
      <div className="companion-incoming-copy"><p className="companion-eyebrow"><bdi>{companionName}</bdi> · PROJECT QUESTION · TEXT ONLY</p><h2>A task needs your input</h2><p>Open in Companion Chat to read the question privately. No call starts.</p></div>
      <div className="companion-incoming-actions"><button type="button" className="companion-primary-button" onClick={answerIncomingCall}>Open question</button><button type="button" className="companion-secondary-button" onClick={dismissIncomingCall}>Dismiss</button></div>
    </section>}

    <div className="companion-layout">
      <div className="companion-main">
        <section hidden={tab !== "voice"} aria-label="Voice Mode and SkaiFall"><VoiceModePreview companionName={companionName} guideTabActive={tab === "voice"} railMount={sampleCallRail} restoreFocus={() => companionNav.current?.querySelector<HTMLButtonElement>('[aria-current="page"]')?.focus()} /><div className="companion-guide-shortcut"><button ref={guideStart} type="button" className="companion-secondary-button"
      aria-expanded={!!guide} aria-controls={guideId} onClick={() => {
        if (guide) return stopGuide();
        setGuideNotice("");
        setGuide("settings-tab");
      }} disabled={tab === "settings"}>{guide ? "Stop SkaiFall" : "SkaiFall: show model settings"}</button>
      <span>In this Skai window only. No screen or audio access.</span></div></section>
        {tab === "workspace" && <CompanionDesk companionName={companionName} store={deskSession}
          projects={grantedProjects.map(({ id, name }) => ({ id, name }))}
          onChooseProject={() => { setTab("settings"); settingsGuideTarget.current?.focus(); }}
          threadsFor={(projectId) => projects.some(project => project.id === projectId) ? listDeskThreads(projectId, prefsRef.current.projectIds) : []} />}
        {tab === "activity" && <>
          <div className="companion-page-heading"><div><p className="companion-eyebrow">YOUR WORKSPACE</p><h2>Activity</h2><p>Follow approved project runs without taking over their work.</p></div>{trackedProject && <button type="button" className="companion-secondary-button" disabled={loading} onClick={() => void loadActivity(trackedProject.id)}>{loading ? "Refreshing…" : "Refresh"}</button>}</div>
          {!trackedProject ? <div className="companion-activity-empty"><div><h3>No project selected</h3><p>Choose a project to see its runs. Access is opt-in.</p></div><button type="button" className="companion-primary-button" onClick={() => setTab("settings")}>Choose project</button></div> : <>
            <div className="companion-project-banner"><div><span className="companion-project-icon">▱</span><span><small>{prefs.trackingPaused ? "TRACKING PAUSED" : "TRACKING PROJECT"}</small><strong>{trackedProject.name}</strong></span></div><div className="companion-tracking-actions">{trackedTasks.some((task) => taskState(task.status).tone === "running") && <button type="button" className="companion-quiet-button" onClick={() => changeTrackedProject(trackedProject.id, !prefs.trackingPaused)}>{prefs.trackingPaused ? "Resume" : "Pause"}</button>}<button type="button" className="companion-quiet-button" onClick={() => changeTrackedProject(null)}>Stop tracking</button></div></div>
            {activityError && <div className="companion-inline-error" role="alert"><strong>Activity unavailable</strong><span>{activityError}</span><button type="button" onClick={() => void loadActivity(trackedProject.id)}>Retry</button></div>}
            {trackedTasks.length === 0 ? <div className="companion-empty companion-empty-small"><h3>No project runs yet</h3><p>When a task is created for this project, its status and journal updates will appear here.</p></div> : <div className="companion-run-list">{trackedTasks.slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)).map((task) => {
              const state = taskState(task.status);
              const runEvents = events.filter((event) => event.runId === task.id).slice(-3).reverse();
              return <article className="companion-run-card" key={task.id}>
                <div className="companion-run-top"><span className={`companion-status ${state.tone}`}><i />{state.label}</span><time>{formatTime(task.updatedAt)}</time></div>
                <h3>{task.title}</h3><p>{task.resultSummary || (task.capacityWaitReason ? `Waiting: ${task.capacityWaitReason}` : task.instruction)}</p>
                {runEvents.length > 0 && <ol className="companion-event-list">{runEvents.map((event) => <li key={event.eventId}><span>{safeEventLabel(event)}</span><time>{formatTime(event.timestamp)}</time></li>)}</ol>}
                <div className="companion-run-actions"><button type="button" className="companion-primary-button" onClick={() => setConfirmRun(task)}>Review update</button>{state.tone === "running" && <span className="companion-following-note">Tracking journal · Skai remains in control</span>}</div>
              </article>;
            })}</div>}
          </>}
        </>}

        {tab === "chat" && <>
          <div className="companion-page-heading"><div><p className="companion-eyebrow">PRIVATE CONVERSATION</p><h2>Chat with <bdi>{companionName}</bdi></h2><p>Local-only chat is separate from project activity. Approved journal summaries are never sent with chat prompts.</p></div><button type="button" className="companion-secondary-button" disabled={chatBusy} onClick={() => { setMessages([]); setChatError(""); }}>Clear chat</button></div>
          <div className="companion-chat" aria-label={"Conversation with " + isolateCompanionDisplayName(companionName)}>
            {visibleIncomingChatNotice && <div className="companion-incoming-chat-notice" role="status"><div><strong>{visibleIncomingChatNotice.projectName} · {visibleIncomingChatNotice.taskTitle}</strong><p>{visibleIncomingChatNotice.question}</p><small>This opens a text conversation only. It does not approve, resume, or change the blocked task; no audio or model started automatically.</small></div><button type="button" aria-label="Dismiss incoming question" onClick={() => setIncomingChatNotice(null)}>×</button></div>}
            {visibleMessages.length === 0 ? <div className="companion-chat-welcome"><div className="companion-avatar large">{prefs.avatar}</div><h3>Hi, I’m <bdi>{companionName}</bdi>.</h3><p>I can chat locally, and separately help you review project updates you approve.</p>{trackedTasks[0] && <button type="button" className="companion-primary-button" onClick={() => setConfirmRun(trackedTasks[0])}>Review latest project update</button>}</div> : <div ref={messagesRef} className="companion-messages" role="log" aria-live="polite">{visibleMessages.map((message) => <article key={message.id} className={`companion-message ${message.role}`}><span>{message.role === "you" ? "You" : <bdi>{companionName}</bdi>} · {formatTime(message.at)}</span><p>{message.text}</p></article>)}</div>}
            {chatError && <div className="companion-inline-error" role="alert"><strong>Local reply issue</strong><span>{chatError}</span></div>}
            <form className="companion-composer" onSubmit={(event) => { event.preventDefault(); void sendDraft(); }}><textarea aria-label={"Message " + isolateCompanionDisplayName(companionName)} value={draft} onChange={(event) => { chatDraftRevision.current += 1; setDraft(event.target.value); }} placeholder={"Message " + isolateCompanionDisplayName(companionName) + "…"} rows={2} /><div><small>{selectedModel ? `Local-only · ${selectedModel.displayName ?? selectedModel.model} · project summaries excluded` : "Choose a supported local model with a loopback endpoint in Settings"}</small>{chatBusy ? <button type="button" className="companion-secondary-button" onClick={(event) => { event.preventDefault(); void cancelChat(); }}>Cancel</button> : <button type="submit" className="companion-primary-button" disabled={!draft.trim()}>Send</button>}</div></form>
          </div>
        </>}

        {tab === "settings" && <>
          <div className="companion-page-heading"><div><p className="companion-eyebrow">YOUR COMPANION</p><h2>Settings</h2><p>Choose how <bdi>{companionName}</bdi> looks and what it may follow.</p></div></div>
          <div className="companion-settings-grid">
            <section className="companion-settings-card"><h3>Identity</h3><CompanionNameEditor name={companionName} /><div className="companion-field"><span>Avatar</span><div className="companion-avatar-options" role="group" aria-label="Choose avatar">{AVATARS.map((avatar) => <button key={avatar} type="button" aria-pressed={prefs.avatar === avatar} onClick={() => setPrefs((current) => ({ ...current, avatar }))}>{avatar}</button>)}</div></div><label className="companion-field">Personality<input value={prefs.personality} maxLength={80} onChange={(event) => setPrefs((current) => ({ ...current, personality: event.target.value }))} /></label></section>
            <section className="companion-settings-card"><h3>Privacy and access</h3><div className="companion-local-explainer"><span>●</span><p><strong>Local-only</strong><br />Companion does not use cloud services. Chat and settings stay in this device profile.</p></div><p className="companion-settings-hint">Grant access per project. Companion can show task status, journal summaries, and eligible project thread titles. Workspace lessons use only the excerpts you choose to share. It cannot edit files, run commands, install software, push changes, or message anyone.</p><div className="companion-project-grants"><strong>Project access</strong><p>Removing access clears that project's questions and messages from Companion Chat, along with its workspace lessons, work notes, and proposals.</p>{projects.length === 0 ? <p>No connected projects are available.</p> : projects.map((project) => <div className="companion-grant-row" key={project.id}><label><input type="checkbox" checked={prefs.projectIds.includes(project.id)} onChange={(event) => setProjectGrant(project.id, event.target.checked)} /><span>{project.name}</span></label>{prefs.projectIds.includes(project.id) && <button type="button" onClick={() => changeTrackedProject(project.id)}>{prefs.trackedProjectId === project.id ? "Tracking" : "Track"}</button>}</div>)}</div></section>
            <section className="companion-settings-card"><h3>Project questions</h3><label className="companion-call-setting"><input type="checkbox" checked={prefs.incomingCallsEnabled === true} onChange={(event) => setPrefs((current) => ({ ...current, incomingCallsEnabled: event.target.checked }))} /><span><strong>Allow urgent project questions</strong><small>Off by default. Shows text-only notices for blocked tasks in granted projects.</small></span></label><label className="companion-call-setting"><input type="checkbox" checked={prefs.doNotDisturb === true} onChange={(event) => setPrefs((current) => ({ ...current, doNotDisturb: event.target.checked }))} /><span><strong>Do not disturb</strong><small>Hide project question notices. Existing task notification quiet hours also apply ({taskQuietHours.enabled ? `${taskQuietHours.start}–${taskQuietHours.end}` : "off"}).</small></span></label><p className="companion-settings-hint">Open question only shows the question in Companion Chat. It does not start a voice call, approve or resume a task, or start a model.</p></section>
            <section className="companion-settings-card"><h3>Voice and model</h3>
            {guide === "model-picker" && <div className="companion-guide-inline"><p id={guideId} role="status"><strong>SkaiFall · 2 of 2</strong> Here’s the model picker. You can review it without choosing a model.</p><button type="button" className="companion-secondary-button" onClick={stopGuide}>Stop SkaiFall</button></div>}
            <label className="companion-field">Local chat model<select ref={modelGuideTarget}
              aria-describedby={guide === "model-picker" ? guideId : undefined}
              data-skai-guide-target={guide === "model-picker" ? "local-chat-model" : undefined}
              value={selectedModel ? modelKey(selectedModel) : ""} onChange={(event) => setPrefs((current) => ({ ...current, model: event.target.value }))}><option value="">Not selected</option>{availableLocalModels.map((model) => <option key={modelKey(model)} value={modelKey(model)}>{model.displayName ?? model.model} · {model.provider ?? model.runtime}</option>)}</select></label><p className="companion-settings-hint">Text replies use the Support route’s local-only host guard with this exact loopback model. Project journal summaries, standard chat history, tools, and cloud fallback are excluded.</p><label className="companion-field">Voice style preference<select value={prefs.voiceStyle} onChange={(event) => setPrefs((current) => ({ ...current, voiceStyle: event.target.value }))}><option value="neutral">Skai Neutral</option><option value="warm">Skai Warm</option><option value="calm">Skai Calm</option><option value="direct">Skai Direct</option></select></label><p className="companion-settings-hint">Saved for future calls.</p></section>
          </div>
        </>}
      </div>
    </div>

    {visibleConfirmRun && <div className="companion-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmRun(null); }}><section className="companion-confirm" role="dialog" aria-modal="true" aria-labelledby="companion-confirm-title"><p className="companion-eyebrow">READ-ONLY FOLLOW-UP</p><h2 id="companion-confirm-title">Review this run?</h2><p><bdi>{companionName}</bdi> will read the selected project’s journal once and add a short summary to its separate chat. It will not change the run, files, or project.</p><div className="companion-confirm-run"><strong>{visibleConfirmRun.title}</strong><span>{taskState(visibleConfirmRun.status).label} · {visibleConfirmRun.projectId ? projects.find((project) => project.id === visibleConfirmRun.projectId)?.name : "Project"}</span></div><div className="companion-confirm-actions"><button ref={confirmCancelRef} type="button" className="companion-secondary-button" onClick={() => setConfirmRun(null)}>Cancel</button><button type="button" className="companion-primary-button" onClick={() => void approveSummary()}>Approve review</button></div></section></div>}
  </main>;
}
