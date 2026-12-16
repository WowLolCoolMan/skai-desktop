import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { DesktopConversation, DesktopGitDiff, DesktopGitStatus, DesktopHarnessAdapter, DesktopProject, DesktopProjectActivityEvent, DesktopProjectCheck, DesktopProjectFile, DesktopProjectPreflight, DesktopProjectPreview, DesktopTask, DesktopTaskWorkerDraft } from "../../../shared/contracts";
import type { Route } from "../../app/types";
import type { Message } from "../../app/types";
import type { Model } from "../../app/types";
import { Button, EmptyState, PageHeader } from "../../components/ui/Primitives";
import { ModalDialog } from "../../components/ui/ModalDialog";
import { NavIcon } from "../../components/ui/NavIcon";
import { OverflowMenu } from "../../components/ui/OverflowMenu";
import { CodingSessionView } from "./CodingSessionView";
import "./CodingProjectOverview.css";
import "./CodingFirstViewport.css";
import "./CodingDesk.css";
import "./ProjectDirectory.css";
import { CodingPlanSlot } from "./CodingPlanAction";
import { ProjectGitHubCatalog, type GitHubRepositorySnapshot, type GitHubRepositorySummary } from "./ProjectGitHubCatalog";
import { isAirLlmModelId, isAirLlmProvider } from "../../services/localOnly";

function projectTaskModelLabel(model: string | null | undefined, provider: string | null | undefined, airLlmReady: boolean | null | undefined) {
  if (model && (isAirLlmProvider(provider) || isAirLlmModelId(model)) && airLlmReady !== true) return "Optional runtime unavailable";
  return model || "project model";
}

type CodingPageProps = {
  conversations?: DesktopConversation[];
  conversation?: ReactNode;
  conversationId?: string | null;
  workspaceTabId?: string;
  messages: Message[];
  sideChatRequest: number;
  onNewWorkspaceTab: () => void;
  onNewProjectThread: (project: DesktopProject) => void;
  onStartSubagent: (projectId: string, instruction: string, conversationId?: string | null) => Promise<string | null>;
  projectDirectory?: boolean;
  projects: DesktopProject[];
  tasks: DesktopTask[];
  harnessAdapters: DesktopHarnessAdapter[];
  onRefreshHarnessAdapters: (probe?: boolean) => Promise<DesktopHarnessAdapter[]>;
  models: Model[];
  airLlmReady?: boolean | null;
  selectedModel: string;
  onModelChange?: (model: Model) => void;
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
  gitStatus: DesktopGitStatus | null;
  gitBusy: boolean;
  gitDiff: DesktopGitDiff | null;
  gitDiffBusy: boolean;
  gitCommitBusy: boolean;
  gitPushBusy: boolean;
  gitPullRequestBusy: boolean;
  projectChecks: DesktopProjectCheck[];
  projectChecksBusy: boolean;
  projectCheckBusy: boolean;
  projectActivity: DesktopProjectActivityEvent[];
  projectActivityBusy: boolean;
  onLoadProjectActivity: (projectId?: string) => void;
  onRefreshGitStatus: () => void;
  onLoadGitDiff: (paths?: string[]) => void;
  onCommitGitChanges: (message: string, paths?: string[], hunks?: Record<string, number[]>) => Promise<boolean>;
  onSendReview: (prompt: string) => void;
  onPushGitChanges: () => Promise<boolean>;
  onCreateGitPullRequest: (title: string, body: string, draft?: boolean) => Promise<boolean>;
  onPickFolder: () => Promise<string | null>;
  onSaveProject: (name: string, instructions: string, folders: string[], id?: string) => Promise<DesktopProject | null>;
  onOpenProject: (project: DesktopProject) => void;
  onOpenFile: (relativePath: string) => void;
  onCloseFile: () => void;
  onDraftChange: (value: string) => void;
  onSaveFile: () => Promise<boolean>;
  onUndoFile: () => void;
  onRunTerminal: (projectId: string, command: string, cwd: string) => void;
  onRunProjectPreflight: (projectId: string) => Promise<DesktopProjectPreflight | null>;
  onNavigate: (route: Route) => void;
  onLoadProjectChecks: (projectId?: string) => void;
  onRunProjectCheck: (projectId: string, taskId: string, checkId: string) => Promise<unknown>;
  onCancelTask: (taskId: string) => void;
  onTransitionTask: (taskId: string, operation: "queue" | "approve" | "deny" | "retry" | "release") => void;
  onSteerTask: (taskId: string, instruction: string) => Promise<boolean>;
  onDelegateTask: (parentId: string, workers: DesktopTaskWorkerDraft[]) => Promise<boolean>;
  onOpenTaskWorktree: (taskId: string) => Promise<boolean>;
  onPlanTask: (title: string, instruction: string, environment: "local" | "worktree", conversationId?: string | null, requiresApproval?: boolean, projectId?: string | null) => Promise<boolean>;
  onExecuteTask: (taskId: string) => void;
};

type GitHubCloneState = {
  id: string;
  repositoryId: number;
  repository?: string | null;
  status: "running" | "completed" | "cancelled" | "failed";
  projectId?: string | null;
  projectName?: string | null;
  folderPath?: string | null;
  progress?: string[];
  error?: string | null;
};

