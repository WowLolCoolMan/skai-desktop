import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { beginLocalTransition, measureLocalTransition } from "../features/usage/performanceInstrumentation";
import { normalizeShortcut, readCommandPreferences } from "../features/commands/preferences";
import type { AgentResponse, DesktopPersona, DesktopProject, DesktopProjectPreflight, DesktopScheduledTask, DesktopTask, DesktopTaskWorkerDraft, LocalCapacitySnapshot, RuntimeHealth, ScheduledTaskDraft, TaskEnvironment } from "../../shared/contracts";
import { PRODUCT_DISPLAY_NAME } from "../../shared/productIdentity";
import type { AppRouteActions, AppRouteState } from "./AppRouteView";
import type { WorkspaceSearchResult } from "../features/search/WorkspaceSearchPage";
import { initializeNavigation, navigate, navigatePersonaWorkshop, readNavigationState, rememberWorkspaceRoute, routeFromLocation, settingsOrigin, SKAI_SUPPORT_ID, type NavigationState } from "./navigation";
import type { ConnectionState, CorpusDocument, MemoryEntry, Model, Route, ThemeMode } from "./types";
import type { DesktopWorkspace } from "./desktopWorkspaceTypes";
import { defaultEndpoint, defaultModel, defaultProvider, defaultSelectionRetired, MAX_SIDEBAR_WIDTH, MIN_SIDEBAR_WIDTH, readAgentMode, readPetInteractionDemoPreference, readSidebarWidth, readStoredBoolean, readThemeMode, SIDEBAR_WIDTH_KEY } from "./workspacePreferences";
import { createAgentClient } from "../services/agentClient";
import { exactLocalProvider, isRetiredLocalProvider, isRetiredLocalSelection, isLocalEndpoint, LOCAL_ENDPOINT_ERROR, RETIRED_LOCAL_SELECTION_ERROR, localEndpointOrFallback, localModelRouteError, localProviderOrFallback, readPreferredLocalModel, resolvePreferredLocalRoute, withoutRetiredLocalModels } from "../services/localOnly";
import { useChatWorkspace } from "../features/chat/useChatWorkspace";
import { chatRunActivityScopeKey } from "../features/chat/chatRunActivity";
import { useCodingWorkspace } from "../features/coding/useCodingWorkspace";
import { loadImageHistory, pruneImageHistoryBefore, saveImageHistory, type ImageHistoryEntry } from "../features/catalog/imageHistory";
import { useThemeEngine } from "../theme/useThemeEngine";
import { useWorkspaceSessionTabs } from "./useWorkspaceSessionTabs";
import { runModelDiscoveryRequest } from "./modelDiscoveryRequest";
import { applyPetVisibilityPreference, readPetCharacterPreference, readPetVisibilityPreference, syncPetCharacterPreference } from "../features/pets/petPreferences";

export type { WorkspaceSessionTab } from "./workspaceTabStore";
export type { DesktopWorkspace } from "./desktopWorkspaceTypes";

function initialWorkspaceRoute(): Route {
  return routeFromLocation();
}

function findDiscoveredRuntimeForModel(models: Model[], selectedModel: string, selectedEndpoint: string) {
  const normalizedModel = selectedModel.trim().toLocaleLowerCase();
  if (!normalizedModel) return null;
  const matches = models.filter((entry) => entry.model.trim().toLocaleLowerCase() === normalizedModel && isLocalEndpoint(entry.endpoint ?? ""));
  if (matches.length === 0) return null;
  // Keep a configured endpoint when it is serving the selected model. A
  // matching model discovered on another runtime is only a recovery path for
  // stale/offline endpoint settings.
  if (matches.some((entry) => entry.endpoint?.trim().replace(/\/$/, "").toLocaleLowerCase() === selectedEndpoint.trim().replace(/\/$/, "").toLocaleLowerCase())) return null;
  return matches.find((entry) => entry.provider === "Ollama") ?? matches[0];
}

function normalizeLocalModelPerformance(value: unknown): Record<string, { samples: number; estimatedTokensPerSecond: number; timeToFirstTokenMilliseconds: number; averageGenerationMilliseconds?: number | null; lastMeasuredAt: string }> {
  if (!Array.isArray(value)) return {};
  return Object.fromEntries(value.slice(0, 128).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const item = entry as Record<string, unknown>;
    const key = typeof item.key === "string" ? item.key : "";
    const samples = typeof item.samples === "number" ? item.samples : NaN;
    const rate = typeof item.estimatedTokensPerSecond === "number" ? item.estimatedTokensPerSecond : NaN;
    const firstToken = typeof item.timeToFirstTokenMilliseconds === "number" ? item.timeToFirstTokenMilliseconds : NaN;
    const generation = typeof item.averageGenerationMilliseconds === "number" && Number.isFinite(item.averageGenerationMilliseconds) && item.averageGenerationMilliseconds >= 0 ? item.averageGenerationMilliseconds : undefined;
    const lastMeasuredAt = typeof item.lastMeasuredAt === "string" ? item.lastMeasuredAt : "";
    return key && Number.isFinite(samples) && samples >= 1 && Number.isFinite(rate) && rate > 0 && Number.isFinite(firstToken) && firstToken >= 0 && lastMeasuredAt ? [[key, { samples, estimatedTokensPerSecond: rate, timeToFirstTokenMilliseconds: firstToken, ...(generation === undefined ? {} : { averageGenerationMilliseconds: generation }), lastMeasuredAt }]] : [];
  }));
}

type VisualRoute = { endpoint: string } & (
  { kind: "image"; provider: string; workflow: string; usesWorkflow: boolean }
  | { kind: "3d"; workflow: string }
);
type VisualRun = {
  context: VisualRoute;
  id: string | null;
  stopRequested: boolean;
  stopAccepted: boolean;
  stopError: string | null;
  stopAttempt: Promise<boolean> | null;
  terminal: boolean;
};
type VisualRunFailure = { status: "failed"; error: string };
type VisualHostStatus = {
  id?: string;
  status: string;
  progress?: string[];
  images?: Array<{ url: string; fileName: string; mediaType?: "image" | "video" | "audio" }>;
  assets?: Array<{ url: string; fileName: string; workspacePath?: string | null }>;
  error?: string;
};

