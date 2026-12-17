import { canFollowCompanionVoiceReturn, readVoiceReturn, rememberVoiceReturn, takeVoiceReturn } from "./voiceReturn";
import { navigatePersonaWorkshop } from "./navigation";
import { lazy, Suspense, useEffect, useState } from "react";
import { createSupportSessionStore } from "../features/support/supportSessionStore";
import { isolateCompanionDisplayName } from "../features/companion/companionIdentity";
import { useCompanionDisplayName } from "../features/companion/useCompanionDisplayName";
import type { ChatAttachment, DesktopConversation, DesktopGitDiff, DesktopGitStatus, DesktopHarnessAdapter, DesktopPersona, DesktopProject, DesktopProjectActivityEvent, DesktopProjectCheck, DesktopProjectFile, DesktopProjectPreflight, DesktopProjectPreview, DesktopQueuedMessage, DesktopScheduledTask, DesktopTask, DesktopTaskWorkerDraft, LocalCapacitySnapshot, RuntimeHealth, ScheduledTaskDraft, TaskEnvironment } from "../../shared/contracts";
import type { ChatResponseMode, ConversationImportPreview } from "../features/chat/useChatWorkspace";
import type { ChatRunActivity } from "../features/chat/chatRunActivity";
import type { CorpusDocument, MemoryEntry, Message, Model, Route, ThemeMode } from "./types";
import type { WorkspaceSearchResult } from "../features/search/WorkspaceSearchPage";
import type { BenchmarkMeasurement } from "../features/catalog/benchmarkPresentation";
import { companionProjectThreads } from "../features/companion/companionDeskThreadChoices";