function ProjectActivityTimeline({ projectId, projectName, tasks, events, busy, open, onOpenChange, onRefresh }: { projectId: string; projectName: string; tasks: DesktopTask[]; events: DesktopProjectActivityEvent[]; busy: boolean; open: boolean; onOpenChange: (open: boolean) => void; onRefresh: () => void }) {
  const titleId = `project-activity-title-${useId().replaceAll(":", "")}`;
  const visibleEvents = events.filter((event) => event.type !== "run.created").slice(0, 8);
  const labelFor = (type: string) => ({
    "project.git.commit.completed": "Committed changes",
    "project.git.push.completed": "Pushed commits",
    "project.git.pull_request.created": "Created pull request",
    "project.check.passed": "Project check passed",
    "project.check.failed": "Project check failed",
    "task.created": "Task proposed",
    "task.status.changed": "Task status changed",
  } as Record<string, string>)[type] ?? type.split(".").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  const detailFor = (event: DesktopProjectActivityEvent) => {
    const task = tasks.find((entry) => entry.id === event.runId);
    const payload = event.payload;
    const detail = payload.checkLabel ?? payload.title ?? payload.commitMessage ?? (payload.fileCount ? `${payload.fileCount} files` : null) ?? payload.toStatus ?? payload.status ?? "";
    return [task?.title, detail].filter(Boolean).join(" · ") || "Project-level activity";
  };
  return <><Button variant="ghost" onClick={() => onOpenChange(true)} aria-haspopup="dialog">Activity{visibleEvents.length ? ` · ${visibleEvents.length}` : ""}</Button>
    <ModalDialog open={open} onClose={() => onOpenChange(false)} titleId={titleId}><section className="coding-project-activity-modal" aria-label="Project activity">
      <header><div><p className="section-kicker">PROJECT JOURNAL · {projectName}</p><h2 id={titleId}>Recent activity</h2><span>Task, check, commit, push, and pull request events saved locally for this project.</span></div><div className="coding-project-activity-actions"><Button variant="secondary" disabled={busy} onClick={onRefresh}>{busy ? "Refreshing…" : "Refresh"}</Button><Button variant="ghost" aria-label="Close activity" onClick={() => onOpenChange(false)}>×</Button></div></header>
      {visibleEvents.length ? <ol>{visibleEvents.map((event) => <li key={event.eventId}><span className={`coding-activity-marker ${event.type.includes("failed") ? "is-failed" : event.type.includes("passed") ? "is-success" : ""}`} aria-hidden="true" /><div><strong>{labelFor(event.type)}</strong><small>{detailFor(event)}</small></div><time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleString()}</time></li>)}</ol> : <p className="coding-project-activity-empty">{busy ? "Loading recorded activity…" : "No recorded task or Git activity for this project yet."}</p>}
    </section></ModalDialog>
  </>;
}