export function useDesktopWorkspace(): DesktopWorkspace {
  const agent = useMemo(() => createAgentClient((method, params) => {
    const bridge = window.skaiAgent;
    if (!bridge) return Promise.resolve({ v: 1, id: `bridge-unavailable-${method}`, ok: false, error: { code: "BRIDGE_UNAVAILABLE", message: "The Electron agent bridge is unavailable." } });
    return bridge.request(method, params);
  }), []);
  const request = agent.request;
  const [{ route, settingsReturn }, setWorkspaceLocation] = useState(() => ({
    route: initialWorkspaceRoute(),
    settingsReturn: settingsOrigin(),
  }));
  const settingsReturnRoute = settingsReturn?.route ?? "chat";
  const workspaceRoute = route === "settings" ? settingsReturnRoute : route;

  const [navigation, setNavigation] = useState<NavigationState>(() => readNavigationState(routeFromLocation()));
  const [commandOpen, setCommandOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(readSidebarWidth);
  const [conversationQuery, setConversationQuery] = useState("");
  const [agentMode, setAgentModeState] = useState(readAgentMode);
  const [connection, setConnection] = useState<ConnectionState>("checking");
  const [capacity, setCapacity] = useState<LocalCapacitySnapshot | null>(null);
  const [benchmarkByKey, setBenchmarkByKey] = useState<Record<string, { samples: number; estimatedTokensPerSecond: number; timeToFirstTokenMilliseconds: number; averageGenerationMilliseconds?: number | null; lastMeasuredAt: string }>>({});
  const [health, setHealth] = useState<RuntimeHealth | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [endpoint, setEndpoint] = useState(defaultEndpoint);
  const [model, setModel] = useState(defaultModel);
  const [provider, setProvider] = useState(defaultProvider);
  const endpointRef = useRef(endpoint);
  const providerRef = useRef(provider);
  endpointRef.current = endpoint;
  providerRef.current = provider;
  const [retiredSelection, setRetiredSelection] = useState(defaultSelectionRetired);
  const [routeSettingsReady, setRouteSettingsReady] = useState(false);
  const [hasExplicitModel, setHasExplicitModel] = useState(false);
  const modelRoutePending = !routeSettingsReady && !hasExplicitModel;
  const retiredSelectionRef = useRef(defaultSelectionRetired);
  const modelRouteRevision = useRef(0);
  const markRetiredSelection = useCallback(() => {
    modelRouteRevision.current += 1;
    retiredSelectionRef.current = true;
    setRetiredSelection(true);
    setHasExplicitModel(false);
    setModel("");
    setError(RETIRED_LOCAL_SELECTION_ERROR);
  }, []);
  const applyModel = useCallback((nextModel: string) => {
    modelRouteRevision.current += 1;
    setModel(nextModel);
    if (nextModel.trim()) {
      retiredSelectionRef.current = false;
      setRetiredSelection(false);
      setHasExplicitModel(true);
    }
  }, []);
  const applyProvider = useCallback((nextProvider: string) => {
    if (isRetiredLocalProvider(nextProvider)) { markRetiredSelection(); return; }
    modelRouteRevision.current += 1;
    setProvider(localProviderOrFallback(nextProvider, "Local API"));
  }, [markRetiredSelection]);
  const applyEndpoint = useCallback((nextEndpoint: string) => {
    modelRouteRevision.current += 1;
    setEndpoint(nextEndpoint);
  }, []);
  const [hostCodingPreference, setHostCodingPreference] = useState<{ model: string; provider?: string | null } | null>(null);
  const [retiredSubagentSelection, setRetiredSubagentSelection] = useState(false);
  const [subagentModel, setSubagentModel] = useState("");
  const [subagentModelProvider, setSubagentModelProvider] = useState("");
  const [subagentModelSizeBytes, setSubagentModelSizeBytes] = useState<number | null>(null);
  const [subagentModelContextLength, setSubagentModelContextLength] = useState<number | null>(null);
  const [ollamaContextWindowTokens, setOllamaContextWindowTokens] = useState(0);
  const [localRamBudgetBytes, setLocalRamBudgetBytes] = useState(0);
  const [localGpuBudgetBytes, setLocalGpuBudgetBytes] = useState(0);
  const [taskQueuePolicy, setTaskQueuePolicy] = useState<"fifo" | "oldest-project-first">("fifo");
  const [models, setModels] = useState<Model[]>([]);
  const modelInventoryLoadedRef = useRef(false);
  const modelDiscoveryRequestRef = useRef(0);
  const [personas, setPersonas] = useState<DesktopPersona[]>([]);
  const [tasks, setTasks] = useState<DesktopTask[]>([]);
  const [scheduledTasks, setScheduledTasks] = useState<DesktopScheduledTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [taskBusy, setTaskBusy] = useState<string | null>(null);
  const taskExecutionRequestsRef = useRef(new Map<string, Promise<void>>());
  const [memoryEntries, setMemoryEntries] = useState<MemoryEntry[]>([]);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [memoryError, setMemoryError] = useState<string | null>(null);
  const memoryRequestRef = useRef(0);
  const [corpusDocuments, setCorpusDocuments] = useState<CorpusDocument[]>([]);
  const [corpusLoading, setCorpusLoading] = useState(false);
  const [corpusError, setCorpusError] = useState<string | null>(null);
  const corpusRequestRef = useRef(0);
  const [themeMode, setThemeMode] = useState<ThemeMode>(readThemeMode);
  const [accentColor, setAccentColor] = useState(() => localStorage.getItem("skai.accentColor") ?? "cyan");
  const [density, setDensity] = useState(() => localStorage.getItem("skai.density") ?? "comfortable");
  const [backdrop, setBackdrop] = useState(() => localStorage.getItem("skai.backdrop") ?? "none");
  const [reduceMotion, setReduceMotion] = useState(() => readStoredBoolean("skai.reduceMotion", false));
  const [petVisible, setPetVisible] = useState(() => readPetVisibilityPreference(localStorage));
  const [petWander, setPetWander] = useState(localStorage.getItem("skai.pet.wander") !== "false");
  const [petInteractionDemo, setPetInteractionDemo] = useState(readPetInteractionDemoPreference);
  const [petCharacter, setPetCharacter] = useState(() => readPetCharacterPreference(localStorage));
  const [petSpriteDataUrl, setPetSpriteDataUrl] = useState(() => localStorage.getItem("skai.pet.sprite") ?? "");
  const [developerMode, setDeveloperMode] = useState(false);
  const [memoryInjectionEnabled, setMemoryInjectionEnabled] = useState(false);
  const [smartPromptRewritingEnabled, setSmartPromptRewritingEnabled] = useState(() => readStoredBoolean("skai.smartPromptRewriting", false));
  const [imageEndpoint, setImageEndpoint] = useState(localEndpointOrFallback(localStorage.getItem("skai.imageEndpoint"), "http://127.0.0.1:8188"));
  const [imageProvider, setImageProvider] = useState(() => localStorage.getItem("skai.imageProvider") === "comfyui" ? "comfyui" : "diffusers");
  const [imagePrompt, setImagePrompt] = useState("");
  const [imageWorkflow, setImageWorkflow] = useState(localStorage.getItem("skai.imageWorkflow") ?? "");
  const [threeDWorkflow, setThreeDWorkflow] = useState(localStorage.getItem("skai.threeDWorkflow") ?? "");
  const [imageBusy, setImageBusy] = useState(false);
  const [imageCancelRequested, setImageCancelRequested] = useState(false);
  const [imageProgress, setImageProgress] = useState<string[]>([]);
  const [generatedImages, setGeneratedImages] = useState<ImageHistoryEntry[]>([]);
  const [imageHistorySaveErrors, setImageHistorySaveErrors] = useState<Record<string, string>>({});
  const imageProviderRef = useRef(imageProvider);
  const imageEndpointRef = useRef(imageEndpoint);
  const imageWorkflowRef = useRef(imageWorkflow);
  const threeDWorkflowRef = useRef(threeDWorkflow);
  imageProviderRef.current = imageProvider;
  imageEndpointRef.current = imageEndpoint;
  imageWorkflowRef.current = imageWorkflow;
  threeDWorkflowRef.current = threeDWorkflow;
  const dismissError = useCallback(() => setError(null), []);

  useEffect(() => {
    const pruneExpiredMedia = () => {
      const days = Number(localStorage.getItem("skai.mediaRetentionDays") ?? 0);
      if (![7, 30, 90, 365].includes(days)) return;
      void pruneImageHistoryBefore(new Date(Date.now() - days * 24 * 60 * 60 * 1_000));
    };
    pruneExpiredMedia();
    const timer = window.setInterval(pruneExpiredMedia, 10 * 60 * 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (connection !== "ready") return;
    let active = true;
    const refresh = () => { void request("system.capacity").then((response) => { if (active && response.ok) setCapacity(response.result as LocalCapacitySnapshot); }).catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [connection, request]);

  useEffect(() => {
    if (connection !== "ready") return;
    void request("persona.list").then((response) => {
      if (!response.ok) return;
      const result = response.result as { personas?: DesktopPersona[] };
      setPersonas((result.personas ?? []).filter(item => item.id !== SKAI_SUPPORT_ID));
    });
  }, [connection, request]);

  useEffect(() => {
    let active = true;
    const refresh = () => { void loadImageHistory().then((images) => {
      if (active) setGeneratedImages(images);
    }); };
    refresh();
    window.addEventListener("skai:image-history-updated", refresh);
    return () => { active = false; window.removeEventListener("skai:image-history-updated", refresh); };
  }, []);

  const onNavigate = useCallback((nextRoute: Route) => {
    setError(null);
    if (nextRoute === "workbench") nextRoute = route === "coding" ? "coding" : "chat";
    if (nextRoute === "personas") navigatePersonaWorkshop("library");
    else if (nextRoute === "persona-groups") navigatePersonaWorkshop("groups");
    else if (nextRoute === "persona-workshop") navigatePersonaWorkshop("library", null, null, route === "persona-workshop");
    else navigate(nextRoute);
  }, [route]);
  const goBack = useCallback(() => { if (navigation.index > 0) window.history.back(); }, [navigation.index]);
  const goForward = useCallback(() => { if (navigation.index < navigation.length - 1) window.history.forward(); }, [navigation.index, navigation.length]);
  const coding = useCodingWorkspace({ request, connection, onError: setError, onNavigate, route: workspaceRoute });
  const modelMetadata = models.find((entry) => entry.model === model
    && (!entry.provider || localProviderOrFallback(entry.provider, "Local API") === provider)
    && (!entry.endpoint || entry.endpoint === endpoint));
  const chat = useChatWorkspace({
    request, connection, provider, endpoint, model, modelMetadata, retiredSelection, modelRoutePending, hostCodingPreference, imageProvider, imageEndpoint, imageWorkflow,
    mode: agentMode, project: workspaceRoute === "coding" ? coding.selectedProject : null,
    onConversationModelRestore: (savedModel, savedProvider) => {
      if (isRetiredLocalSelection(savedProvider, savedModel)) { markRetiredSelection(); return; }
      if (savedModel?.trim()) applyModel(savedModel);
      if (savedProvider) applyProvider(savedProvider);
    },
    onError: setError,
  });
  const workspaceSession = useWorkspaceSessionTabs({ chat, coding, route, connection, onNavigate, agentMode, setAgentModeState, setModel: applyModel, setProvider: applyProvider, setEndpoint: applyEndpoint, onRetiredModelSelection: markRetiredSelection, setError });
  const { workspaceTabs, activeWorkspaceTabId, canRestoreWorkspaceTab, openNewWorkspaceTab, openNewProjectThread, openSideChat, sideChatRequest, startNewChat, selectConversation, selectWorkspaceTab, closeWorkspaceTab, closeWorkspaceTabs, reorderWorkspaceTab, restoreWorkspaceTab, openProjectTab } = workspaceSession;
  const openCommandPalette = useCallback(() => setCommandOpen(true), []);
  const closeCommandPalette = useCallback(() => setCommandOpen(false), []);
  const resizeSidebar = useCallback((width: number) => setSidebarWidth(Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(width)))), []);

  useEffect(() => {
    const initialRoute = initialWorkspaceRoute();
    setNavigation(initializeNavigation(initialRoute));
    setWorkspaceLocation({ route: initialRoute, settingsReturn: settingsOrigin() });
    const onPopState = () => {
      const nextRoute = routeFromLocation();
      rememberWorkspaceRoute(nextRoute);
      setError(null);
      setWorkspaceLocation({ route: nextRoute, settingsReturn: settingsOrigin() });
      setNavigation(nextRoute === "skai-support" ? initializeNavigation(nextRoute) : readNavigationState(nextRoute));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    const transition = beginLocalTransition(`skai.route.transition:${workspaceRoute}`);
    const mainContent = document.getElementById("main-content");
    const resetScroll = () => {
      if (mainContent instanceof HTMLElement) mainContent.scrollTop = 0;
      if (mainContent?.parentElement instanceof HTMLElement) mainContent.parentElement.scrollTop = 0;
    };
    mainContent?.focus({ preventScroll: true });
    resetScroll();
    const frame = window.requestAnimationFrame(resetScroll);
    const timer = window.setTimeout(resetScroll, 80);
    const settled = window.setTimeout(() => {
      if (transition) measureLocalTransition(transition.name, transition.startedAt);
    }, 0);
    return () => { window.cancelAnimationFrame(frame); window.clearTimeout(timer); window.clearTimeout(settled); };
  }, [workspaceRoute]);
  useThemeEngine(request, themeMode);
  useEffect(() => { document.title = `${PRODUCT_DISPLAY_NAME} · ${route}`; document.documentElement.dataset.theme = themeMode; document.documentElement.dataset.accent = accentColor; document.documentElement.dataset.density = density; document.documentElement.dataset.backdrop = backdrop; document.documentElement.dataset.reduceMotion = reduceMotion ? "true" : "false"; }, [route, themeMode, accentColor, density, backdrop, reduceMotion]);
  useEffect(() => { localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth)); }, [sidebarWidth]);
  useEffect(() => { localStorage.setItem("skai.pet.visible", String(petVisible)); }, [petVisible]);
  useEffect(() => { localStorage.setItem("skai.pet.wander", String(petWander)); }, [petWander]);
  useEffect(() => { localStorage.setItem("skai.pet.interactionDemo", String(petInteractionDemo)); }, [petInteractionDemo]);
  useEffect(() => { localStorage.setItem("skai.pet.character", petCharacter); }, [petCharacter]);
  useEffect(() => {
    const syncPetCharacter = (event: StorageEvent) => {
      syncPetCharacterPreference(event, setPetCharacter);
    };
    window.addEventListener("storage", syncPetCharacter);
    return () => window.removeEventListener("storage", syncPetCharacter);
  }, []);
  useEffect(() => { if (petSpriteDataUrl.length <= 7_000_000) localStorage.setItem("skai.pet.sprite", petSpriteDataUrl); }, [petSpriteDataUrl]);
  useEffect(() => {
    const pet = window.skaiAgent?.pet;
    if (!pet) return;
    pet.setVisible(petVisible);
    const removeVisibility = pet.onVisibilityChange(setPetVisible);
    return removeVisibility;
  }, []);
  useEffect(() => {
    const pet = window.skaiAgent?.pet;
    if (!pet) return;
    pet.setMotion({ wander: petWander, reduceMotion, interactionDemo: petInteractionDemo });
  }, [petWander, petInteractionDemo, reduceMotion]);
  useEffect(() => { window.skaiAgent?.pet?.setState(taskBusy ? "coding" : chat.busy ? "thinking" : "idle"); }, [taskBusy, chat.busy]);
  useEffect(() => {
    const dispatchShortcut = (event: KeyboardEvent) => {
      if (event.key === "Escape") { closeCommandPalette(); return; }
      const shortcut = normalizeShortcut(event);
      if (!shortcut) return;
      const preferences = readCommandPreferences();
      const action = Object.entries(preferences.shortcuts).find(([, value]) => value === shortcut)?.[0];
      if (!action) return;
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (editing && action !== "palette") return;
      event.preventDefault();
      if (action === "palette") openCommandPalette();
      else if (action === "newChat") startNewChat();
      else if (action === "settings") onNavigate("settings");
      else if (action === "chat") onNavigate("chat");
      else if (action === "coding") onNavigate("coding");
      else if (action === "terminal") onNavigate("terminal");
    };
    window.addEventListener("keydown", dispatchShortcut);
    return () => window.removeEventListener("keydown", dispatchShortcut);
  }, [closeCommandPalette, openCommandPalette, onNavigate, startNewChat]);
  const retryConnection = useCallback(() => { setConnection("checking"); setError(null); void request("runtime.health").then((response: AgentResponse) => { if (!response.ok) { setConnection("error"); setError(response.error?.message ?? "Agent host unavailable."); return; } setHealth(response.result as RuntimeHealth); setConnection("ready"); }).catch((requestError: unknown) => { setConnection("error"); setError(requestError instanceof Error ? requestError.message : "Agent host unavailable."); }); }, [request]);
  useEffect(() => { retryConnection(); }, [retryConnection]);
  useEffect(() => {
    if (connection !== "ready" || modelInventoryLoadedRef.current) return;
    modelInventoryLoadedRef.current = true;
    const inventoryRequestId = ++modelDiscoveryRequestRef.current;
    let inventoryProvider = provider;
    let inventoryEndpoint = endpoint;
    void request("settings.get").then((settingsResponse: AgentResponse) => {
      if (!settingsResponse.ok) return null;
      const settings = settingsResponse.result as { endpoint?: string; provider?: string };
      if (isRetiredLocalProvider(settings.provider)) return null;
      const selectedEndpoint = settings.endpoint && isLocalEndpoint(settings.endpoint) ? settings.endpoint : endpoint;
      const selectedProvider = localProviderOrFallback(settings.provider ?? provider);
      if (!isLocalEndpoint(selectedEndpoint)) return null;
      inventoryEndpoint = selectedEndpoint;
      inventoryProvider = selectedProvider;
      return request("models.list", { provider: selectedProvider, endpoint: selectedEndpoint });
    }).then((response: AgentResponse | null) => {
      if (!response?.ok || modelDiscoveryRequestRef.current !== inventoryRequestId || providerRef.current !== inventoryProvider || endpointRef.current !== inventoryEndpoint) return;
      setModels(withoutRetiredLocalModels((response.result as Model[]) ?? []));
    }).catch(() => { /* Model discovery remains available from Settings if the runtime is offline. */ });
  }, [connection, endpoint, provider, request]);
  useEffect(() => {
    if (connection !== "ready" || retiredSelection || !model || models.length === 0 || !isLocalEndpoint(endpoint)) return;
    const discovered = findDiscoveredRuntimeForModel(models, model, endpoint);
    if (!discovered?.endpoint) return;
    const nextEndpoint = discovered.endpoint;
    const nextProvider = localProviderOrFallback(discovered.provider, "Ollama");
    setEndpoint(nextEndpoint);
    setProvider(nextProvider);
    localStorage.setItem("skai.endpoint", nextEndpoint);
    localStorage.setItem("skai.provider", nextProvider);
    // Persist the repaired route without touching unrelated preferences. This
    // makes the fix survive a restart and avoids another refused request.
    void request("settings.save", { endpoint: nextEndpoint, provider: nextProvider, model }).catch(() => undefined);
    setError(null);
  }, [connection, endpoint, model, models, request, retiredSelection]);
  useEffect(() => {
    if (connection !== "ready") return;
    let active = true;
    const routeRevision = modelRouteRevision.current;
    void request("settings.get").then((settingsResponse) => {
      if (!active) return;
      if (!settingsResponse.ok) { setError(settingsResponse.error?.message ?? "Workspace settings could not be loaded."); return; }
      setRouteSettingsReady(true);
      const settings = settingsResponse.result as { endpoint?: string; model?: string; codingModel?: string; codingModelProvider?: string; provider?: string; comfyEndpoint?: string; imageWorkflow?: string; threeDWorkflow?: string; subagentModel?: string; subagentModelProvider?: string; subagentModelSizeBytes?: number | null; subagentModelContextLength?: number | null; ollamaContextWindowTokens?: number; localRamBudgetBytes?: number; localGpuBudgetBytes?: number; taskQueuePolicy?: string; themeMode?: string; accentColor?: string; interfaceDensity?: string; backdropPreset?: string; reduceMotion?: boolean; developerMode?: boolean; memoryInjectionEnabled?: boolean; smartPromptRewritingEnabled?: boolean };
      if (modelRouteRevision.current === routeRevision) {
        if (isRetiredLocalSelection(settings.provider, settings.model)) markRetiredSelection();
        else if (!retiredSelectionRef.current) {
          if (settings.endpoint && isLocalEndpoint(settings.endpoint)) setEndpoint(settings.endpoint);
          else if (settings.endpoint) setError(LOCAL_ENDPOINT_ERROR);
          if (settings.provider) setProvider(localProviderOrFallback(settings.provider));
          if (typeof settings.model === "string") setModel(settings.model);
        }
      }
      setHostCodingPreference(isRetiredLocalSelection(settings.codingModelProvider, settings.codingModel) ? { model: settings.codingModel ?? "", provider: settings.codingModelProvider } : null);
      const retiredSubagent = isRetiredLocalSelection(settings.subagentModelProvider, settings.subagentModel);
      setRetiredSubagentSelection(retiredSubagent);
      setSubagentModel(retiredSubagent ? "" : settings.subagentModel ?? "");
      setSubagentModelProvider(retiredSubagent ? "" : settings.subagentModelProvider ?? "");
      setSubagentModelSizeBytes(retiredSubagent ? null : settings.subagentModelSizeBytes ?? null);
      setSubagentModelContextLength(retiredSubagent ? null : settings.subagentModelContextLength ?? null);
      if (settings.comfyEndpoint && isLocalEndpoint(settings.comfyEndpoint)) { setImageEndpoint(settings.comfyEndpoint); localStorage.setItem("skai.imageEndpoint", settings.comfyEndpoint); } else if (settings.comfyEndpoint) setError(LOCAL_ENDPOINT_ERROR); if (typeof settings.imageWorkflow === "string" && (settings.imageWorkflow.length > 0 || !localStorage.getItem("skai.imageWorkflow"))) { setImageWorkflow(settings.imageWorkflow); localStorage.setItem("skai.imageWorkflow", settings.imageWorkflow); } if (typeof settings.threeDWorkflow === "string" && (settings.threeDWorkflow.length > 0 || !localStorage.getItem("skai.threeDWorkflow"))) { setThreeDWorkflow(settings.threeDWorkflow); localStorage.setItem("skai.threeDWorkflow", settings.threeDWorkflow); }  if ([0, 32768, 131072, 1048576].includes(settings.ollamaContextWindowTokens ?? 0)) setOllamaContextWindowTokens(settings.ollamaContextWindowTokens ?? 0); if (Number.isFinite(settings.localRamBudgetBytes) && (settings.localRamBudgetBytes ?? 0) >= 0) setLocalRamBudgetBytes(settings.localRamBudgetBytes ?? 0); if (Number.isFinite(settings.localGpuBudgetBytes) && (settings.localGpuBudgetBytes ?? 0) >= 0) setLocalGpuBudgetBytes(settings.localGpuBudgetBytes ?? 0); if (settings.taskQueuePolicy === "fifo" || settings.taskQueuePolicy === "oldest-project-first") setTaskQueuePolicy(settings.taskQueuePolicy); if (settings.themeMode === "light" || settings.themeMode === "dark" || settings.themeMode === "system") setThemeMode(settings.themeMode); if (settings.accentColor) setAccentColor(settings.accentColor); if (settings.interfaceDensity) setDensity(settings.interfaceDensity); if (settings.backdropPreset) setBackdrop(settings.backdropPreset); if (typeof settings.reduceMotion === "boolean") setReduceMotion(settings.reduceMotion); if (typeof settings.developerMode === "boolean") setDeveloperMode(settings.developerMode); if (typeof settings.memoryInjectionEnabled === "boolean") setMemoryInjectionEnabled(settings.memoryInjectionEnabled); if (typeof settings.smartPromptRewritingEnabled === "boolean") { setSmartPromptRewritingEnabled(settings.smartPromptRewritingEnabled); localStorage.setItem("skai.smartPromptRewriting", String(settings.smartPromptRewritingEnabled)); }
    }).catch(() => { if (active) setError("Workspace settings could not be loaded."); });
    return () => { active = false; };
  }, [connection, markRetiredSelection, request]);
  useEffect(() => {
    if (connection !== "ready") return;
    let current = true;
    let revision = 0;
    const refresh = () => {
      const issued = ++revision;
      void request("settings.get").then((response) => {
        if (!current || revision !== issued || !response.ok) return;
        const { codingModel, codingModelProvider } = response.result as { codingModel?: string; codingModelProvider?: string };
        setHostCodingPreference(isRetiredLocalSelection(codingModelProvider, codingModel) ? { model: codingModel ?? "", provider: codingModelProvider } : null);
      }).catch(() => undefined);
    };
    window.addEventListener("skai:coding-model-preference-saved", refresh);
    return () => { current = false; window.removeEventListener("skai:coding-model-preference-saved", refresh); };
  }, [connection, request]);
  useEffect(() => {
    if (connection !== "ready") return;
    let active = true;
    void request("settings.get").then((response) => {
      if (active && response.ok) setBenchmarkByKey(normalizeLocalModelPerformance((response.result as { localModelPerformance?: unknown }).localModelPerformance));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [connection, request]);
  const loadTaskState = useCallback(async (showLoading = true) => { if (showLoading) setTasksLoading(true); setTasksError(null); try { const [taskResponse, scheduleResponse] = await Promise.all([request("tasks.list"), request("scheduled.list")]); if (!taskResponse.ok) throw new Error(taskResponse.error?.message ?? "Agent tasks could not be loaded."); if (!scheduleResponse.ok) throw new Error(scheduleResponse.error?.message ?? "Scheduled runs could not be loaded."); setTasks((taskResponse.result as DesktopTask[]) ?? []); setScheduledTasks((scheduleResponse.result as DesktopScheduledTask[]) ?? []); } catch (loadError) { setTasksError(loadError instanceof Error ? loadError.message : "Task state could not be loaded."); } finally { if (showLoading) setTasksLoading(false); } }, [request]);
  // Compatibility alias for the existing route action; the user-facing destination is gone.
  const loadWorkbench = loadTaskState;
  useEffect(() => { if (connection !== "ready") return; void loadTaskState(); }, [connection, loadTaskState]);
  useEffect(() => {
    if (connection !== "ready") return;
    const refresh = () => { void request("tasks.list").then((response) => { if (response.ok) setTasks((response.result as DesktopTask[]) ?? []); }); };
    refresh();
    const interval = window.setInterval(refresh, 2000);
    return () => window.clearInterval(interval);
  }, [connection, request]);
  useEffect(() => { if (connection !== "ready" || route !== "memory") return; setMemoryLoading(true); setCorpusLoading(true); setMemoryError(null); setCorpusError(null); void Promise.all([request("memory.list"), request("corpus.list")]).then(([memoryResponse, corpusResponse]) => { if (!memoryResponse.ok) setMemoryError(memoryResponse.error?.message ?? "Memory could not be loaded."); else setMemoryEntries((memoryResponse.result as MemoryEntry[]) ?? []); if (!corpusResponse.ok) setCorpusError(corpusResponse.error?.message ?? "Document corpus could not be loaded."); else setCorpusDocuments((corpusResponse.result as CorpusDocument[]) ?? []); }).catch(() => { setMemoryError("Memory could not be loaded."); setCorpusError("Document corpus could not be loaded."); }).finally(() => { setMemoryLoading(false); setCorpusLoading(false); }); }, [connection, route, request]);

  const taskUsesRetiredRuntime = (id: string) => {
    const task = tasks.find((item) => item.id === id);
    return Boolean(task && isRetiredLocalSelection(task.modelProvider, task.model));
  };
  const transitionTask = async (id: string, operation: "queue" | "approve" | "deny" | "cancel" | "retry" | "release") => { if ((operation === "queue" || operation === "approve" || operation === "retry") && taskUsesRetiredRuntime(id)) { setError(RETIRED_LOCAL_SELECTION_ERROR); return; } setTaskBusy(id); const method = operation === "release" ? "tasks.worktree.release" : `tasks.${operation}`; const response = await request(method, { id }); setTaskBusy(null); if (!response.ok) { setError(response.error?.message ?? "Task could not be updated."); return; } await loadTaskState(); };
  const steerTask = async (id: string, instruction: string): Promise<boolean> => { const text = instruction.trim(); if (!text || text.length > 4_000) return false; setTaskBusy(id); const response = await request("tasks.steer", { id, instruction: text }); setTaskBusy(null); if (!response.ok) { setError(response.error?.message ?? "The follow-up could not be added to this running task."); return false; } setError(null); await loadTaskState(); return true; };
  const delegateTask = async (parentId: string, workers: DesktopTaskWorkerDraft[]): Promise<boolean> => {
    if (taskUsesRetiredRuntime(parentId) || workers.some((worker) => isRetiredLocalSelection(worker.modelProvider, worker.model) || (retiredSubagentSelection && !worker.model?.trim()))) { setError(RETIRED_LOCAL_SELECTION_ERROR); return false; }
    const normalized = workers.map((worker) => ({ title: worker.title.trim(), instruction: worker.instruction.trim(), role: worker.role.trim() || "subagent", ...(worker.model ? { model: worker.model, modelProvider: worker.modelProvider, modelSizeBytes: worker.modelSizeBytes, modelContextLength: worker.modelContextLength } : {}) }));
    if (!parentId || normalized.length < 1 || normalized.length > 6 || normalized.some((worker) => !worker.title || worker.title.length > 180 || !worker.instruction || worker.instruction.length > 6_000 || worker.role.length > 80)) return false;
    setTaskBusy(parentId);
    const response = await request("tasks.delegate", { parentId, workers: normalized });
    setTaskBusy(null);
    if (!response.ok) { setError(response.error?.message ?? "Specialist tasks could not be created."); return false; }
    setError(null);
    await loadTaskState();
    return true;
  };
  const runProjectPreflight = async (projectId: string): Promise<DesktopProjectPreflight | null> => { const response = await request("project.preflight", { id: projectId }); if (!response.ok) { setError(response.error?.message ?? "Project preflight could not run."); return null; } setError(null); return response.result as DesktopProjectPreflight; };
  const executeTask = async (id: string) => {
    if (taskUsesRetiredRuntime(id)) { setError(RETIRED_LOCAL_SELECTION_ERROR); return; }
    const existingRequest = taskExecutionRequestsRef.current.get(id);
    if (existingRequest) return existingRequest;

    setTaskBusy(id);
    const execution = Promise.resolve().then(async () => {
      const response = await request("tasks.execute", { id });
      if (!response.ok) { setError(response.error?.message ?? "The local task could not be started."); return; }
      setError(null);
      await loadTaskState();
    });
    taskExecutionRequestsRef.current.set(id, execution);

    try {
      await execution;
    } finally {
      if (taskExecutionRequestsRef.current.get(id) === execution) taskExecutionRequestsRef.current.delete(id);
      setTaskBusy((current) => current === id ? null : current);
    }
  };
  const openTaskWorktree = async (id: string): Promise<boolean> => {
    const bridge = window.skaiAgent?.worktree;
    if (!bridge) { setError("Opening retained worktree folders is unavailable in this app session."); return false; }
    try {
      const result = await bridge.openFolder(id);
      if (!result.ok) { setError(result.error ?? "The retained worktree folder could not be opened."); return false; }
      setError(null);
      return true;
    } catch {
      setError("The retained worktree folder could not be opened.");
      return false;
    }
  };
  const startSubagentTask = async (projectId: string, instruction: string, conversationId: string | null = null): Promise<string | null> => {
    const project = coding.projects.find((item) => item.id === projectId);
    if (!project || !instruction.trim()) return null;
    setTaskBusy("planning");
    try {
      const currentRoute = { provider, endpoint, model };
      const routeError = localModelRouteError(currentRoute, retiredSelection, modelRoutePending);
      if (routeError) throw new Error(routeError);
      const selectedRoute = resolvePreferredLocalRoute(readPreferredLocalModel("coding") ?? hostCodingPreference, currentRoute);
      const selectedModel = models.find((entry) => entry.model === selectedRoute.model
        && entry.provider === selectedRoute.provider && entry.endpoint === selectedRoute.endpoint);
      const planned = await request("tasks.plan", {
        title: `Side chat · ${instruction.trim().slice(0, 160)}`,
        instruction: project.instructions ? `${instruction.trim()}\n\nProject instructions:\n${project.instructions}` : instruction.trim(),
        environment: "local",
        projectId,
        conversationId,
        responseMode: "coding",
        model: selectedRoute.model,
        modelProvider: selectedRoute.provider,
        ...(typeof selectedModel?.sizeBytes === "number" ? { modelSizeBytes: selectedModel.sizeBytes } : {}),
        ...(typeof selectedModel?.contextLength === "number" ? { modelContextLength: selectedModel.contextLength } : {}),
        requiresApproval: false,
      });
      if (!planned.ok) throw new Error(planned.error?.message ?? "The side chat task could not be planned.");
      const taskId = (planned.result as { id?: string }).id;
      if (!taskId) throw new Error("The side chat task did not return an ID.");
      const queued = await request("tasks.queue", { id: taskId });
      if (!queued.ok) throw new Error(queued.error?.message ?? "The side chat task could not be queued.");
      const started = await request("tasks.execute", { id: taskId });
      if (!started.ok) throw new Error(started.error?.message ?? "The side chat task could not start.");
      setError(null);
      await loadTaskState();
      return taskId;
    } catch (taskError) {
      setError(taskError instanceof Error ? taskError.message : "The side chat task could not start.");
      return null;
    } finally {
      setTaskBusy(null);
    }
  };
  const scheduleTask = async (draft: ScheduledTaskDraft) => { if (retiredSelection) { setError(RETIRED_LOCAL_SELECTION_ERROR); return false; } setTaskBusy("schedule"); const response = await request("scheduled.create", draft as unknown as Record<string, unknown>); setTaskBusy(null); if (!response.ok) { setError(response.error?.message ?? "Scheduled task could not be created."); return false; } await loadTaskState(); setError(null); return true; };
  const previewScheduledTask = async (prompt: string, workspaceMode: "ChatBot" | "Coding Agent" = "ChatBot") => {
    if (!prompt.trim() || prompt.length > 6_000) { setError("Enter a prompt under 6,000 characters to preview it."); return null; }
    const modelError = localModelRouteError({ provider, endpoint, model }, retiredSelection, modelRoutePending);
    if (modelError) { setError(modelError); return null; }
    setTaskBusy("schedule-preview");
    try {
      const response = await request("chat.complete", { provider, endpoint, model, messages: [{ role: "system", content: "Preview this scheduled request once. Do not use tools, edit files, or save a conversation." }, { role: "user", content: prompt.trim() }], responseMode: workspaceMode === "Coding Agent" ? "coding" : "think", maxTokens: 1200 });
      if (!response.ok) throw new Error(response.error?.message ?? "The schedule preview could not complete.");
      const content = (response.result as { content?: unknown } | undefined)?.content;
      if (typeof content !== "string" || !content.trim()) throw new Error("The configured model returned an empty preview.");
      setError(null);
      return content;
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : "The schedule preview could not complete.");
      return null;
    } finally { setTaskBusy(null); }
  };
  const transitionScheduledTask = async (id: string, operation: "pause" | "resume" | "cancel" | "runNow" | "resolveMissed", choice?: "run_once" | "skip") => { setTaskBusy(id); const response = await request(`scheduled.${operation}`, { id, ...(choice ? { choice } : {}) }); setTaskBusy(null); if (!response.ok) { setError(response.error?.message ?? "Scheduled task could not be updated."); return false; } await loadTaskState(); return true; };
  const planTask = async (title: string, instruction: string, environment: TaskEnvironment, conversationId?: string | null, requiresApproval = true, projectId?: string | null, gitHubIssueUrl?: string | null, acceptanceCriteria?: string | null) => { if (retiredSelection || isRetiredLocalProvider(hostCodingPreference?.provider)) { setError(RETIRED_LOCAL_SELECTION_ERROR); return false; } setTaskBusy("planning"); const response = await request("tasks.plan", { title, instruction, environment, conversationId: conversationId ?? null, projectId: projectId ?? null, requiresApproval, gitHubIssueUrl: gitHubIssueUrl ?? null, acceptanceCriteria: acceptanceCriteria ?? null }); setTaskBusy(null); if (!response.ok) { setError(response.error?.message ?? "Task could not be planned."); return false; } setError(null); await loadTaskState(false); return true; };
  const loadMemory = async (query?: string) => {
    const requestId = ++memoryRequestRef.current;
    const isCurrentRequest = () => memoryRequestRef.current === requestId;
    setMemoryLoading(true);
    setMemoryError(null);
    try {
      const normalizedQuery = query?.trim();
      const response = await request(normalizedQuery ? "memory.search" : "memory.list", normalizedQuery ? { query: normalizedQuery } : undefined);
      if (!isCurrentRequest()) return;
      if (!response.ok) throw new Error(response.error?.message ?? "Memory could not be loaded.");
      setMemoryEntries((response.result as MemoryEntry[]) ?? []);
    } catch (loadError) {
      if (isCurrentRequest()) setMemoryError(loadError instanceof Error ? loadError.message : "Memory could not be loaded.");
    } finally {
      if (isCurrentRequest()) setMemoryLoading(false);
    }
  };
  const saveMemory = async (content: string, scope: string, tags: string, id?: string) => {
    const requestId = ++memoryRequestRef.current;
    const isCurrentRequest = () => memoryRequestRef.current === requestId;
    setMemoryBusy(true);
    const response = await request("memory.save", { ...(id ? { id } : {}), content, scope, source: "user", approvalId: `electron-${Date.now()}`, tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
    if (!isCurrentRequest()) return true;
    setMemoryBusy(false);
    if (!response.ok) { setError(response.error?.message ?? "Memory could not be saved."); return false; }
    await loadMemory();
    return true;
  };
  const toggleMemory = async (entry: MemoryEntry) => {
    const requestId = ++memoryRequestRef.current;
    const isCurrentRequest = () => memoryRequestRef.current === requestId;
    setMemoryBusy(true);
    const response = await request("memory.enabled", { id: entry.id, enabled: !entry.enabled });
    if (!isCurrentRequest()) return;
    setMemoryBusy(false);
    if (!response.ok) setError(response.error?.message ?? "Memory state could not be changed.");
    else await loadMemory();
  };
  const removeMemory = async (entry: MemoryEntry) => {
    const requestId = ++memoryRequestRef.current;
    const isCurrentRequest = () => memoryRequestRef.current === requestId;
    setMemoryBusy(true);
    const response = await request("memory.remove", { id: entry.id });
    if (!isCurrentRequest()) return true;
    setMemoryBusy(false);
    if (!response.ok) { setError(response.error?.message ?? "Memory could not be removed."); return false; }
    await loadMemory();
    return true;
  };
  const exportMemory = async () => { const response = await request("memory.export"); if (!response.ok) { setError(response.error?.message ?? "Memory export failed."); return; } const result = response.result as { fileName: string; json: string }; const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([result.json], { type: "application/json" })); link.download = result.fileName; link.click(); URL.revokeObjectURL(link.href); };
  const loadCorpus = async (query?: string, scope = "all") => {
    const requestId = ++corpusRequestRef.current;
    const isCurrentRequest = () => corpusRequestRef.current === requestId;
    setCorpusLoading(true);
    setCorpusError(null);
    try {
      const scoped = scope !== "all" ? { scope } : {};
      const normalizedQuery = query?.trim();
      const response = await request(normalizedQuery ? "corpus.search" : "corpus.list", normalizedQuery ? { query: normalizedQuery, ...scoped } : scoped);
      if (!isCurrentRequest()) return;
      if (!response.ok) throw new Error(response.error?.message ?? "Document corpus could not be loaded.");
      const result = response.result as Array<CorpusDocument | { document: CorpusDocument }>;
      setCorpusDocuments(result.map((item) => "document" in item ? item.document : item));
    } catch (loadError) {
      if (isCurrentRequest()) setCorpusError(loadError instanceof Error ? loadError.message : "Document corpus could not be loaded.");
    } finally {
      if (isCurrentRequest()) setCorpusLoading(false);
    }
  };
  const saveCorpus = async (title: string, source: string, content: string, tags: string, scope: string, id?: string) => {
    const requestId = ++corpusRequestRef.current;
    const isCurrentRequest = () => corpusRequestRef.current === requestId;
    setCorpusLoading(true);
    setCorpusError(null);
    try {
      const response = await request("corpus.upsert", { ...(id ? { id } : {}), title, source, content, scope, tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean) });
      if (!isCurrentRequest()) return true;
      if (!response.ok) throw new Error(response.error?.message ?? "Document could not be added to the local corpus.");
      await loadCorpus(undefined, scope);
      return true;
    } catch (saveError) {
      if (isCurrentRequest()) setCorpusError(saveError instanceof Error ? saveError.message : "Document could not be added to the local corpus.");
      return false;
    } finally {
      if (isCurrentRequest()) setCorpusLoading(false);
    }
  };
  const removeCorpus = async (document: CorpusDocument) => {
    const requestId = ++corpusRequestRef.current;
    const isCurrentRequest = () => corpusRequestRef.current === requestId;
    setCorpusLoading(true);
    setCorpusError(null);
    try {
      const response = await request("corpus.remove", { id: document.id });
      if (!isCurrentRequest()) return true;
      if (!response.ok) throw new Error(response.error?.message ?? "Document could not be removed from the local corpus.");
      await loadCorpus();
      return true;
    } catch (removeError) {
      if (isCurrentRequest()) setCorpusError(removeError instanceof Error ? removeError.message : "Document could not be removed from the local corpus.");
      return false;
    } finally {
      if (isCurrentRequest()) setCorpusLoading(false);
    }
  };
  const importCorpus = async (scope: string) => { const response = await request("workspace.pickFiles"); if (!response.ok) { setCorpusError(response.error?.message ?? "Local files could not be selected."); return; } const attachments = (response.result as { attachments?: Array<{ fileName: string; mediaType?: string | null; content: string }> }).attachments ?? []; if (!attachments.length) return; setCorpusLoading(true); setCorpusError(null); try { for (const attachment of attachments) { if (attachment.mediaType?.startsWith("image/")) throw new Error(`${attachment.fileName}: OCR is not available in the local corpus yet; add extracted text instead.`); let content = attachment.content; if (attachment.fileName.toLowerCase().endsWith(".pdf")) { const extracted = await request("workspace.attachment.extract", { fileName: attachment.fileName, content }); if (!extracted.ok) throw new Error(extracted.error?.message ?? `Could not extract ${attachment.fileName}.`); content = (extracted.result as { content?: string }).content ?? ""; } await request("corpus.upsert", { title: attachment.fileName, source: attachment.fileName, content, scope, tags: [attachment.fileName.toLowerCase().endsWith(".pdf") ? "pdf" : "imported"] }); } await loadCorpus(undefined, scope); } catch (importError) { setCorpusError(importError instanceof Error ? importError.message : "Local files could not be imported."); } finally { setCorpusLoading(false); } };
  const discoverModels = async (): Promise<boolean> => {
    if (!isLocalEndpoint(endpoint)) { setError(LOCAL_ENDPOINT_ERROR); return false; }
    const requestedProvider = provider;
    const requestedEndpoint = endpoint;
    const requestId = ++modelDiscoveryRequestRef.current;
    const isCurrentRequest = () => modelDiscoveryRequestRef.current === requestId
      && providerRef.current === requestedProvider
      && endpointRef.current === requestedEndpoint;
    return runModelDiscoveryRequest({
      request: () => request("models.list", { provider: requestedProvider, endpoint: requestedEndpoint }),
      isCurrent: isCurrentRequest,
      onModels: (inventory) => { setModels(withoutRetiredLocalModels(inventory)); setError(null); },
      onError: setError,
    });
  };
  const activeModelPullId = useRef<string | null>(null);
  const modelPullRequestRef = useRef(0);
  useEffect(() => {
    const operationId = activeModelPullId.current;
    if (!operationId) return;
    modelPullRequestRef.current += 1;
    activeModelPullId.current = null;
    void request("models.pull.cancel", { id: operationId }).catch(() => undefined);
  }, [endpoint, provider, request]);
  const pullModel = async (modelId: string, onProgress: (message: string) => void): Promise<boolean> => {
    const pullEndpoint = endpoint;
    const pullProvider = provider;
    const requestId = ++modelPullRequestRef.current;
    const isCurrentPull = () => modelPullRequestRef.current === requestId
      && endpointRef.current === pullEndpoint
      && providerRef.current === pullProvider;
    if (!isLocalEndpoint(pullEndpoint) || pullProvider !== "Ollama") { if (isCurrentPull()) setError("Model downloads are currently available only through a local Ollama endpoint."); return false; }
    const started = await request("models.pull.start", { endpoint: pullEndpoint, model: modelId });
    if (!isCurrentPull()) return false;
    if (!started.ok) { setError(started.error?.message ?? "Local model download could not start."); return false; }
    const operationId = (started.result as { id?: string }).id;
    if (!operationId) { setError("Local model download did not return an operation ID."); return false; }
    if (!isCurrentPull()) { await request("models.pull.cancel", { id: operationId }).catch(() => undefined); return false; }
    activeModelPullId.current = operationId;
    for (let attempt = 0; attempt < 600; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 500));
      if (!isCurrentPull()) return false;
      const status = await request("models.pull.status", { id: operationId });
      if (!isCurrentPull()) return false;
      if (!status.ok) { setError(status.error?.message ?? "Local model download status was unavailable."); activeModelPullId.current = null; return false; }
      const result = status.result as { status: string; progress?: string[]; error?: string };
      for (const message of result.progress ?? []) onProgress(message);
      if (result.status === "completed") { setError(null); activeModelPullId.current = null; return true; }
      if (result.status === "failed" || result.status === "cancelled") { setError(result.error ?? "Local model download did not complete."); activeModelPullId.current = null; return false; }
    }
    if (!isCurrentPull()) return false;
    setError("Local model download timed out; the local operation may still be running.");
    return false;
  };
  const cancelModelPull = async (): Promise<boolean> => {
    const id = activeModelPullId.current;
    if (!id) return false;
    const requestId = modelPullRequestRef.current;
    const cancelEndpoint = endpointRef.current;
    const cancelProvider = providerRef.current;
    const response = await request("models.pull.cancel", { id });
    if (activeModelPullId.current !== id || modelPullRequestRef.current !== requestId || endpointRef.current !== cancelEndpoint || providerRef.current !== cancelProvider) return false;
    if (!response.ok) { setError(response.error?.message ?? "Local model cancellation failed."); return false; }
    setError(null);
    return true;
  };
  const compareModel = async (selectedModel: Model, prompt: string): Promise<string> => {
    if (isRetiredLocalSelection(selectedModel.provider, selectedModel.model)) throw new Error(RETIRED_LOCAL_SELECTION_ERROR);
    const selectedProvider = exactLocalProvider(selectedModel.provider);
    const selectedModelId = selectedModel.model.trim();
    if (!selectedProvider || !selectedModelId) {
      throw new Error("Choose a known local model from Models to compare.");
    }
    const selectedEndpoint = selectedModel.endpoint?.trim() || "";
    if (!selectedEndpoint || !isLocalEndpoint(selectedEndpoint)) throw new Error(LOCAL_ENDPOINT_ERROR);
    const response = await request("chat.complete", {
      provider: selectedProvider, endpoint: selectedEndpoint, model: selectedModelId,
      modelContextLength: selectedModel.contextLength ?? null, messages: [{ role: "user", content: prompt }],
      responseMode: "think", maxTokens: 1200, requireExactRoute: true,
    });
    if (!response.ok) throw new Error(response.error?.message ?? "The selected model could not complete the comparison.");
    const receipt = response.result as { content?: unknown; provider?: unknown; model?: unknown; endpoint?: unknown; fallback?: unknown } | undefined;
    if (receipt?.provider !== selectedProvider || receipt.model !== selectedModelId
      || receipt.endpoint !== selectedEndpoint || receipt.fallback !== false) {
      throw new Error("The reply did not match the selected model and runtime. It was left out of this comparison.");
    }
    if (typeof receipt.content !== "string" || !receipt.content.trim()) throw new Error("The selected model returned no usable response.");
    return receipt.content;
  };
  const saveSettings = async () => { const selectedProvider = localProviderOrFallback(provider); if (!isLocalEndpoint(endpoint) || !isLocalEndpoint(imageEndpoint)) { setError(LOCAL_ENDPOINT_ERROR); return false; } const response = await request("settings.save", { ...(retiredSelection ? {} : { provider: selectedProvider, model }), endpoint, comfyEndpoint: imageEndpoint, imageWorkflow, threeDWorkflow, ...(retiredSubagentSelection ? {} : { subagentModel, subagentModelProvider, subagentModelSizeBytes, subagentModelContextLength }), ollamaContextWindowTokens, localRamBudgetBytes, localGpuBudgetBytes, taskQueuePolicy, themeMode, accentColor, interfaceDensity: density, backdropPreset: backdrop, reduceMotion, developerMode, memoryInjectionEnabled, smartPromptRewritingEnabled }); if (!response.ok) { setError(response.error?.message ?? "Workspace settings could not be saved."); return false; } if (!retiredSelection) { localStorage.setItem("skai.provider", selectedProvider); localStorage.setItem("skai.model", model); } localStorage.setItem("skai.endpoint", endpoint); localStorage.setItem("skai.themeMode", themeMode); localStorage.setItem("skai.accentColor", accentColor); localStorage.setItem("skai.density", density); localStorage.setItem("skai.backdrop", backdrop); localStorage.setItem("skai.reduceMotion", String(reduceMotion)); localStorage.setItem("skai.smartPromptRewriting", String(smartPromptRewritingEnabled)); localStorage.setItem("skai.imageEndpoint", imageEndpoint); localStorage.setItem("skai.imageWorkflow", imageWorkflow); localStorage.setItem("skai.threeDWorkflow", threeDWorkflow); localStorage.setItem("skai.imageProvider", imageProvider); setError(null); return true; };
  const activeVisualRun = useRef<VisualRun | null>(null);
  const beginVisualRun = (context: VisualRoute): VisualRun | null => {
    if (activeVisualRun.current) return null;
    const run: VisualRun = { context, id: null, stopRequested: false, stopAccepted: false, stopError: null, stopAttempt: null, terminal: false };
    activeVisualRun.current = run;
    setImageBusy(true);
    setImageCancelRequested(false);
    setImageProgress([]);
    setError(null);
    return run;
  };
  const finishVisualRun = (run: VisualRun) => {
    if (activeVisualRun.current !== run) return;
    activeVisualRun.current = null;
    setImageBusy(false);
    setImageCancelRequested(false);
  };
  const failVisualRun = (run: VisualRun, error: string): VisualRunFailure => {
    if (activeVisualRun.current === run) setError(error);
    return { status: "failed", error };
  };
  const cancelVisualRun = async (run: VisualRun): Promise<boolean> => {
    if (activeVisualRun.current !== run || run.terminal) return false;
    if (run.stopAccepted) return true;
    if (run.stopAttempt) return run.stopAttempt;
    run.stopRequested = true;
    setImageCancelRequested(true);
    if (!run.id) return true; // Startup owns the eventual ID; don't infer a target.
    const id = run.id;
    const previousStopError = run.stopError;
    run.stopError = null;
    const attempt = (async () => {
      try {
        const response = await request("image.generate.cancel", { id });
        if (!response.ok) throw new Error(response.error?.message ?? "The local runtime rejected the stop request.");
        const receipt = response.result as { id?: unknown } | undefined;
        if (receipt?.id !== undefined && receipt.id !== id) throw new Error("The runtime returned a different generation ID.");
        run.stopAccepted = true;
        if (activeVisualRun.current === run && !run.terminal && previousStopError) {
          setError((current) => current === previousStopError ? null : current);
        }
        return true;
      } catch (error) {
        run.stopError = "Could not stop generation: " + (error instanceof Error ? error.message : "Cancellation was not confirmed.");
        if (activeVisualRun.current === run && !run.terminal) {
          setImageCancelRequested(false);
          setError(run.stopError);
        }
        return false;
      }
    })();
    run.stopAttempt = attempt;
    try { return await attempt; }
    finally { if (run.stopAttempt === attempt) run.stopAttempt = null; }
  };
  const visualRouteChanged = (context: VisualRoute): boolean => imageEndpointRef.current !== context.endpoint
    || (context.kind === "3d"
      ? threeDWorkflowRef.current !== context.workflow
      : imageProviderRef.current !== context.provider || (context.usesWorkflow && imageWorkflowRef.current !== context.workflow));
  const waitForVisualResult = async (
    run: VisualRun,
    method: "image.generate.start" | "asset.generate3d.start",
    params: Record<string, unknown>,
  ): Promise<{ id: string; result: VisualHostStatus } | VisualRunFailure | { status: "cancelled" }> => {
    const started = await request(method, params);
    if (activeVisualRun.current !== run) return { status: "cancelled" };
    if (!started.ok) {
      const message = started.error?.message ?? "Generation failed to start.";
      return failVisualRun(run, run.stopRequested ? "Could not confirm the stop request: " + message : message);
    }
    const id = (started.result as { id?: unknown } | undefined)?.id;
    if (typeof id !== "string" || !id.trim()) {
      return failVisualRun(run, run.stopRequested
        ? "Could not confirm the stop request: generation did not return an operation ID."
        : "Generation did not return an operation ID.");
    }
    run.id = id; // Only this start response may bind this run's eventual operation ID.
    if (run.stopRequested || visualRouteChanged(run.context)) await cancelVisualRun(run);
    while (activeVisualRun.current === run) {
      await new Promise((resolve) => window.setTimeout(resolve, 500));
      if (activeVisualRun.current !== run) return { status: "cancelled" };
      const status = await request("image.generate.status", { id });
      if (activeVisualRun.current !== run) return { status: "cancelled" };
      if (!status.ok) {
        const message = status.error?.message ?? "Generation status was unavailable.";
        return failVisualRun(run, run.stopRequested ? "Could not confirm the stop request: " + message : message);
      }
      const result = status.result as VisualHostStatus | null;
      if (!result || typeof result.status !== "string") return failVisualRun(run, run.stopRequested
        ? "Could not confirm the stop request: the runtime returned an invalid status." : "The runtime returned an invalid status.");
      if (result.id !== undefined && result.id !== id) {
        return failVisualRun(run, "The local runtime replied with a different generation ID.");
      }
      if (!run.stopRequested && visualRouteChanged(run.context)) {
        if (result.status === "running") await cancelVisualRun(run);
        else run.stopRequested = true; // Already terminal; discard output from the old route.
      }
      if (!run.stopRequested) setImageProgress(result.progress ?? []);
      if (result.status === "running") continue;
      run.terminal = true;
      if (result.status === "cancelled") return { status: "cancelled" };
      if (run.stopRequested) return failVisualRun(run, run.stopError
        ?? (result.status === "completed"
          ? "Generation finished before it could stop. Its output was not added."
          : result.error ?? "The stopped generation did not report a confirmed cancellation."));
      if (result.status === "failed") return failVisualRun(run, result.error ?? "Generation failed.");
      if (result.status !== "completed") return failVisualRun(run, "Generation ended without a completed result.");
      return { id, result };
    }
    return { status: "cancelled" };
  };
  useEffect(() => {
    const run = activeVisualRun.current;
    if (!run || run.stopRequested || run.terminal) return;
    if (visualRouteChanged(run.context)) void cancelVisualRun(run);
  }, [imageEndpoint, imageProvider, imageWorkflow, threeDWorkflow]);

  const generateImage = async (source?: import("../../shared/contracts").ChatAttachment, options?: { provider: "comfyui" | "diffusers"; prompt: string; workflow?: string; model?: string; seed?: number; width?: number; height?: number }): Promise<{ status: "completed" } | { status: "cancelled" } | { status: "failed"; error?: string }> => {
    const generationProvider = options?.provider ?? imageProvider;
    const generationPrompt = options?.prompt ?? imagePrompt;
    const sourceWorkflow = options?.workflow ?? imageWorkflow;
    const generationSeed = generationProvider === "comfyui" ? options?.seed : undefined;
    const generationWorkflow = generationProvider === "comfyui" ? generationSeed === undefined ? sourceWorkflow : sourceWorkflow.replaceAll("{{seed}}", String(generationSeed)) : "";
    const generationEndpoint = imageEndpoint;
    let workflowModel: string | undefined;
    let workflowWidth: number | undefined;
    let workflowHeight: number | undefined;
    if (generationProvider === "comfyui") {
      try {
        const graph = JSON.parse(sourceWorkflow) as Record<string, { inputs?: Record<string, unknown> }>;
        for (const node of Object.values(graph)) {
          const inputs = node?.inputs;
          if (!inputs) continue;
          if (!workflowModel && typeof inputs.ckpt_name === "string") workflowModel = inputs.ckpt_name;
          if (!workflowWidth && typeof inputs.width === "number") workflowWidth = inputs.width;
          if (!workflowHeight && typeof inputs.height === "number") workflowHeight = inputs.height;
        }
      } catch { /* Imported workflows are preserved as-authored; metadata stays partial when parsing fails. */ }
    }
    const generationModel = options?.model ?? (generationProvider === "diffusers" ? "Stable Diffusion Turbo" : workflowModel ?? "ComfyUI workflow");
    const generationWidth = options?.width ?? workflowWidth ?? (generationProvider === "diffusers" ? 512 : undefined);
    const generationHeight = options?.height ?? workflowHeight ?? (generationProvider === "diffusers" ? 512 : undefined);
    if (generationProvider === "comfyui" && !isLocalEndpoint(generationEndpoint)) {
      if (!activeVisualRun.current) setError(LOCAL_ENDPOINT_ERROR);
      return { status: "failed", error: LOCAL_ENDPOINT_ERROR };
    }
    const run = beginVisualRun({ kind: "image", provider: imageProvider, endpoint: generationEndpoint, workflow: sourceWorkflow, usesWorkflow: generationProvider === "comfyui" && options?.workflow === undefined });
    if (!run) return { status: "failed", error: "A visual generation is still running. Stop it or wait before starting another." };
    try {
      localStorage.setItem("skai.imageEndpoint", generationEndpoint);
      // Per-job options do not replace the user's saved Image defaults.
      if (!options) {
        localStorage.setItem("skai.imageProvider", imageProvider);
        localStorage.setItem("skai.imageWorkflow", imageWorkflow);
      }
      const finished = await waitForVisualResult(run, "image.generate.start", {
        provider: generationProvider,
        ...(generationProvider === "comfyui" ? { endpoint: generationEndpoint, workflow: generationWorkflow } : {}),
        ...(source ? { sourceImage: source.content, sourceImageMediaType: source.mediaType } : {}),
        prompt: generationPrompt,
      });
      if ("status" in finished) return finished;
      const { id: operationId, result } = finished;
      const outputs = result.images;
      if (!Array.isArray(outputs) || outputs.length === 0) {
        const message = "The local generation finished without returning any media. Check the workflow output, then retry.";
        setError(message);
        return { status: "failed", error: message };
      }
      const createdAt = new Date().toISOString();
      const imageSource = generationProvider === "comfyui" ? "comfyui" : "diffusers";
      const images: ImageHistoryEntry[] = outputs.map((image) => ({ ...image, operationId, mediaType: image.mediaType ?? "image", createdAt, provider: imageSource, origin: source ? "edited" : "generated", prompt: generationPrompt.trim(), model: generationModel, seed: generationSeed, width: generationWidth, height: generationHeight, ...(generationWorkflow ? { workflow: generationWorkflow } : {}) }));
      if (activeVisualRun.current !== run || run.stopRequested) return { status: "cancelled" };
      setGeneratedImages((current) => [...images, ...current].slice(0, 24));
      try {
        await saveImageHistory(images);
        setImageHistorySaveErrors((current) => { const next = { ...current }; delete next[operationId]; return next; });
      } catch (saveError) {
        setImageHistorySaveErrors((current) => ({ ...current, [operationId]: saveError instanceof Error ? saveError.message : "The generated media could not be saved locally." }));
      }
      return { status: "completed" };
    } catch (error) {
      return failVisualRun(run, error instanceof Error ? error.message : "Image generation failed.");
    } finally { finishVisualRun(run); }
  };
  const generate3DAsset = async (source: import("../../shared/contracts").ChatAttachment | undefined, prompt: string, workflow: string): Promise<boolean> => {
    if (!isLocalEndpoint(imageEndpoint)) { if (!activeVisualRun.current) setError(LOCAL_ENDPOINT_ERROR); return false; }
    if (!workflow.trim()) { if (!activeVisualRun.current) setError("Import a ComfyUI API workflow that produces a GLB before generating."); return false; }
    if (workflow.includes("{{image}}") && !source) { if (!activeVisualRun.current) setError("Add a source image for this TRELLIS.2 workflow."); return false; }
    const run = beginVisualRun({ kind: "3d", endpoint: imageEndpoint, workflow });
    if (!run) return false;
    setImageProgress(["Starting the local ComfyUI 3D workflow."]);
    try {
      const finished = await waitForVisualResult(run, "asset.generate3d.start", {
        endpoint: imageEndpoint, workflow, prompt: prompt.trim(),
        ...(source ? { sourceImage: source.content, sourceImageMediaType: source.mediaType } : {}),
        ...(coding.selectedProject?.id ? { projectId: coding.selectedProject.id } : {}),
      });
      if ("status" in finished || activeVisualRun.current !== run || run.stopRequested) return false;
      const { id: operationId, result } = finished;
      if (!result.assets?.length) throw new Error("ComfyUI finished without a GLB model.");
      const createdAt = new Date().toISOString();
      const assets: ImageHistoryEntry[] = result.assets.map((asset) => ({ url: asset.url, fileName: asset.fileName, operationId, mediaType: "model", createdAt, provider: "comfyui", prompt: prompt.trim(), model: "TRELLIS.2 / ComfyUI workflow", workflow, origin: "generated" }));
      setGeneratedImages((current) => [...assets, ...current].slice(0, 24));
      try { await saveImageHistory(assets); }
      catch (saveError) {
        setImageHistorySaveErrors((current) => ({ ...current, [operationId]: saveError instanceof Error ? saveError.message : "The generated model could not be saved locally." }));
      }
      return true;
    } catch (error) {
      failVisualRun(run, error instanceof Error ? error.message : "3D generation failed.");
      return false;
    } finally { finishVisualRun(run); }
  };
  const cancelImageGeneration = async (): Promise<boolean> => {
    const run = activeVisualRun.current;
    return run ? cancelVisualRun(run) : false;
  };
  const retryGeneratedMediaSave = async (operationId: string): Promise<boolean> => {
    const pending = generatedImages.filter((image) => image.operationId === operationId);
    if (pending.length === 0) return false;
    try {
      await saveImageHistory(pending);
      setImageHistorySaveErrors((current) => { const next = { ...current }; delete next[operationId]; return next; });
      return true;
    } catch (saveError) {
      setImageHistorySaveErrors((current) => ({ ...current, [operationId]: saveError instanceof Error ? saveError.message : "The generated media could not be saved locally." }));
      return false;
    }
  };
  const pickImageSource = async () => { const response = await request("workspace.pickFiles"); if (!response.ok) throw new Error(response.error?.message ?? "Image selection failed."); const attachments = (response.result as { attachments?: import("../../shared/contracts").ChatAttachment[] }).attachments ?? []; const source = attachments.find((item) => item.mediaType === "image/png" || item.mediaType === "image/jpeg"); if (!source) return null; return source; };
  const importImageWorkflow = async () => { const response = await request("workspace.pickFiles"); if (!response.ok) throw new Error(response.error?.message ?? "A local workflow file could not be selected."); const attachments = (response.result as { attachments?: Array<{ fileName: string; content: string }> }).attachments ?? []; const workflowFile = attachments.find((attachment) => /\.(json|json5)$/i.test(attachment.fileName)); if (!workflowFile) throw new Error("Choose a ComfyUI API workflow file (.json or .json5)."); let parsed: unknown; try { parsed = JSON.parse(workflowFile.content); } catch { throw new Error("The selected workflow is not valid JSON."); } if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("The selected workflow must be a JSON object."); return { name: workflowFile.fileName.replace(/\.(json|json5)$/i, ""), workflow: JSON.stringify(parsed, null, 2) }; };
  const routeState: AppRouteState = { route: workspaceRoute, workspaceTabId: activeWorkspaceTabId, sideChatRequest, conversations: chat.conversations, provider, model, retiredSelection, subagentModel, subagentModelProvider, subagentModelSizeBytes, subagentModelContextLength, responseMode: chat.responseMode, capacity, models, ollamaContextWindowTokens, localRamBudgetBytes, localGpuBudgetBytes, taskQueuePolicy, endpoint, messages: chat.messages, busy: chat.busy, runActivities: chat.runActivitiesByThread[chatRunActivityScopeKey(activeWorkspaceTabId, chat.conversationId)] ?? [], attachments: chat.attachments, queuedMessages: chat.queuedMessages, conversationId: chat.conversationId, conversationTitle: chat.activeConversation?.title ?? "New chat", pinned: chat.activeConversation?.pinned ?? false, archived: chat.activeConversation?.archived ?? false, projects: coding.projects, selectedProject: coding.selectedProject, projectFiles: coding.projectFiles, selectedFile: coding.selectedFile, filePreview: coding.filePreview, filePreviewError: coding.filePreviewError, fileDraft: coding.fileDraft, fileOriginal: coding.fileOriginal, fileSummary: coding.fileSummary, fileBusy: coding.fileBusy, fileUndoAvailable: coding.fileUndoAvailable, terminalBusy: coding.terminalBusy, terminalOutput: coding.terminalOutput, terminalExitCode: coding.terminalExitCode, gitStatus: coding.gitStatus, gitBusy: coding.gitBusy, gitDiff: coding.gitDiff, gitDiffBusy: coding.gitDiffBusy, gitCommitBusy: coding.gitCommitBusy, gitPullRequestBusy: coding.gitPullRequestBusy, projectChecks: coding.projectChecks, projectChecksBusy: coding.projectChecksBusy, projectCheckBusy: coding.projectCheckBusy, projectActivity: coding.projectActivity, projectActivityBusy: coding.projectActivityBusy, themeMode, accentColor, density, backdrop, reduceMotion, petVisible, petWander, petInteractionDemo, petCharacter, petSpriteDataUrl, developerMode, memoryInjectionEnabled, smartPromptRewritingEnabled, imageProvider, imageEndpoint, imagePrompt, imageWorkflow, imageBusy, imageCancelRequested, imageProgress, generatedImages, imageHistorySaveErrors, tasks, harnessAdapters: coding.harnessAdapters, scheduledTasks, taskBusy, tasksLoading, tasksError, memoryEntries, memoryBusy, memoryLoading, memoryError, corpusDocuments, corpusLoading, corpusError };
  routeState.threeDWorkflow = threeDWorkflow;
  const searchWorkspaceExtras = useCallback(async (query: string): Promise<WorkspaceSearchResult[]> => {
    const [conversationResponse, skillResponse, corpusResponse] = await Promise.all([
      request("conversations.search", { query, scope: "standard" }),
      request("skills.list"),
      request("corpus.search", { query, scope: "all", limit: 20 }),
    ]);
    if (!conversationResponse.ok) throw new Error(conversationResponse.error?.message ?? "Saved conversations could not be searched.");
    const results: WorkspaceSearchResult[] = [];
    for (const item of (conversationResponse.result as Array<WorkspaceSearchResult & { display?: string; messages?: Array<{ role: string; content: string }> }> ?? [])) {
      const matchingMessage = item.messages?.find((message) => message.content.toLowerCase().includes(query.toLowerCase()));
      results.push({ ...item, id: `chat:${item.id}`, type: "chat", conversationId: item.conversationId ?? item.id, detail: item.display ?? item.detail, content: matchingMessage?.content ?? item.content ?? item.display ?? "" });
    }
    if (skillResponse.ok) for (const item of (skillResponse.result as Array<{ id: string; name: string; description: string; category?: string }> ?? [])) {
      if (`${item.name} ${item.description} ${item.category ?? ""}`.toLowerCase().includes(query.toLowerCase())) results.push({ id: `skill:${item.id}`, type: "skill", title: item.name, detail: item.category ?? "Local skill", content: item.description });
    }
    if (corpusResponse.ok) for (const row of (corpusResponse.result as Array<{ id: string; title: string; source: string; content: string; updatedAtUtc?: string } | { document: { id: string; title: string; source: string; content: string; updatedAtUtc?: string } }> ?? [])) {
      const item = "document" in row ? row.document : row;
      results.push({ id: `reference:${item.id}`, type: "reference", title: item.title, detail: `Reference · ${item.source}`, content: item.content, updatedAt: item.updatedAtUtc });
    }
    const projects = [...coding.projects].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    for (let index = 0; index < projects.length; index += 4) {
      const batch = projects.slice(index, index + 4);
      const files = await Promise.all(batch.map(async (project) => {
        const response = await request("project.files", { id: project.id });
        if (!response.ok) return [];
        const payload = response.result as { files?: Array<{ relativePath: string; bytes: number; kind?: string }> };
        return (payload.files ?? []).filter((file) => file.relativePath.toLowerCase().includes(query.toLowerCase())).map((file) => ({ id: `file:${project.id}:${file.relativePath}`, type: "file" as const, title: file.relativePath, detail: `${project.name} · ${file.bytes.toLocaleString()} bytes · name/path match`, content: file.kind ?? "File", projectId: project.id, filePath: file.relativePath, updatedAt: project.updatedAt }));
      }));
      results.push(...files.flat());
    }
    return results;
  }, [coding.projects, request]);
  const openSearchFile = useCallback(async (project: DesktopProject, path: string) => {
    await coding.selectProject(project, false);
    onNavigate("coding");
    await coding.openProjectFile(path, false, project);
  }, [coding.openProjectFile, coding.selectProject, onNavigate]);

  const selectModel = (nextModel: Model) => {
    if (isRetiredLocalSelection(nextModel.provider, nextModel.model)) { setError(RETIRED_LOCAL_SELECTION_ERROR); return false; }
    if (!nextModel.model.trim()) return false;
    const selectedProvider = localProviderOrFallback(nextModel.provider, "Local API");
    applyModel(nextModel.model);
    applyProvider(selectedProvider);
    localStorage.setItem("skai.model", nextModel.model);
    localStorage.setItem("skai.provider", selectedProvider);
    if (nextModel.endpoint && isLocalEndpoint(nextModel.endpoint)) {
      applyEndpoint(nextModel.endpoint);
      localStorage.setItem("skai.endpoint", nextModel.endpoint);
    }
    setError(null);
    return true;
  };  const routeActions: AppRouteActions = { onNavigate, onSearchWorkspace: searchWorkspaceExtras, onOpenSearchFile: (project, path) => { void openSearchFile(project, path); }, onSelectProject: (project) => void coding.selectProject(project, false), onSelectConversation: selectConversation, onNewWorkspaceTab: openNewWorkspaceTab, onNewProjectThread: openNewProjectThread, onStartSubagent: startSubagentTask, onDelegateTask: delegateTask, onOpenTaskWorktree: openTaskWorktree, onSend: chat.sendMessage, onStop: chat.cancelMessage, onRewritePrompt: chat.rewritePrompt, onStartTemporaryChat: () => chat.startNewChat(activeWorkspaceTabId), onQueue: chat.queueMessage, onRemoveQueued: chat.removeQueuedMessage, onUpdateQueued: chat.updateQueuedMessage, onMoveQueued: chat.moveQueuedMessage, onAttach: chat.pickAttachments, onFilesDropped: chat.importDroppedFiles, onRemoveAttachment: (index) => chat.setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index)), onSetAttachments: (attachments) => chat.setAttachments(attachments), onModelChange: selectModel, onCompareModel: compareModel, onImageIntent: (prompt) => { setImagePrompt(prompt); onNavigate("images"); }, onResponseModeChange: chat.setResponseMode, onProviderChange: (nextProvider) => { if (isRetiredLocalProvider(nextProvider)) { markRetiredSelection(); return; } const selectedProvider = localProviderOrFallback(nextProvider); applyProvider(selectedProvider); localStorage.setItem("skai.provider", selectedProvider); if (!isLocalEndpoint(endpoint)) applyEndpoint(defaultEndpoint); }, onExportConversations: chat.exportConversations, onPreviewConversationImport: chat.previewConversationImport, onApplyConversationImport: chat.applyConversationImport, onFork: () => void chat.forkConversation(), onForkFromMessage: (index) => void chat.forkConversation(index), onRetryMessage: (index, retryModel) => void chat.retryMessage(index, retryModel), onRetryLocalArtifact: (index) => void chat.retryLocalArtifactRun(index), onRestoreConversationMessages: (messages) => chat.restoreConversationMessages(messages), onEditMessage: chat.editMessage, onTogglePinned: () => void chat.updateConversationMetadata({ pinned: !(chat.activeConversation?.pinned ?? false) }), onArchive: () => void chat.updateConversationMetadata({ archived: !(chat.activeConversation?.archived ?? false) }), onRenameConversation: (title) => chat.updateConversationMetadata({ title }), onPickFolder: coding.pickProjectFolder, onSaveProject: coding.saveProject, onOpenProject: openProjectTab, onOpenFile: (path) => void coding.openProjectFile(path), onCloseFile: () => void coding.closeProjectFile(), onDraftChange: coding.setFileDraft, onSaveFile: coding.saveProjectFile, onUndoFile: () => void coding.undoProjectFile(), onRunTerminal: (projectId, command, cwd) => void coding.runTerminal(projectId, command, cwd), onRefreshGitStatus: () => void coding.refreshGitStatus(), onLoadGitDiff: (paths) => void coding.loadGitDiff(paths), onCommitGitChanges: coding.commitGitChanges, onPlanTask: planTask, onTaskAction: (id, operation) => void transitionTask(id, operation), onSettingsChange: (key, value) => { if (key === "themeMode") setThemeMode(value as ThemeMode); if (key === "accentColor") setAccentColor(String(value)); if (key === "density") setDensity(String(value)); if (key === "backdrop") setBackdrop(String(value)); if (key === "reduceMotion") setReduceMotion(Boolean(value)); if (key === "petVisible") applyPetVisibilityPreference(Boolean(value), localStorage, setPetVisible, window.skaiAgent?.pet); if (key === "petCharacter") setPetCharacter(String(value)); if (key === "petWander") setPetWander(Boolean(value)); if (key === "petInteractionDemo") setPetInteractionDemo(Boolean(value)); if (key === "petSpriteDataUrl") { setPetSpriteDataUrl(String(value)); localStorage.setItem("skai.pet.sprite", String(value)); } if (key === "developerMode") setDeveloperMode(Boolean(value)); if (key === "memoryInjectionEnabled") setMemoryInjectionEnabled(Boolean(value)); if (key === "smartPromptRewritingEnabled") setSmartPromptRewritingEnabled(Boolean(value)); if (key === "provider") { const rawProvider = String(value); if (isRetiredLocalProvider(rawProvider)) { markRetiredSelection(); return; } const nextProvider = localProviderOrFallback(rawProvider, "Local API"); if (nextProvider !== provider) { modelDiscoveryRequestRef.current += 1; setModels([]); } applyProvider(nextProvider); } if (key === "model") { applyModel(String(value)); } if (key === "endpoint") { const nextEndpoint = String(value); if (nextEndpoint !== endpoint) { modelDiscoveryRequestRef.current += 1; setModels([]); } applyEndpoint(nextEndpoint); localStorage.setItem("skai.endpoint", nextEndpoint); } if (key === "ollamaContextWindowTokens") { const parsed = Number(value); if ([0, 32768, 131072, 1048576].includes(parsed)) setOllamaContextWindowTokens(parsed); } if (key === "localRamBudgetBytes") { const parsed = Number(value); if (Number.isFinite(parsed) && parsed >= 0) setLocalRamBudgetBytes(parsed); } if (key === "localGpuBudgetBytes") { const parsed = Number(value); if (Number.isFinite(parsed) && parsed >= 0) setLocalGpuBudgetBytes(parsed); } }, onSaveSettings: saveSettings, onDiscoverModels: discoverModels, onPullModel: pullModel, onSelectModel: (nextModel) => { if (selectModel(nextModel)) onNavigate("chat"); }, onImageChange: (key, value) => { if (key === "provider") { const next = value === "diffusers" ? "diffusers" : "comfyui"; setImageProvider(next); localStorage.setItem("skai.imageProvider", next); } if (key === "endpoint") setImageEndpoint(value); if (key === "prompt") setImagePrompt(value); if (key === "workflow") setImageWorkflow(value); }, onRefreshHarnessAdapters: coding.refreshHarnessAdapters, onGenerateImage: (source, options) => generateImage(source, options), onGenerate3D: generate3DAsset, onRetryGeneratedMediaSave: retryGeneratedMediaSave, onRetryWorkbench: () => void loadWorkbench(), onTransitionTask: (id, operation) => void transitionTask(id, operation), onSteerTask: steerTask, onExecuteTask: (id) => void executeTask(id), onScheduleTask: scheduleTask, onPreviewScheduledTask: previewScheduledTask, onTransitionScheduledTask: transitionScheduledTask, onRetryMemory: () => void loadMemory(), onSearchMemory: (query) => void loadMemory(query), onSaveMemory: saveMemory, onToggleMemory: (entry) => void toggleMemory(entry), onRemoveMemory: removeMemory, onExportMemory: () => void exportMemory(), onRunProjectCommand: (projectId, command, cwd) => void coding.runTerminal(projectId, command, cwd), onRunProjectPreflight: runProjectPreflight };

  const onImageChange = routeActions.onImageChange;
  routeState.benchmarkByKey = benchmarkByKey;
  routeState.onBenchmarkSaved = (key, measurement) => setBenchmarkByKey((current) => ({ ...current, [key]: measurement }));
  routeActions.onImageChange = (key, value) => { onImageChange(key, value); if (key === "threeDWorkflow") { setThreeDWorkflow(value); localStorage.setItem("skai.threeDWorkflow", value); } };
  routeState.personas = personas;
  routeActions.onImportCorpus = (scope) => void importCorpus(scope);
  routeActions.onSearchCorpus = (query, scope) => void loadCorpus(query, scope);
  routeActions.onSaveCorpus = saveCorpus;
  routeActions.onRemoveCorpus = removeCorpus;
  routeActions.onPickImageSource = pickImageSource;
  routeActions.onCancelModelPull = cancelModelPull;
  routeActions.onPushGitChanges = coding.pushGitChanges;
  routeActions.onCreateGitPullRequest = coding.createGitPullRequest;
  routeActions.onLoadProjectChecks = coding.loadProjectChecks; routeActions.onLoadProjectActivity = coding.loadProjectActivity;
  routeActions.onRunProjectCheck = async (projectId, taskId, checkId) => { const result = await coding.runProjectCheck(projectId, taskId, checkId); await loadTaskState(false); return result; };
  routeActions.onStartTerminalSession = coding.startTerminalSession;
  routeActions.onWriteTerminalSession = coding.writeTerminalSession;
  routeActions.onRefreshTerminalSession = coding.refreshTerminalSession;
  routeActions.onCloseTerminalSession = coding.closeTerminalSession;
  routeActions.onDiscoverModels = discoverModels;
  routeActions.onImportWorkflow = importImageWorkflow;
  routeActions.onCancelImageGeneration = cancelImageGeneration;
  routeActions.onRetryGeneratedMediaSave = retryGeneratedMediaSave;
  return { routeState, routeActions, route, settingsReturnRoute, settingsPersona: settingsReturn?.persona ?? null, workspaceTabs, activeWorkspaceTabId, canRestoreWorkspaceTab, openNewWorkspaceTab, openNewProjectThread, openSideChat, sideChatRequest, selectWorkspaceTab, closeWorkspaceTab, closeWorkspaceTabs, reorderWorkspaceTab, restoreWorkspaceTab, connection, health, error, dismissError, retryConnection, conversations: chat.conversations, agentMode, openHomeMode: workspaceSession.openHomeMode, conversationQuery, setConversationQuery, sidebarWidth, resizeSidebar, commandOpen, openCommandPalette, closeCommandPalette, startNewChat, selectConversation, updateConversationMetadata: (id, patch) => chat.updateConversationMetadata(patch, id), onNavigate, canGoBack: navigation.index > 0, canGoForward: navigation.index < navigation.length - 1, goBack, goForward, petVisible, petWander, petInteractionDemo, setPetVisible, setPetWander };
}