const ChatPage = lazy(() => import("../features/chat/ChatPage").then((module) => ({ default: module.ChatPage })));
const ComparePage = lazy(() => import("../features/chat/ComparePage").then((module) => ({ default: module.ComparePage })));
const CodingPage = lazy(() => import("../features/coding/CodingPage").then((module) => ({ default: module.CodingPage })));
const ImagesPage = lazy(() => import("../features/catalog/ImagesPage").then((module) => ({ default: module.ImagesPage })));
const ModelsPage = lazy(() => import("../features/catalog/ModelsPage").then((module) => ({ default: module.ModelsPage })));
const MemoryPage = lazy(() => import("../features/memory/MemoryPage").then((module) => ({ default: module.MemoryPage })));
const SettingsPage = lazy(() => import("../features/settings/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const TerminalPage = lazy(() => import("../features/terminal/TerminalPage").then((module) => ({ default: module.TerminalPage })));
const UsagePage = lazy(() => import("../features/usage/UsagePage").then((module) => ({ default: module.UsagePage })));
const PluginsPage = lazy(() => import("../features/catalog/PluginsPage").then((module) => ({ default: module.PluginsPage })));
const VoiceWorkbench = lazy(() => import("../features/catalog/VoiceWorkbench").then((module) => ({ default: module.VoiceWorkbench })));
const PetWorkshopPage = lazy(() => import("../features/pets/PetWorkshopPage").then((module) => ({ default: module.PetWorkshopPage })));
const PersonaWorkshopPage = lazy(() => import("../features/personas/PersonaWorkshopPage").then((module) => ({ default: module.PersonaWorkshopPage })));
const SkaiSupportPage = lazy(() => import("../features/support/SkaiSupportPage").then((module) => ({ default: module.SkaiSupportPage })));
const CompanionPage = lazy(() => import("../features/companion/CompanionPage").then((module) => ({ default: module.CompanionPage })));
const ScheduledPage = lazy(() => import("../features/tasks/ScheduledPage").then((module) => ({ default: module.ScheduledPage })));
const VideoPage = lazy(() => import("../features/video/VideoPage").then((module) => ({ default: module.VideoPage })));
const OnboardingPage = lazy(() => import("../features/onboarding/OnboardingPage").then((module) => ({ default: module.OnboardingPage })));
const WorkspaceSearchPage = lazy(() => import("../features/search/WorkspaceSearchPage").then((module) => ({ default: module.WorkspaceSearchPage })));

export type AppRouteState = {
  route: Route;
  connection?: "checking" | "ready" | "error";
  health?: RuntimeHealth | null;
  workspaceTabId: string;
  sideChatRequest: number;
  conversations: DesktopConversation[];
  personas?: DesktopPersona[];
  provider: string;
  /** Provider persisted by the user before optional-runtime normalization. */
  requestedProvider?: string;
  model: string;
  subagentModel?: string;
  subagentModelProvider?: string;
  subagentModelSizeBytes?: number | null;
  subagentModelContextLength?: number | null;
  airLlmAutoFallbackEnabled: boolean;
  responseMode: ChatResponseMode;
  capacity: LocalCapacitySnapshot | null;
  ollamaContextWindowTokens?: number;
  localRamBudgetBytes: number;
  localGpuBudgetBytes: number;
  taskQueuePolicy: "fifo" | "oldest-project-first";
  models: Model[];
  benchmarkByKey?: Record<string, BenchmarkMeasurement>;
  onBenchmarkSaved?: (key: string, measurement: BenchmarkMeasurement) => void;
  messages: Message[];
  busy: boolean;
  runActivities: ChatRunActivity[];
  attachments: ChatAttachment[];
  queuedMessages: DesktopQueuedMessage[];
  conversationId: string | null;
  conversationTitle: string;
  pinned: boolean;
  archived: boolean;
  projects: DesktopProject[];
  selectedProject: DesktopProject | null;
  projectFiles: DesktopProjectFile[];
  selectedFile: string | null;
  filePreview: DesktopProjectPreview | null;
  filePreviewError: string | null;
  fileDraft: string;
  fileOriginal: string;
  fileSummary: string | null;
  fileBusy: boolean;
  fileUndoAvailable: boolean;
  terminalBusy: boolean;
  terminalOutput: string | null;
  terminalExitCode: number | null;
  terminalSessionId?: string | null;
  terminalScreen?: string | null;
  gitStatus: DesktopGitStatus | null;
  gitBusy: boolean;
  gitDiff: DesktopGitDiff | null;
  gitDiffBusy: boolean;
  gitCommitBusy: boolean;
  gitPushBusy?: boolean;
  gitPullRequestBusy?: boolean;
  projectChecks: DesktopProjectCheck[];
  projectChecksBusy: boolean;
  projectCheckBusy: boolean;
  projectActivity: DesktopProjectActivityEvent[];
  projectActivityBusy: boolean;
  themeMode: ThemeMode;
  accentColor: string;
  density: string;
  backdrop: string;
  reduceMotion: boolean;
  petVisible: boolean;
  petWander: boolean;
  petInteractionDemo: boolean;
  petCharacter: string;
  petSpriteDataUrl: string;
  developerMode: boolean;
  memoryInjectionEnabled: boolean;
  smartPromptRewritingEnabled: boolean;
  endpoint: string;
  imageEndpoint: string;
  imageProvider: string;
  imagePrompt: string;
  imageWorkflow: string;
  threeDWorkflow?: string;
  imageBusy: boolean;
  imageCancelRequested: boolean;
  imageProgress: string[];
  generatedImages: Array<{ id?: string; url: string; fileName: string; mediaType?: "image" | "video" | "audio" | "model"; provider?: "comfyui" | "diffusers"; prompt?: string; createdAt?: string; operationId?: string; sha256?: string; availability?: "available" | "unavailable"; unavailableReason?: string }>;
  imageHistorySaveErrors: Record<string, string>;
  tasks: DesktopTask[];
  harnessAdapters: DesktopHarnessAdapter[];
  scheduledTasks: DesktopScheduledTask[];
  taskBusy: string | null;
  tasksLoading: boolean;
  tasksError: string | null;
  memoryEntries: MemoryEntry[];
  memoryBusy: boolean;
  memoryLoading: boolean;
  memoryError: string | null;
  corpusDocuments: CorpusDocument[];
  corpusLoading: boolean;
  corpusError: string | null;
};

export type AppRouteActions = {
  onNavigate: (route: Route) => void;
  onSearchWorkspace: (query: string) => Promise<WorkspaceSearchResult[]>;
  onOpenSearchFile: (project: DesktopProject, path: string) => void;
  onSelectConversation: (id: string) => void;
  onNewWorkspaceTab: () => void;
  onNewProjectThread: (project: DesktopProject) => void;
  onSend: (text: string, attachments: ChatAttachment[], documentsOnly: boolean, speakReply?: boolean, temporary?: boolean, selectedToolIds?: string[], retryLastUserMessage?: boolean, workspaceTabId?: string, onSavedConversation?: (id: string) => void) => Promise<boolean>;
  onStop: () => Promise<boolean>;
  onRewritePrompt: (draft: string) => Promise<string | null>;
  onStartTemporaryChat: () => void;
  onQueue: (text: string, attachments: ChatAttachment[]) => Promise<boolean>;
  onRemoveQueued: (index: number) => void;
  onUpdateQueued: (index: number, text: string) => Promise<boolean>;
  onMoveQueued: (fromIndex: number, toIndex: number) => Promise<boolean>;
  onAttach: () => void;
  onFilesDropped: (files: File[]) => void;
  onRemoveAttachment: (index: number) => void;
  onSetAttachments: (attachments: ChatAttachment[]) => void;
  onModelChange: (model: Model) => void;
  onCompareModel: (model: Model, prompt: string) => Promise<string>;
  onResponseModeChange: (mode: ChatResponseMode) => void;
  onProviderChange: (provider: string) => void;
  onExportConversations: () => void;
  onPreviewConversationImport: () => Promise<ConversationImportPreview | null>;
  onApplyConversationImport: (preview: ConversationImportPreview) => Promise<{ imported: number; skippedDuplicates: number; reassignedIds: number; total: number } | null>;
  onFork: () => void;
  onForkFromMessage: (index: number) => void;
  onRetryMessage: (index: number, model?: Model) => void;
  onRetryLocalArtifact: (index: number) => void;
  onRestoreConversationMessages: (messages: Message[]) => Promise<boolean>;
  onEditMessage: (index: number, content: string, attachments: ChatAttachment[]) => Promise<boolean>;
  onTogglePinned: () => void;
  onArchive: () => void;
  onRenameConversation: (title: string) => Promise<boolean>;
  onPickFolder: () => Promise<string | null>;
  onSaveProject: (name: string, instructions: string, folderPaths: string[], id?: string) => Promise<DesktopProject | null>;
  onOpenProject: (project: DesktopProject) => void;
  onOpenFile: (path: string) => void;
  onCloseFile: () => void;
  onDraftChange: (draft: string) => void;
  onSaveFile: () => Promise<boolean>;
  onUndoFile: () => void;
  onRunTerminal: (projectId: string, command: string, cwd: string) => void;
  onRunProjectPreflight: (projectId: string) => Promise<DesktopProjectPreflight | null>;
  onSelectProject: (project: DesktopProject) => void;
  onRefreshGitStatus: () => void;
  onLoadGitDiff: (paths?: string[]) => void;
  onCommitGitChanges: (message: string, paths?: string[], hunks?: Record<string, number[]>) => Promise<boolean>;
  onPushGitChanges?: () => Promise<boolean>;
  onCreateGitPullRequest?: (title: string, body: string, draft?: boolean) => Promise<boolean>;
  onStartTerminalSession?: (projectId: string, cwd: string) => Promise<boolean>;
  onWriteTerminalSession?: (text: string) => Promise<boolean>;
  onRefreshTerminalSession?: () => Promise<boolean>;
  onCloseTerminalSession?: () => Promise<boolean>;
  onPlanTask: (title: string, instruction: string, environment: TaskEnvironment, conversationId?: string | null, requiresApproval?: boolean, projectId?: string | null, gitHubIssueUrl?: string | null, acceptanceCriteria?: string | null) => Promise<boolean>;
  onStartSubagent: (projectId: string, instruction: string, conversationId?: string | null) => Promise<string | null>;
  onTaskAction: (id: string, operation: "cancel" | "retry") => void;
  onSettingsChange: (key: string, value: string | boolean) => void;
  onSaveSettings: () => Promise<boolean>;
  onDiscoverModels: () => void | Promise<boolean>;
  onPullModel: (model: string, onProgress: (message: string) => void) => Promise<boolean>;
  onCancelModelPull?: () => Promise<boolean>;
  onImageChange: (key: "endpoint" | "prompt" | "workflow" | "threeDWorkflow" | "provider", value: string) => void;
  onImageIntent: (prompt: string) => void;
  onRefreshHarnessAdapters: (probe?: boolean) => Promise<DesktopHarnessAdapter[]>;
  onImportWorkflow?: () => Promise<{ name: string; workflow: string } | null>;
  onSelectModel: (model: Model) => void;
  onGenerateImage: (source?: ChatAttachment, options?: { provider: "comfyui" | "diffusers"; prompt: string; workflow?: string; model?: string; seed?: number; width?: number; height?: number }) => Promise<{ status: "completed" } | { status: "cancelled" } | { status: "failed"; error?: string }>;
  onGenerate3D: (source: ChatAttachment | undefined, prompt: string, workflow: string) => Promise<boolean>;
  onRetryGeneratedMediaSave: (operationId: string) => Promise<boolean>;
  onCancelImageGeneration?: () => Promise<boolean>;
  onPickImageSource?: () => Promise<ChatAttachment | null>;
  onRetryWorkbench: () => void;
  onTransitionTask: (id: string, operation: "queue" | "approve" | "deny" | "cancel" | "retry" | "release") => void;
  onSteerTask: (id: string, instruction: string) => Promise<boolean>;
  onDelegateTask: (parentId: string, workers: DesktopTaskWorkerDraft[]) => Promise<boolean>;
  onOpenTaskWorktree: (taskId: string) => Promise<boolean>;
  onExecuteTask: (id: string) => void;
  onScheduleTask: (draft: ScheduledTaskDraft) => Promise<boolean>;
  onPreviewScheduledTask: (prompt: string, workspaceMode?: "ChatBot" | "Coding Agent") => Promise<string | null>;
  onTransitionScheduledTask: (id: string, operation: "pause" | "resume" | "cancel" | "runNow" | "resolveMissed", choice?: "run_once" | "skip") => Promise<boolean>;
  onRetryMemory: () => void;
  onSearchMemory: (query: string) => void;
  onSaveMemory: (content: string, scope: string, tags: string, id?: string) => Promise<boolean>;
  onToggleMemory: (entry: MemoryEntry) => void;
  onRemoveMemory: (entry: MemoryEntry) => Promise<boolean>;
  onExportMemory: () => void;
  onSearchCorpus?: (query: string, scope: string) => void;
  onSaveCorpus?: (title: string, source: string, content: string, tags: string, scope: string, id?: string) => Promise<boolean>;
  onRemoveCorpus?: (document: CorpusDocument) => Promise<boolean>;
  onImportCorpus?: (scope: string) => void;
  onRunProjectCommand: (projectId: string, command: string, cwd: string) => void;
  onLoadProjectChecks?: (projectId?: string) => void;
  onLoadProjectActivity?: (projectId?: string) => void;
  onRunProjectCheck?: (projectId: string, taskId: string, checkId: string) => Promise<unknown>;
};

function AppRouteContent({ state, actions, homeModeControl, companionOpen, foreground = true }: { state: AppRouteState; actions: AppRouteActions; companionOpen?: boolean; foreground?: boolean; homeModeControl?: import("react").ReactNode }) {
  const { route } = state;
  const [supportSessions] = useState(createSupportSessionStore);
  const companionName = useCompanionDisplayName();
  const [chatSetup, setChatSetup] = useState<"shopping" | "returning" | null>(null);
  useEffect(() => { if (route !== "marketplace" && route !== "onboarding") setChatSetup(null); }, [route]);
  const chat = (workspaceMode: "conversation" | "project" = "conversation", projectId?: string | null) => <ChatPage savedConversation={state.conversations.find((thread) => thread.id === state.conversationId) ?? null} homeModeControl={homeModeControl} workspaceTabId={state.workspaceTabId} capacity={state.capacity} provider={state.provider} model={state.model} responseMode={state.responseMode} onResponseModeChange={actions.onResponseModeChange} endpoint={state.endpoint} models={state.models} messages={state.messages} busy={state.busy} runActivities={state.runActivities} taskBusy={state.taskBusy} tasks={state.tasks} scheduledTasks={state.scheduledTasks} attachments={state.attachments} queuedMessages={state.queuedMessages} conversationId={state.conversationId} conversationTitle={state.conversationTitle} pinned={state.pinned} archived={state.archived} smartPromptRewritingEnabled={state.smartPromptRewritingEnabled} onRewritePrompt={actions.onRewritePrompt} onSend={actions.onSend} onStop={actions.onStop} onStartTemporaryChat={actions.onStartTemporaryChat} onQueue={actions.onQueue} onRemoveQueued={actions.onRemoveQueued} onUpdateQueued={actions.onUpdateQueued} onMoveQueued={actions.onMoveQueued} onAttach={actions.onAttach} onFilesDropped={actions.onFilesDropped} onRemoveAttachment={actions.onRemoveAttachment} onSetAttachments={actions.onSetAttachments} onModelChange={actions.onModelChange} onNavigate={actions.onNavigate} onTaskAction={actions.onTaskAction} onOpenFile={actions.onOpenFile} onPlanTask={actions.onPlanTask} onScheduleTask={actions.onScheduleTask} onPreviewScheduledTask={actions.onPreviewScheduledTask} onTransitionScheduledTask={actions.onTransitionScheduledTask} onExport={actions.onExportConversations} onPreviewImport={actions.onPreviewConversationImport} onApplyImport={actions.onApplyConversationImport} onFork={actions.onFork} onForkFromMessage={actions.onForkFromMessage} onRetryMessage={actions.onRetryMessage} onRetryLocalArtifact={actions.onRetryLocalArtifact} onRestoreConversationMessages={actions.onRestoreConversationMessages} onEditMessage={actions.onEditMessage} onTogglePinned={actions.onTogglePinned} onArchive={actions.onArchive} onRenameConversation={actions.onRenameConversation} workspaceMode={workspaceMode} projectId={projectId} worktreeAvailable={Boolean(projectId && state.gitStatus && state.selectedProject?.folderPaths.length === 1)} onNewWorkspaceTab={actions.onNewWorkspaceTab} onImageIntent={actions.onImageIntent} projects={state.projects} onOpenProject={actions.onOpenProject} />;
  if (route === "chat") return chat();
  if (route === "onboarding") return <OnboardingPage endpoint={state.endpoint} returnedFromMarketplace={chatSetup !== null} onConsumeReturn={() => setChatSetup(null)} onBrowseModels={() => { setChatSetup("shopping"); actions.onNavigate("marketplace"); }} onChooseModel={actions.onModelChange} connection={state.connection ?? "checking"} health={state.health ?? null} selectedModel={state.model} provider={state.provider} projectCount={state.projects.length} connectedFolderCount={state.projects.reduce((count, project) => count + project.folderPaths.length, 0)} ramTotalBytes={state.capacity?.ramTotalBytes ?? null} onNavigate={actions.onNavigate} />;
  if (route === "search") return <WorkspaceSearchPage conversations={state.conversations} projects={state.projects} tasks={state.tasks} scheduledTasks={state.scheduledTasks} models={state.models} airLlmReady={state.capacity?.runtime?.airLlmReady} personas={state.personas ?? []} memories={state.memoryEntries} references={state.corpusDocuments.map((document) => ({ id: document.id, title: document.title, source: document.source, content: document.content, updatedAtUtc: document.updatedAtUtc }))} images={state.generatedImages} onSearchWorkspace={actions.onSearchWorkspace} onNavigate={actions.onNavigate} onOpenConversation={actions.onSelectConversation} onOpenProject={actions.onOpenProject} onOpenFile={actions.onOpenSearchFile} onTransitionTask={actions.onTransitionTask} onExecuteTask={actions.onExecuteTask} />;
  if (route === "scheduled") return <ScheduledPage scheduledTasks={state.scheduledTasks} successfulTasks={state.tasks.filter((task) => task.status === "completed" || task.status === "succeeded")} busyTask={state.taskBusy} loading={state.tasksLoading} loadError={state.tasksError} provider={state.provider} model={state.model} onRetry={actions.onRetryWorkbench} onSchedule={actions.onScheduleTask} onPreview={actions.onPreviewScheduledTask} onTransition={actions.onTransitionScheduledTask} />;
  if (route === "compare") return <ComparePage models={state.models} airLlmReady={state.capacity?.runtime?.airLlmReady} onNavigate={actions.onNavigate} onCompareModel={actions.onCompareModel} />;
  if (route === "coding" || route === "projects") {
    const editor = <CodingPage conversations={state.conversations} conversation={route === "coding" && state.selectedProject ? chat("project", state.selectedProject.id) : undefined} conversationId={route === "coding" ? state.conversationId : null} workspaceTabId={state.workspaceTabId} messages={state.messages} sideChatRequest={state.sideChatRequest} onNewWorkspaceTab={actions.onNewWorkspaceTab} onNewProjectThread={actions.onNewProjectThread} onStartSubagent={actions.onStartSubagent} projectDirectory={route === "projects"} projects={state.projects} tasks={state.tasks} harnessAdapters={state.harnessAdapters} onRefreshHarnessAdapters={actions.onRefreshHarnessAdapters ?? (async () => [])} models={state.models} airLlmReady={state.capacity?.runtime?.airLlmReady} selectedModel={state.model} onModelChange={actions.onModelChange} selectedProject={state.selectedProject} projectFiles={state.projectFiles} selectedFile={state.selectedFile} filePreview={state.filePreview} filePreviewError={state.filePreviewError} fileDraft={state.fileDraft} fileOriginal={state.fileOriginal} fileSummary={state.fileSummary} fileBusy={state.fileBusy} fileUndoAvailable={state.fileUndoAvailable} terminalBusy={state.terminalBusy} terminalOutput={state.terminalOutput} terminalExitCode={state.terminalExitCode} gitStatus={state.gitStatus} gitBusy={state.gitBusy} gitDiff={state.gitDiff} gitDiffBusy={state.gitDiffBusy} gitCommitBusy={state.gitCommitBusy} gitPushBusy={state.gitPushBusy ?? false} gitPullRequestBusy={state.gitPullRequestBusy ?? false} projectChecks={state.projectChecks} projectChecksBusy={state.projectChecksBusy} projectCheckBusy={state.projectCheckBusy} projectActivity={state.projectActivity} projectActivityBusy={state.projectActivityBusy} onLoadProjectActivity={actions.onLoadProjectActivity ?? (() => undefined)} onLoadProjectChecks={actions.onLoadProjectChecks ?? (() => undefined)} onRunProjectCheck={actions.onRunProjectCheck ?? (async () => undefined)} onCancelTask={(id) => actions.onTransitionTask(id, "cancel")} onTransitionTask={(id, operation) => actions.onTransitionTask(id, operation)} onSteerTask={actions.onSteerTask} onDelegateTask={actions.onDelegateTask} onOpenTaskWorktree={actions.onOpenTaskWorktree} onPlanTask={actions.onPlanTask} onExecuteTask={actions.onExecuteTask} onRefreshGitStatus={actions.onRefreshGitStatus} onLoadGitDiff={actions.onLoadGitDiff} onCommitGitChanges={actions.onCommitGitChanges} onSendReview={(prompt) => actions.onSend(prompt, [], false)} onPushGitChanges={actions.onPushGitChanges ?? (async () => false)} onCreateGitPullRequest={actions.onCreateGitPullRequest ?? (async () => false)} onPickFolder={actions.onPickFolder} onSaveProject={actions.onSaveProject} onOpenProject={actions.onOpenProject} onOpenFile={actions.onOpenFile} onCloseFile={actions.onCloseFile} onDraftChange={actions.onDraftChange} onSaveFile={actions.onSaveFile} onUndoFile={actions.onUndoFile} onRunTerminal={actions.onRunTerminal} onRunProjectPreflight={actions.onRunProjectPreflight} onNavigate={actions.onNavigate} />;
    return editor;
  }
  if (route === "settings") return <SettingsPage projects={state.projects} provider={state.provider} requestedProvider={state.requestedProvider} endpoint={state.endpoint} model={state.model} subagentModel={state.subagentModel} subagentModelProvider={state.subagentModelProvider} subagentModelSizeBytes={state.subagentModelSizeBytes} subagentModelContextLength={state.subagentModelContextLength} airLlmAutoFallbackEnabled={state.airLlmAutoFallbackEnabled} models={state.models} ollamaContextWindowTokens={state.ollamaContextWindowTokens ?? 0} localRamBudgetBytes={state.localRamBudgetBytes} localGpuBudgetBytes={state.localGpuBudgetBytes} taskQueuePolicy={state.taskQueuePolicy} themeMode={state.themeMode} accentColor={state.accentColor} density={state.density} backdrop={state.backdrop} reduceMotion={state.reduceMotion} petVisible={state.petVisible} petWander={state.petWander} petInteractionDemo={state.petInteractionDemo} petCharacter={state.petCharacter} petSpriteDataUrl={state.petSpriteDataUrl} developerMode={state.developerMode} memoryInjectionEnabled={state.memoryInjectionEnabled} smartPromptRewritingEnabled={state.smartPromptRewritingEnabled} imageEndpoint={state.imageEndpoint} imageWorkflow={state.imageWorkflow} threeDWorkflow={state.threeDWorkflow ?? ""} onChange={actions.onSettingsChange} onSave={actions.onSaveSettings} onDiscoverModels={actions.onDiscoverModels} onImageChange={actions.onImageChange} onImportWorkflow={actions.onImportWorkflow} onExportMemory={actions.onExportMemory} onNavigate={actions.onNavigate} />;
  if (route === "pet-workshop") return <PetWorkshopPage onReturnToWork={() => actions.onNavigate("chat")} />;
  if (route === "voice-workbench") {
    const source = readVoiceReturn().route;
    const returnLabel = source === "companion" ? "Back to " + isolateCompanionDisplayName(companionName) : source === "marketplace" ? "Back to Marketplace" : "Back to workspace";
    return <div className="feature-page voice-workbench-page"><VoiceWorkbench companionName={companionName} models={state.models} onNavigate={actions.onNavigate} returnLabel={returnLabel} onBack={() => {
      const origin = takeVoiceReturn();
      if (canFollowCompanionVoiceReturn(origin)) window.history.back();
      else if (origin.route === "companion") navigatePersonaWorkshop("companion", null, null, true);
      else actions.onNavigate(origin.route);
    }} /></div>;
  }
  if (route === "models") return <ModelsPage models={state.models} benchmarkByKey={state.benchmarkByKey} onBenchmarkSaved={state.onBenchmarkSaved} capacity={state.capacity} airLlmReady={state.capacity?.runtime?.airLlmReady ?? null} selectedProject={state.selectedProject ? { id: state.selectedProject.id, name: state.selectedProject.name } : null} onModelChange={actions.onModelChange} onDiscover={actions.onDiscoverModels} onPull={actions.onPullModel} onCancelPull={actions.onCancelModelPull ?? (async () => false)} onSelect={actions.onSelectModel} onNavigate={(nextRoute) => actions.onNavigate(nextRoute)} />;
  if (route === "images") return <ImagesPage provider={state.imageProvider} endpoint={state.imageEndpoint} prompt={state.imagePrompt} workflow={state.imageWorkflow} threeDWorkflow={state.threeDWorkflow ?? ""} busy={state.imageBusy} cancelRequested={state.imageCancelRequested} progress={state.imageProgress} images={state.generatedImages} historySaveErrors={state.imageHistorySaveErrors} onRetryHistorySave={actions.onRetryGeneratedMediaSave} onChange={actions.onImageChange} onGenerate={actions.onGenerateImage} onGenerate3D={actions.onGenerate3D} onCancel={actions.onCancelImageGeneration ?? (async () => false)} onImportWorkflow={actions.onImportWorkflow ?? (async () => null)} onPickSourceImage={actions.onPickImageSource ?? (async () => null)} />;
  if (route === "video") return <VideoPage />;
  // Marketplace is the unified capabilities catalog. Keep the legacy plugins
  // route as an alias so existing deep links continue to work, but render the
  // Plugins-style catalog as the single entry point.
  if (route === "marketplace") return <PluginsPage runtimeProvider={state.provider} runtimeEndpoint={state.endpoint} onReturnToChatSetup={chatSetup === "shopping" ? () => { setChatSetup("returning"); actions.onNavigate("onboarding"); } : undefined} benchmarkByKey={state.benchmarkByKey} onNavigate={(nextRoute) => actions.onNavigate(nextRoute)} onSelectAirLlmModel={actions.onSelectModel} onImageChange={(key, value) => actions.onImageChange(key, value)} onImportWorkflow={actions.onImportWorkflow} />;
  if (route === "memory") return <MemoryPage projects={state.projects} entries={state.memoryEntries} busy={state.memoryBusy} loading={state.memoryLoading} error={state.memoryError} onRetry={actions.onRetryMemory} onSearch={actions.onSearchMemory} onSave={actions.onSaveMemory} onToggle={actions.onToggleMemory} onRemove={actions.onRemoveMemory} onExport={actions.onExportMemory} corpusDocuments={state.corpusDocuments} corpusLoading={state.corpusLoading} corpusError={state.corpusError} onSearchCorpus={actions.onSearchCorpus ?? (() => undefined)} onSaveCorpus={actions.onSaveCorpus ?? (async () => false)} onRemoveCorpus={actions.onRemoveCorpus ?? (async () => false)} onImportCorpus={actions.onImportCorpus ?? (() => undefined)} />;
  if (route === "usage") return <UsagePage conversations={state.conversations} projects={state.projects} tasks={state.tasks} scheduledTasks={state.scheduledTasks} memoryCount={state.memoryEntries.length} corpusCount={state.corpusDocuments.length} savedImageCount={state.generatedImages.length} provider={state.provider} model={state.model} capacity={state.capacity} onTransitionTask={actions.onTransitionTask} onExecuteTask={actions.onExecuteTask} onOpenProject={actions.onOpenProject} onOpenConversation={(id) => { actions.onSelectConversation(id); actions.onNavigate("chat"); }} />;
  if (route === "skai-support") return <SkaiSupportPage store={supportSessions} models={state.models} endpoint={state.endpoint} model={state.model} provider={state.provider} foreground={foreground} onModels={() => actions.onNavigate("models")} />;
  if (route === "persona-workshop" || route === "personas" || route === "persona-groups") return <PersonaArea state={state} companionOpen={companionOpen} onOpenVoiceSetup={() => { rememberVoiceReturn("companion"); actions.onNavigate("voice-workbench"); }} />;
  return <TerminalPage projects={state.projects} initialProjectId={state.selectedProject?.id} projectFiles={state.projectFiles} gitStatus={state.gitStatus} busy={state.terminalBusy} output={state.terminalOutput} exitCode={state.terminalExitCode} sessionId={state.terminalSessionId ?? null} screen={state.terminalScreen ?? null} onRun={actions.onRunProjectCommand} onRunPreflight={actions.onRunProjectPreflight} onRefreshGit={actions.onRefreshGitStatus} onOpenFile={(path) => { actions.onOpenFile(path); actions.onNavigate("coding"); }} onSelectProject={actions.onSelectProject} onStartSession={actions.onStartTerminalSession ?? (async () => false)} onWriteSession={actions.onWriteTerminalSession ?? (async () => false)} onRefreshSession={actions.onRefreshTerminalSession ?? (async () => false)} onCloseSession={actions.onCloseTerminalSession ?? (async () => true)} onOpenCoding={() => actions.onNavigate("coding")} />;
}

function PersonaArea({ state, companionOpen, onOpenVoiceSetup }: { state: AppRouteState; companionOpen?: boolean; onOpenVoiceSetup: () => void }) {
  return <div className="persona-area">
    {companionOpen
      ? <CompanionPage projects={state.projects} tasks={state.tasks} models={state.models} onOpenVoiceSetup={onOpenVoiceSetup}
          listDeskThreads={(projectId, grants) => companionProjectThreads(state.conversations, projectId, grants)} />
      : <PersonaWorkshopPage personas={state.personas ?? []} models={state.models} endpoint={state.endpoint} model={state.model} provider={state.provider} />}
  </div>;
}

export function AppRouteView(props: { state: AppRouteState; actions: AppRouteActions; companionOpen?: boolean; foreground?: boolean; homeModeControl?: import("react").ReactNode }) {
  return <Suspense fallback={<div className="route-loading" role="status" aria-live="polite">Loading workspace…</div>}><AppRouteContent {...props} /></Suspense>;
}