function CodingProjectOverview({ project, tasks, files, gitStatus, checks, activity, tools, preflight, preflightError, preflightBusy, onRunPreflight, airLlmReady, onToggleTool, onNewThread, onReview, onOpenTerminal, onRefreshGit }: {
  project: DesktopProject;
  tasks: DesktopTask[];
  files: DesktopProjectFile[];
  gitStatus: DesktopGitStatus | null;
  checks: DesktopProjectCheck[];
  activity: DesktopProjectActivityEvent[];
  tools: string[];
  preflight: DesktopProjectPreflight | null;
  preflightError: string | null;
  preflightBusy: boolean;
  onRunPreflight: () => void;
  airLlmReady?: boolean | null;
  onToggleTool: (tool: string) => void;
  onNewThread: () => void;
  onReview: () => void;
  onOpenTerminal: () => void;
  onRefreshGit: () => void;
}) {
  const runningTasks = tasks.filter((task) => ["running", "verifying"].includes(task.status));
  const waitingTasks = tasks.filter((task) => ["queued", "awaiting_approval"].includes(task.status));
  const failedTasks = tasks.filter((task) => task.status === "failed");
  const blockedTasks = tasks.filter((task) => task.status === "blocked");
  const latestTask = [...tasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const taskStatusLabels: Record<string, string> = { proposed: "Plan ready", running: "Running", verifying: "Verifying", queued: "Queued", awaiting_approval: "Waiting for approval", completed: "Completed", succeeded: "Completed", cancelled: "Stopped", failed: "Failed", blocked: "Blocked" };
  const taskSummary = [
    failedTasks.length ? `${failedTasks.length} failed` : "",
    blockedTasks.length ? `${blockedTasks.length} blocked` : "",
    runningTasks.length ? `${runningTasks.length} running` : "",
    waitingTasks.length ? `${waitingTasks.length} waiting` : "",
  ].filter(Boolean).join(" · ") || (latestTask ? taskStatusLabels[latestTask.status] ?? "Status unavailable" : "No task activity");
  const hasTaskAttention = failedTasks.length > 0 || blockedTasks.length > 0;
  const failedChecks = activity.filter((event) => event.type === "project.check.failed");
  const recentActivity = activity.filter((event) => event.type !== "run.created").slice(0, 3);
  const activityLabel = (event: DesktopProjectActivityEvent) => ({
    "project.git.commit.completed": "Committed changes",
    "project.git.push.completed": "Pushed commits",
    "project.git.pull_request.created": "Created pull request",
    "project.check.passed": "Check passed",
    "project.check.failed": "Check failed",
    "task.created": "Task proposed",
    "task.status.changed": "Task status changed",
  } as Record<string, string>)[event.type] ?? "Project activity";
  return <section className="coding-project-overview" aria-label={`${project.name} project home`}>
    <div className="coding-project-overview-heading">
      <div><p className="section-kicker">PROJECT HOME</p><h2>{project.name}</h2><p>Keep the current work, local tools, and next action in one view.</p></div>
      <span className={`coding-project-health ${failedChecks.length || gitStatus?.hasConflicts || hasTaskAttention ? "is-attention" : "is-ready"}`}>{failedChecks.length || gitStatus?.hasConflicts || hasTaskAttention ? "Needs attention" : taskSummary}</span>
    </div>
    <div className="coding-project-metrics" role="list" aria-label="Project summary">
      <div role="listitem"><strong>{tasks.length}</strong><span>Tasks</span><small>{taskSummary}</small></div>
      <div role="listitem"><strong>{files.length}</strong><span>Files</span><small>{project.folderPaths.length} connected folder{project.folderPaths.length === 1 ? "" : "s"}</small></div>
      <div role="listitem"><strong>{gitStatus?.changes.length ?? "—"}</strong><span>Changes</span><small>{gitStatus?.branch ?? "Git unavailable"}</small></div>
      <div role="listitem"><strong>{checks.length}</strong><span>Checks</span><small>{failedChecks.length ? `${failedChecks.length} failing` : "No failures reported"}</small></div>
    </div>
    <section className="coding-project-readiness" aria-label="Project readiness"><div><span className="coding-project-overview-label">Project readiness</span><strong>{preflight ? (preflight.runtimes.some((runtime) => !runtime.available) ? "Needs setup" : "Ready to inspect") : preflightError ? "Could not check" : "Not checked"}</strong><small>{preflight ? `${preflight.manifests.length} manifest${preflight.manifests.length === 1 ? "" : "s"} · ${preflight.runtimes.filter((runtime) => runtime.available).length}/${preflight.runtimes.length} runtimes available` : preflightError ?? "Run a read-only preflight to see detected manifests and runtimes."}</small></div><Button variant="secondary" type="button" disabled={preflightBusy} onClick={onRunPreflight}>{preflightBusy ? "Checking…" : preflight ? "Refresh readiness" : "Check readiness"}</Button></section>
    {preflight && <div className="coding-project-readiness-detail"><span>{preflight.manifests.length ? `Detected: ${preflight.manifests.join(", ")}` : "No supported dependency manifest detected."}</span>{preflight.suggestedChecks.length > 0 && <small>{preflight.suggestedChecks.length} suggested check{preflight.suggestedChecks.length === 1 ? "" : "s"} available; not run.</small>}<small>{preflight.executionNote}</small></div>}
    {runningTasks.length > 0 && <div className="coding-project-agent-roster"><span className="coding-project-overview-label">Running agents</span><div role="list" aria-label="Running project agents">{runningTasks.slice(0, 6).map((task) => <span role="listitem" className="coding-project-agent-chip" key={task.id}><b>{task.role || "agent"}</b><small>{task.status} · {projectTaskModelLabel(task.model, task.modelProvider, airLlmReady)}</small></span>)}</div>{runningTasks.length > 6 && <small className="coding-project-roster-more">+{runningTasks.length - 6} more in Activity</small>}</div>}
      <div className="coding-project-tool-policy"><div><span className="coding-project-overview-label">Project tool profile</span><p>Save the surfaces this project expects. This profile is disclosure-only today; every mutating action still requires its normal approval.</p></div><div role="group" aria-label="Project tool profile">{["Files", "Git", "Terminal", "Checks"].map((tool) => <button type="button" className={`coding-project-tool-chip${tools.includes(tool) ? " is-enabled" : ""}`} aria-pressed={tools.includes(tool)} key={tool} onClick={() => onToggleTool(tool)}>{tools.includes(tool) ? "✓ " : "＋ "}{tool}</button>)}</div></div>
      <div className="coding-project-overview-footer">
      <div className="coding-project-recent-activity"><span className="coding-project-overview-label">Recent activity</span>{recentActivity.length ? <ul>{recentActivity.map((event) => <li key={event.eventId}><span aria-hidden="true" /> <strong>{activityLabel(event)}</strong><time dateTime={event.timestamp}>{new Date(event.timestamp).toLocaleDateString()}</time></li>)}</ul> : <p>No task or Git activity recorded yet.</p>}</div>
      <div className="coding-project-quick-actions" aria-label="Project quick actions"><Button variant="primary" onClick={onNewThread}><NavIcon name="plus" />New thread</Button><Button variant="secondary" onClick={onReview} disabled={!gitStatus?.changes.length}>Review changes</Button><Button variant="ghost" onClick={onOpenTerminal}><NavIcon name="terminal" />Terminal</Button><Button variant="ghost" onClick={onRefreshGit}>Refresh Git</Button></div>
    </div>
  </section>;
}

export function CodingPage({ conversations = [], conversation, conversationId = null, workspaceTabId, messages, sideChatRequest, onNewWorkspaceTab, onNewProjectThread, onStartSubagent, projectDirectory = false, projects, tasks, harnessAdapters, onRefreshHarnessAdapters, models, airLlmReady = null, selectedModel, onModelChange, selectedProject, projectFiles, selectedFile, filePreview, filePreviewError, fileDraft, fileOriginal, fileSummary, fileBusy, fileUndoAvailable, terminalBusy, terminalOutput, terminalExitCode, gitStatus, gitBusy, gitDiff, gitDiffBusy, gitCommitBusy, gitPushBusy, gitPullRequestBusy, projectChecks, projectChecksBusy, projectCheckBusy, projectActivity, projectActivityBusy, onLoadProjectActivity, onLoadProjectChecks, onRunProjectCheck, onCancelTask, onTransitionTask, onSteerTask, onDelegateTask, onOpenTaskWorktree, onPlanTask, onExecuteTask, onRefreshGitStatus, onLoadGitDiff, onCommitGitChanges, onSendReview, onPushGitChanges, onCreateGitPullRequest, onPickFolder, onSaveProject, onOpenProject, onOpenFile, onCloseFile, onDraftChange, onSaveFile, onUndoFile, onRunTerminal, onRunProjectPreflight, onNavigate }: CodingPageProps) {
  // One workspace tab can serve several saved threads. Only an unambiguous
  // Coding thread in this project gets a default split, never a fallback project.
  const savedThreads = conversationId ? conversations.filter((item) => item.id === conversationId) : [];
  const projectThreadId = !projectDirectory && conversation && selectedProject?.id
    && projects.filter((item) => item.id === selectedProject.id).length === 1
    && savedThreads.length === 1 && savedThreads[0].mode === "Coding Agent"
    && savedThreads[0].projectId === selectedProject.id ? conversationId : null;
  const [planSlot, setPlanSlot] = useState<HTMLDivElement | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [instructions, setInstructions] = useState("");
  const [folders, setFolders] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [refreshingHarnesses, setRefreshingHarnesses] = useState(false);
  const [harnessRefreshError, setHarnessRefreshError] = useState<string | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const [projectActivityOpen, setProjectActivityOpen] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const projectSearchRef = useRef<HTMLInputElement>(null);
  const projectSearchHintId = useId();
  const [githubBrowserOpen, setGithubBrowserOpen] = useState(false);
  const [githubBrowserBusy, setGithubBrowserBusy] = useState(false);
  const [githubBrowserError, setGithubBrowserError] = useState<string | null>(null);
  const [githubSnapshot, setGithubSnapshot] = useState<GitHubRepositorySnapshot | null>(null);
  const githubCatalogId = `project-github-catalog-${useId()}`;
  const githubBrowserPending = useRef(false);
  const [githubClone, setGithubClone] = useState<GitHubCloneState | null>(null);
  const githubCloneRef = useRef<GitHubCloneState | null>(null);
  const githubCloneStartingRef = useRef(false);
  const githubCancelPending = useRef(false);
  const [githubCloneStarting, setGithubCloneStarting] = useState(false);
  const [githubCloneError, setGithubCloneError] = useState<string | null>(null);
  const [projectModelChoice, setProjectModelChoice] = useState("");
  const [projectTools, setProjectTools] = useState<string[]>(["Files", "Git", "Terminal"]);
  const [projectPreflight, setProjectPreflight] = useState<DesktopProjectPreflight | null>(null);
  const [projectPreflightError, setProjectPreflightError] = useState<string | null>(null);
  const [projectPreflightBusy, setProjectPreflightBusy] = useState(false);
  const projectNameRef = useRef<HTMLInputElement>(null);

  // AirLLM is an optional marketplace runtime. Keep stale catalog entries out of
  // project defaults until the managed runtime has actually reported ready.
  const availableCodingModels = useMemo(
    () => airLlmReady === true ? models : models.filter((model) => !isAirLlmProvider(model.provider) && !isAirLlmModelId(model.model)),
    [airLlmReady, models],
  );
  const selectedModelEntry = models.find((item) => item.model === selectedModel);
  const selectedModelUnavailable = Boolean(selectedModelEntry && (isAirLlmProvider(selectedModelEntry.provider) || isAirLlmModelId(selectedModelEntry.model)) && airLlmReady !== true);
  const selectedModelLabel = selectedModelUnavailable ? "Optional runtime unavailable" : selectedModelEntry?.displayName ?? selectedModel ?? "Not selected";
  const projectModelStorageKey = selectedProject ? `skai.project.model-profile.${selectedProject.id}` : null;
  const projectModel = availableCodingModels.find((item) => `${item.provider ?? "Local API"}:${item.model}` === projectModelChoice);
  const projectModelLabel = projectModel?.displayName || projectModel?.model || "Use current chat model";

  useEffect(() => { setProjectPreflight(null); setProjectPreflightError(null); }, [selectedProject?.id]);
  const runProjectPreflight = async () => {
    if (!selectedProject || projectPreflightBusy) return;
    setProjectPreflightBusy(true);
    try { const result = await onRunProjectPreflight(selectedProject.id); setProjectPreflight(result); setProjectPreflightError(result ? null : "The local preflight request did not return a result."); }
    catch { setProjectPreflight(null); setProjectPreflightError("The local preflight request failed."); }
    finally { setProjectPreflightBusy(false); }
  };

  useEffect(() => {
    if (!selectedProject) { setProjectTools(["Files", "Git", "Terminal"]); return; }
    try {
      const stored = JSON.parse(localStorage.getItem(`skai.project.tool-policy.${selectedProject.id}`) ?? "null");
      setProjectTools(Array.isArray(stored) ? stored.filter((tool): tool is string => ["Files", "Git", "Terminal", "Checks"].includes(tool)) : ["Files", "Git", "Terminal"]);
    } catch { setProjectTools(["Files", "Git", "Terminal"]); }
  }, [selectedProject]);

  const toggleProjectTool = (tool: string) => {
    if (!selectedProject) return;
    setProjectTools((current) => {
      const next = current.includes(tool) ? current.filter((item) => item !== tool) : [...current, tool];
      localStorage.setItem(`skai.project.tool-policy.${selectedProject.id}`, JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    if (!selectedProject) { setProjectModelChoice(""); return; }
    const raw = localStorage.getItem(`skai.project.model-profile.${selectedProject.id}`);
    if (!raw) { setProjectModelChoice(""); return; }
    try {
      const profile = JSON.parse(raw) as { model?: string; provider?: string };
      const key = profile.model ? `${profile.provider ?? "Local API"}:${profile.model}` : "";
      setProjectModelChoice(availableCodingModels.some((item) => `${item.provider ?? "Local API"}:${item.model}` === key) ? key : "");
      const match = availableCodingModels.find((item) => `${item.provider ?? "Local API"}:${item.model}` === key);
      if (match && onModelChange && match.model !== selectedModel) onModelChange(match);
    } catch { setProjectModelChoice(""); }
  }, [availableCodingModels, selectedProject]);

  const updateProjectModel = (value: string) => {
    setProjectModelChoice(value);
    if (!projectModelStorageKey) return;
    if (!value) { localStorage.removeItem(projectModelStorageKey); return; }
    const match = availableCodingModels.find((item) => `${item.provider ?? "Local API"}:${item.model}` === value);
    if (!match) return;
    localStorage.setItem(projectModelStorageKey, JSON.stringify({ model: match.model, provider: match.provider ?? "Local API", endpoint: match.endpoint ?? null }));
    onModelChange?.(match);
  };

  const createProject = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    const saved = await onSaveProject(name.trim(), instructions.trim(), folders, editingDetails ? selectedProject?.id : undefined);
    setSaving(false);
    if (saved) { setName(""); setInstructions(""); setFolders([]); setDialogOpen(false); setEditingDetails(false); if (!editingDetails) void onOpenProject(saved); }
  };

  const addFolder = async (preferredPath?: string) => {
    const folder = preferredPath ?? await onPickFolder();
    if (folder && !folders.includes(folder)) setFolders((current) => [...current, folder]);
  };

  const openFolderAsProject = async () => {
    const folder = await onPickFolder();
    if (!folder) return;
    const existing = projects.find((project) => project.folderPaths.some((path) => path.toLowerCase() === folder.toLowerCase()));
    if (existing) { onOpenProject(existing); return; }
    const folderName = folder.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || "New project";
    const saved = await onSaveProject(folderName, "", [folder]);
    if (saved) onOpenProject(saved);
  };

  const refreshHarnessCatalog = async () => {
    if (refreshingHarnesses) return;
    setRefreshingHarnesses(true);
    setHarnessRefreshError(null);
    try { await onRefreshHarnessAdapters(true); }
    catch (error) { setHarnessRefreshError(error instanceof Error ? error.message : "Harness availability could not be refreshed."); }
    finally { setRefreshingHarnesses(false); }
  };

  const loadGitHubRepositories = async () => {
    if (githubBrowserPending.current) return;
    githubBrowserPending.current = true;
    setGithubBrowserBusy(true);
    setGithubBrowserError(null);
    try {
      const response = await window.skaiAgent?.request("github.repositories.list");
      if (!response?.ok) {
        setGithubSnapshot(null);
        setGithubBrowserError(response?.error?.message ?? "The local Agent Host did not answer. Try again.");
      } else {
        setGithubSnapshot(response.result as GitHubRepositorySnapshot);
      }
    } catch (error) {
      setGithubSnapshot(null);
      setGithubBrowserError(error instanceof Error ? error.message : "GitHub repositories could not be loaded.");
    } finally { githubBrowserPending.current = false; setGithubBrowserBusy(false); }
  };

  const showGitHubClone = (next: GitHubCloneState) => {
    githubCloneRef.current = next;
    setGithubClone(next);
  };

  const cloneGitHubRepository = async (repository: GitHubRepositorySummary) => {
    if (githubCloneStartingRef.current || githubCloneRef.current?.status === "running") return;
    githubCloneStartingRef.current = true;
    setGithubCloneStarting(true);
    setGithubCloneError(null);
    try {
      const destinationParent = await onPickFolder();
      if (!destinationParent) return;
      const response = await window.skaiAgent?.request("github.repositories.clone.start", { repositoryId: repository.id, destinationParent });
      if (!response?.ok) { setGithubCloneError(response?.error?.message ?? "GitHub repository clone could not start."); return; }
      showGitHubClone(response.result as GitHubCloneState);
    } catch {
      setGithubCloneError("Could not confirm clone startup. Check the destination before trying again.");
    } finally {
      githubCloneStartingRef.current = false;
      setGithubCloneStarting(false);
    }
  };

  useEffect(() => {
    if (!githubClone || githubClone.status !== "running") return;
    let disposed = false;
    let timer: number;
    const current = () => !disposed && githubCloneRef.current === githubClone;
    const checkStatus = async () => {
      try {
        const response = await window.skaiAgent?.request("github.repositories.clone.status", { id: githubClone.id });
        if (!current()) return;
        if (!response?.ok) throw new Error();
        const next = response.result as GitHubCloneState;
        if (next?.id !== githubClone.id) throw new Error();
        setGithubCloneError(null);
        showGitHubClone(next);
        if (next.status === "completed" && next.projectId && next.projectName && next.folderPath) {
          onOpenProject({ id: next.projectId, name: next.projectName, instructions: "", folderPaths: [next.folderPath], gitHubRepository: next.repository ?? null, updatedAt: new Date().toISOString() });
        }
      } catch {
        if (!current()) return;
        setGithubCloneError("Clone status is temporarily unavailable. The clone may still be running. Skai will check again.");
        timer = window.setTimeout(checkStatus, 4_000);
      }
    };
    timer = window.setTimeout(checkStatus, 1_000);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [githubClone, onOpenProject]);

  const cancelGitHubClone = async () => {
    const active = githubCloneRef.current;
    if (!active || active.status !== "running" || githubCancelPending.current) return;
    githubCancelPending.current = true;
    try {
      const response = await window.skaiAgent?.request("github.repositories.clone.cancel", { id: active.id });
      const current = githubCloneRef.current;
      if (current?.id !== active.id || current.status !== "running") return;
      if (!response?.ok || (response.result as GitHubCloneState)?.id !== active.id) throw new Error();
      setGithubCloneError(null);
      const next = response.result as GitHubCloneState;
      if (next.status === "cancelled") showGitHubClone(next);
      else setGithubCloneError("Cancellation was requested. Waiting for the clone to stop.");
    } catch {
      if (githubCloneRef.current?.id === active.id && githubCloneRef.current.status === "running") {
        setGithubCloneError("Could not confirm cancellation. Skai will keep checking the clone.");
      }
    } finally { githubCancelPending.current = false; }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const folder = params.get("createProjectFolder");
    const projectName = params.get("createProjectName");
    if (!folder || !projectName) return;
    setName(projectName);
    setInstructions("Build a polished, playable Python Snake game here. Use the selected model to implement the game and verify it runs.");
    setFolders([folder]);
    setDialogOpen(true);
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.hash);
  }, []);

  const visibleProjects = projects.filter((project) => `${project.name} ${project.folderPaths.join(" ")}`.toLowerCase().includes(projectQuery.trim().toLowerCase()));
  const projectTasks = selectedProject ? tasks.filter((task) => task.projectId === selectedProject.id) : [];
  const activeTask = projectTasks.find((task) => ["running", "verifying", "queued", "awaiting_approval"].includes(task.status));
  const harnessCatalog = <details className="coding-harness-adapters"><summary>Execution harnesses · {harnessAdapters.filter((adapter) => adapter.available).length} ready · {harnessAdapters.filter((adapter) => adapter.status === "detected-not-connected").length} detected · contract v{harnessAdapters[0]?.contractVersion ?? 2}</summary><div className="coding-harness-adapters-actions"><span>Refresh detects executables. The optional health probe runs only a bounded <code>--version</code> command; sign-in remains unknown.</span><Button variant="secondary" type="button" disabled={refreshingHarnesses} onClick={() => void refreshHarnessCatalog()}>{refreshingHarnesses ? "Checking…" : "Check harness health"}</Button></div>{harnessRefreshError && <p className="form-error" role="alert">{harnessRefreshError}</p>}<ul>{harnessAdapters.map((adapter) => <li key={adapter.id}><div><strong>{adapter.name}</strong><span className={adapter.available ? "is-ready" : "is-unavailable"}>{adapter.available ? "Ready" : adapter.status === "detected-not-connected" ? "Detected · not connected" : "Not installed"}</span></div><p>{adapter.description}</p><small>{adapter.healthNote} {adapter.authenticationStatus === "unknown" ? "Sign-in status is unknown." : ""}</small>{adapter.prerequisites.length > 0 && <small>Requirements: {adapter.prerequisites.join(" · ")}</small>}<div className="coding-harness-capability-groups"><div><span>Skai integration</span>{adapter.capabilities.length ? <div>{adapter.capabilities.map((capability) => <small className="coding-harness-capability" key={capability}>{capability}</small>)}</div> : <small>Not integrated yet</small>}</div><div><span>Harness-reported features · not verified by Skai</span><div>{adapter.nativeCapabilities.map((capability) => <small className="coding-harness-capability is-native" key={capability}>{capability}</small>)}</div></div></div>{adapter.healthStatus === "not-checked" && adapter.status === "detected-not-connected" && <small>Health not checked yet. Use Check harness health to run a read-only version probe.</small>}{adapter.healthStatus !== "not-checked" && adapter.healthStatus !== "missing" && <small>Health probe: {adapter.healthStatus}{adapter.healthVersion ? ` · ${adapter.healthVersion}` : ""}</small>}{adapter.ownsSessionFormat && <small>Session format belongs to this harness. Skai keeps its task journal authoritative; import and resume are not connected.</small>}</li>)}</ul></details>;
  const projectModelControl = <label className="coding-model-profile"><small>Project default</small><select value={projectModelChoice} onChange={(event) => updateProjectModel(event.target.value)} aria-label="Project default model"><option value="">Use current chat model</option>{availableCodingModels.map((item) => <option key={`${item.provider ?? "Local API"}:${item.model}`} value={`${item.provider ?? "Local API"}:${item.model}`}>{item.displayName || item.model} · {item.provider ?? "Local API"}</option>)}</select><em>{projectModelChoice && selectedModel !== projectModel?.model ? "Chat override active" : projectModelLabel}</em></label>;
  return <div className={`feature-page coding-page ${selectedProject && !projectDirectory ? "coding-page-active" : ""} ${projectDirectory ? "project-directory-page" : ""}`}>
    {projectDirectory ? <>
      <PageHeader eyebrow="WORKSPACES" title="Projects" description="Open a project to work with its files, tasks, terminal, and changes." actions={<><Button variant="secondary" id={`${githubCatalogId}-trigger`} aria-expanded={githubBrowserOpen} aria-controls={githubBrowserOpen ? githubCatalogId : undefined} onClick={() => { if (githubBrowserOpen) setGithubBrowserOpen(false); else { setGithubBrowserOpen(true); void loadGitHubRepositories(); } }}><NavIcon name="project" />GitHub repositories</Button><Button variant="secondary" onClick={() => void openFolderAsProject()}><NavIcon name="project" />Open folder</Button><Button variant="primary" onClick={() => setDialogOpen(true)}><NavIcon name="plus" />New project</Button></>} />
      {githubBrowserOpen && <ProjectGitHubCatalog id={githubCatalogId} snapshot={githubSnapshot} busy={githubBrowserBusy} error={githubBrowserError} cloneBusy={githubCloneStarting || githubClone?.status === "running"}
        onClose={() => { setGithubBrowserOpen(false); document.getElementById(`${githubCatalogId}-trigger`)?.focus(); }} onRefresh={() => void loadGitHubRepositories()} onOpenSettings={() => onNavigate("settings")}
        onOpenRepository={(repository) => void window.skaiAgent?.updates?.open(repository.cloneUrl.replace(/\.git$/, ""))} onCloneRepository={(repository) => void cloneGitHubRepository(repository)}
        cloneStatus={<>{githubClone && <div className={`project-directory-github-clone is-${githubClone.status}`} role={githubClone.status === "failed" ? "alert" : "status"}><div><strong>{githubClone.status === "running" ? `Cloning ${githubClone.repository ?? "repository"}…` : githubClone.status === "completed" ? "Project ready" : githubClone.status === "cancelled" ? "Clone cancelled" : "Clone needs attention"}</strong><span>{githubClone.error ?? githubClone.progress?.at(-1) ?? (githubClone.status === "completed" ? "Opening the Coding workspace…" : "")}</span></div>{githubClone.status === "running" && <Button variant="secondary" type="button" onClick={() => void cancelGitHubClone()}>Cancel</Button>}{githubClone.status === "failed" && <Button variant="ghost" type="button" onClick={() => { githubCloneRef.current = null; setGithubClone(null); }}>Dismiss</Button>}</div>}{githubCloneError && <p className="form-error" role="alert">{githubCloneError}</p>}</>} />}
      <div className="project-directory-toolbar">
        <label className="project-directory-search">
          <span className="sr-only">Search projects and folders</span><NavIcon name="search" />
          <input ref={projectSearchRef} value={projectQuery} onChange={(event) => setProjectQuery(event.target.value)}
            aria-describedby={projectQuery.trim() && visibleProjects.length === 1 ? projectSearchHintId : undefined}
            placeholder="Search projects and folders"
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape" && projectQuery) {
                event.preventDefault();
                event.stopPropagation();
                setProjectQuery("");
              }
              if (event.key === "Enter" && !event.repeat && projectQuery.trim() && visibleProjects.length === 1) {
                event.preventDefault();
                onOpenProject(visibleProjects[0]);
              }
            }} />
        </label>
        <div className="project-directory-search-meta">
          <span role="status">{visibleProjects.length} {visibleProjects.length === 1 ? "project" : "projects"}</span>
          {projectQuery.trim() && visibleProjects.length === 1 && <small id={projectSearchHintId}>Press Enter to open</small>}
        </div>
      </div>
      {visibleProjects.length === 0 ? <div className="project-directory-empty"><EmptyState title={projects.length === 0 ? "No projects yet" : "No projects match"} description={projects.length === 0 ? "Open a folder or create a project to get started." : "Try a different name or folder path."} action={projects.length === 0 ? <Button variant="secondary" onClick={() => void openFolderAsProject()}><NavIcon name="project" />Open folder</Button> : <Button variant="secondary" onClick={() => {
        setProjectQuery("");
        projectSearchRef.current?.focus({ preventScroll: true });
      }}>Clear search</Button>} /></div> : <div className="project-directory-table" role="table" aria-label="Projects"><div className="project-directory-row project-directory-head" role="row"><span role="columnheader">Name</span><span role="columnheader">Path</span><span role="columnheader">Activity</span><span role="columnheader"><span className="sr-only">Actions</span></span></div>{visibleProjects.map((project) => { const projectTaskCount = tasks.filter((task) => task.projectId === project.id).length; const activeProjectTaskCount = tasks.filter((task) => task.projectId === project.id && ["queued", "running", "verifying", "awaiting_approval"].includes(task.status)).length; return <div className="project-directory-row" role="row" key={project.id}><div role="cell"><button type="button" className="project-directory-open" title={project.name} onClick={() => onOpenProject(project)}><NavIcon name="project" /><span>{project.name}</span></button></div><span className="project-directory-path" role="cell" title={project.folderPaths.join("\n")}>{project.folderPaths[0] || "No folder connected"}</span><span className="project-directory-activity" role="cell"><strong>{activeProjectTaskCount ? `${activeProjectTaskCount} active` : "Ready"}</strong><small>{projectTaskCount} task{projectTaskCount === 1 ? "" : "s"} · {new Date(project.updatedAt).toLocaleDateString()}</small></span><div role="cell"><button type="button" className="project-directory-open-action" aria-label={`Open ${project.name}`} onClick={() => onOpenProject(project)}><NavIcon name="arrow-right" /></button></div></div>; })}</div>}
    </> : <>
      {!selectedProject && <div className="coding-empty-actions"><Button variant="primary" onClick={() => onNavigate("projects")}><NavIcon name="plus" />New coding thread</Button><span>Choose a project first; every coding thread stays attached to a workspace.</span></div>}
      {selectedProject ? <><div className="coding-project-heading" data-project-id={selectedProject.id}>
        <details key={selectedProject.id} className="coding-project-overview-disclosure coding-project-details">
          <summary title={`Project details for ${selectedProject.name}`}>
            <span className="sr-only">Project details: </span>
            <NavIcon name="project" />
            <strong title={selectedProject.name}>{selectedProject.name}</strong>
            <NavIcon className="desk-disclosure" name="chevron-right" />
            {gitStatus?.branch && <span className="desk-branch" title={gitStatus.branch}>
              <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="4" cy="3" r="1.8" /><circle cx="12" cy="4" r="1.8" /><circle cx="4" cy="13" r="1.8" /><path d="M4 5v6m8-5c0 5-8 1-8 5" /></svg>
              <b>{gitStatus.branch}</b>
            </span>}
            {!!gitStatus?.changes.length && <span className="desk-changes">{gitStatus.changes.length} {gitStatus.changes.length === 1 ? "change" : "changes"}</span>}
          </summary>
          <div className="desk-overview-content"><CodingProjectOverview project={selectedProject} tasks={projectTasks} files={projectFiles} gitStatus={gitStatus} checks={projectChecks} activity={projectActivity} tools={projectTools} preflight={projectPreflight} preflightError={projectPreflightError} preflightBusy={projectPreflightBusy} onRunPreflight={() => void runProjectPreflight()} airLlmReady={airLlmReady} onToggleTool={toggleProjectTool} onNewThread={() => onNewProjectThread(selectedProject)} onReview={() => onSendReview("Review the current project changes and summarize risks, test coverage, and the safest next step.")} onOpenTerminal={() => onNavigate("terminal")} onRefreshGit={onRefreshGitStatus} /><div className="coding-workspace-context-content"><div className="coding-context-strip" aria-label="Current workspace context">{projectModelControl}<span><small>Branch</small><strong>{gitStatus?.branch ?? "Checking…"}</strong></span><span><small>Model</small><strong title={selectedModelLabel}>{selectedModelLabel}</strong></span><span><small>Task</small><strong title={activeTask?.title}>{activeTask ? `${activeTask.title} · ${activeTask.status}` : "No active task"}</strong></span><span><small>Changes</small><strong>{gitStatus?.changes.length ?? "—"} files</strong></span><span><small>Tools</small><strong>{projectTools.join(" · ") || "None selected"}</strong></span></div>{harnessCatalog}</div>
          </div>
        </details>
        <div className="coding-project-heading-actions">
          <div ref={setPlanSlot} className="desk-plan-slot" />
          <ProjectActivityTimeline projectId={selectedProject.id} projectName={selectedProject.name} tasks={projectTasks} events={projectActivity} busy={projectActivityBusy} open={projectActivityOpen} onOpenChange={setProjectActivityOpen} onRefresh={() => onLoadProjectActivity(selectedProject.id)} /><Button variant="ghost" onClick={() => onNewProjectThread(selectedProject)}><NavIcon name="plus" />New thread</Button><OverflowMenu portalMenu label="Project options" icon={<NavIcon name="more" />} items={[{ label: "Browse projects", onSelect: () => onNavigate("projects") }, { label: "Project settings", onSelect: () => { setEditingDetails(true); setName(selectedProject.name); setInstructions(selectedProject.instructions); setFolders(selectedProject.folderPaths); setDialogOpen(true); } }, { label: "Open activity", onSelect: () => { onLoadProjectActivity(selectedProject.id); setProjectActivityOpen(true); } }, { label: "Open terminal", onSelect: () => onNavigate("terminal") }, { label: "Refresh Git status", disabled: gitBusy, onSelect: onRefreshGitStatus }]} />
        </div>
      </div>
      <CodingPlanSlot.Provider value={planSlot}>
        <CodingSessionView projectThreadId={projectThreadId} workspaceTabId={workspaceTabId} conversationId={conversationId} conversation={conversation} messages={messages} sideChatRequest={sideChatRequest} onNewWorkspaceTab={onNewWorkspaceTab} onStartSubagent={onStartSubagent} projects={projects} models={models} airLlmReady={airLlmReady} selectedProject={selectedProject} tasks={projectTasks} projectFiles={projectFiles} selectedFile={selectedFile} filePreview={filePreview} filePreviewError={filePreviewError} fileDraft={fileDraft} fileOriginal={fileOriginal} fileSummary={fileSummary} fileBusy={fileBusy} fileUndoAvailable={fileUndoAvailable} terminalBusy={terminalBusy} terminalOutput={terminalOutput} terminalExitCode={terminalExitCode} gitStatus={gitStatus} gitBusy={gitBusy} gitDiff={gitDiff} gitDiffBusy={gitDiffBusy} gitCommitBusy={gitCommitBusy} gitPushBusy={gitPushBusy} gitPullRequestBusy={gitPullRequestBusy} projectChecks={projectChecks} projectChecksBusy={projectChecksBusy} projectCheckBusy={projectCheckBusy} onLoadProjectChecks={onLoadProjectChecks} onRunProjectCheck={onRunProjectCheck} onCancelTask={onCancelTask} onTransitionTask={onTransitionTask} onSteerTask={onSteerTask} onDelegateTask={onDelegateTask} onOpenTaskWorktree={onOpenTaskWorktree} onPlanTask={onPlanTask} onExecuteTask={onExecuteTask} onRefreshGitStatus={onRefreshGitStatus} onLoadGitDiff={onLoadGitDiff} onCommitGitChanges={onCommitGitChanges} onSendReview={onSendReview} onPushGitChanges={onPushGitChanges} onCreateGitPullRequest={onCreateGitPullRequest} onOpenProject={onOpenProject} onOpenFile={onOpenFile} onCloseFile={onCloseFile} onDraftChange={onDraftChange} onSaveFile={onSaveFile} onUndoFile={onUndoFile} onRunTerminal={onRunTerminal} onRunProjectPreflight={onRunProjectPreflight} />
      </CodingPlanSlot.Provider></> : <div className="coding-no-project"><EmptyState title="Choose a project to start" description="Browse your projects, then open one to work with files and tasks." action={<Button variant="primary" onClick={() => onNavigate("projects")}><NavIcon name="project" />Browse projects</Button>} />{harnessCatalog}</div>}
    </>}
    <ModalDialog open={dialogOpen} onClose={() => { setDialogOpen(false); setEditingDetails(false); }} titleId="new-project-title" initialFocusRef={projectNameRef}><form onSubmit={(event) => { event.preventDefault(); void createProject(); }}><div className="dialog-heading"><div><p className="section-kicker">{editingDetails ? "PROJECT DETAILS" : "NEW PROJECT"}</p><h3 id="new-project-title">{editingDetails ? "Edit project" : "Create project"}</h3><p>{editingDetails ? "Manage the folders and instructions for this project." : "Choose a name and local folder for this project."}</p></div><button type="button" onClick={() => { setDialogOpen(false); setEditingDetails(false); }} aria-label="Close dialog">×</button></div><label>Project name<input ref={projectNameRef} value={name} onChange={(event) => setName(event.target.value)} placeholder="My project" /></label>{editingDetails && <label>Instructions<textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Optional instructions for this project" rows={3} /></label>}<div className="dialog-folders"><div className="dialog-folders-heading"><span>{editingDetails ? "Connected folders" : "Folder"}</span><Button variant="secondary" type="button" onClick={() => void addFolder()}>{editingDetails ? "Add folder" : folders[0] ? "Change folder" : "Choose folder"}</Button></div>{folders.length === 0 ? <p>{editingDetails ? "No folders connected yet." : "Choose a local folder to continue."}</p> : folders.map((folder) => <div className="dialog-folder" key={folder}><span>{folder}</span>{editingDetails && <button type="button" onClick={() => setFolders((current) => current.filter((item) => item !== folder))}>Remove</button>}</div>)}</div>{editingDetails && folders.length === 0 && <Button variant="secondary" type="button" onClick={() => void addFolder()}>Add folder</Button>}<div className="dialog-actions"><Button variant="ghost" type="button" onClick={() => { setDialogOpen(false); setEditingDetails(false); }}>Cancel</Button><Button variant="primary" type="submit" disabled={saving || !name.trim() || (!editingDetails && folders.length === 0)}>{saving ? "Saving…" : editingDetails ? "Save project" : "Create project"}</Button></div></form></ModalDialog>
  </div>;
}
