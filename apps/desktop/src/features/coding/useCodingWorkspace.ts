import { useCallback, useEffect, useRef, useState } from "react";
import type { DesktopGitDiff, DesktopGitStatus, DesktopHarnessAdapter, DesktopProject, DesktopProjectActivityEvent, DesktopProjectCheck, DesktopProjectFile, DesktopProjectPreview } from "../../../shared/contracts";
import type { Route } from "../../app/types";
import type { AgentRequest } from "../../services/agentClient";
import { loadProjectEditorDraft, removeProjectEditorDraft, saveProjectEditorDraft } from "./projectEditorDraftStore";

type CodingWorkspaceOptions = {
  request: AgentRequest;
  connection: "checking" | "ready" | "error";
  onError: (message: string | null) => void;
  onNavigate: (route: Route) => void;
  route: Route;
};

export function useCodingWorkspace({ request, connection, onError, onNavigate, route }: CodingWorkspaceOptions) {
  const [projects, setProjects] = useState<DesktopProject[]>([]);
  const [harnessAdapters, setHarnessAdapters] = useState<DesktopHarnessAdapter[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [selectedProject, setSelectedProject] = useState<DesktopProject | null>(null);
  const [projectFiles, setProjectFiles] = useState<DesktopProjectFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [fileDraft, setFileDraft] = useState("");
  const [fileOriginal, setFileOriginal] = useState("");
  const [filePreview, setFilePreview] = useState<DesktopProjectPreview | null>(null);
  const [filePreviewError, setFilePreviewError] = useState<string | null>(null);
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [fileUndoId, setFileUndoId] = useState<string | null>(null);
  const [fileSummary, setFileSummary] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [terminalBusy, setTerminalBusy] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string | null>(null);
  const [terminalExitCode, setTerminalExitCode] = useState<number | null>(null);
  const [terminalSessionId, setTerminalSessionId] = useState<string | null>(null);
  const [terminalScreen, setTerminalScreen] = useState<string | null>(null);
  const [gitStatus, setGitStatus] = useState<DesktopGitStatus | null>(null);
  const [gitBusy, setGitBusy] = useState(false);
  const [gitDiff, setGitDiff] = useState<DesktopGitDiff | null>(null);
  const [gitDiffBusy, setGitDiffBusy] = useState(false);
  const [gitCommitBusy, setGitCommitBusy] = useState(false);
  const [gitPushBusy, setGitPushBusy] = useState(false);
  const [gitPullRequestBusy, setGitPullRequestBusy] = useState(false);
  const [projectChecks, setProjectChecks] = useState<DesktopProjectCheck[]>([]);
  const [projectChecksBusy, setProjectChecksBusy] = useState(false);
  const [projectCheckBusy, setProjectCheckBusy] = useState(false);
  const [projectActivity, setProjectActivity] = useState<DesktopProjectActivityEvent[]>([]);
  const [projectActivityBusy, setProjectActivityBusy] = useState(false);
  const projectActivityRequestId = useRef(0);
  const projectSelectionRequestId = useRef(0);
  const projectMutationRef = useRef(0);
  const activeProjectIdRef = useRef<string | null>(null);
  // Terminal replies can outlive a project switch, a new command, or a
  // persistent-session close. Keep a small explicit scope so late IPC
  // responses cannot repaint another project's terminal surface.
  const terminalGenerationRef = useRef(0);
  const terminalOperationRef = useRef(0);
  const terminalProjectRef = useRef<string | null>(null);
  const terminalSessionRef = useRef<string | null>(null);
  const terminalSessionProjectRef = useRef<string | null>(null);
  const restoredProjectSelection = useRef(false);
  const fileReadRequestId = useRef(0);
  const fileWriteRequestId = useRef(0);
  const localFileDrafts = useRef(new Map<string, string>());
  const fileDraftSaveTimer = useRef<number | null>(null);

  const mergeProjectLists = (current: DesktopProject[], loaded: DesktopProject[]) => {
    const loadedIds = new Set(loaded.map((project) => project.id));
    return [...loaded, ...current.filter((project) => !loadedIds.has(project.id))];
  };

  const projectDraftKey = (projectId: string, path: string) => `${projectId}:${path}`;
  const isCurrentProjectOperation = (projectId: string, selectionRequestId: number) =>
    projectSelectionRequestId.current === selectionRequestId && activeProjectIdRef.current === projectId;
  const persistProjectDraftNow = (projectId: string, path: string, content: string) => {
    if (fileDraftSaveTimer.current !== null) window.clearTimeout(fileDraftSaveTimer.current);
    fileDraftSaveTimer.current = null;
    void saveProjectEditorDraft(projectId, path, content);
  };
  const persistCurrentProjectDraft = () => {
    if (!selectedProject || !selectedFile) return;
    const key = projectDraftKey(selectedProject.id, selectedFile);
    const cached = localFileDrafts.current.get(key);
    if (cached === undefined && (fileHash === null || fileDraft === fileOriginal)) return;
    persistProjectDraftNow(selectedProject.id, selectedFile, cached ?? fileDraft);
  };
  const updateFileDraft = (content: string) => {
    setFileDraft(content);
    if (!selectedProject || !selectedFile) return;
    const key = projectDraftKey(selectedProject.id, selectedFile);
    if (content === fileOriginal) {
      localFileDrafts.current.delete(key);
      if (fileDraftSaveTimer.current !== null) window.clearTimeout(fileDraftSaveTimer.current);
      fileDraftSaveTimer.current = null;
      void removeProjectEditorDraft(selectedProject.id, selectedFile);
      return;
    }
    localFileDrafts.current.set(key, content);
    if (fileDraftSaveTimer.current !== null) window.clearTimeout(fileDraftSaveTimer.current);
    const projectId = selectedProject.id;
    const path = selectedFile;
    fileDraftSaveTimer.current = window.setTimeout(() => {
      fileDraftSaveTimer.current = null;
      void saveProjectEditorDraft(projectId, path, localFileDrafts.current.get(projectDraftKey(projectId, path)) ?? content);
    }, 250);
  };

  useEffect(() => {
    if (connection !== "ready") return;
    const hydrationMutation = projectMutationRef.current;
    void request("projects.list").then((response) => {
      if (!response.ok) { onError(response.error?.message ?? "Projects could not be loaded."); return; }
      const loadedProjects = (response.result as DesktopProject[]) ?? [];
      setProjects((current) => projectMutationRef.current === hydrationMutation ? loadedProjects : mergeProjectLists(current, loadedProjects));
      setProjectsLoaded(true);
    }).catch(() => onError("Projects could not be loaded."));
  }, [connection, onError, request]);

  const refreshHarnessAdapters = useCallback(async (probe = false): Promise<DesktopHarnessAdapter[]> => {
    const response = await request("harness.adapters.list", probe ? { probe: true } : undefined);
    if (!response.ok) throw new Error(response.error?.message ?? "Harness availability could not be refreshed.");
    const result = response.result as { adapters?: DesktopHarnessAdapter[] } | undefined;
    const adapters = result?.adapters ?? [];
    setHarnessAdapters(adapters);
    return adapters;
  }, [request]);

  useEffect(() => {
    if (connection !== "ready") return;
    void refreshHarnessAdapters().catch(() => setHarnessAdapters([]));
  }, [connection, refreshHarnessAdapters]);

  const pickProjectFolder = async () => {
    const response = await request("workspace.pickFolder");
    if (!response.ok) { onError(response.error?.message ?? "Folder picker failed."); return null; }
    return (response.result as { path?: string | null }).path ?? null;
  };

  const saveProject = async (name: string, instructions: string, folderPaths: string[], id?: string): Promise<DesktopProject | null> => {
    const mutationId = ++projectMutationRef.current;
    const response = await request("project.save", { name, instructions, folderPaths, ...(id ? { id } : {}) });
    if (!response.ok) { onError(response.error?.message ?? "Project could not be saved."); return null; }
    const result = response.result as { id?: string; updatedAt?: string };
    const createdId = result.id;
    if (!createdId) { onError("Project was saved, but Skai could not identify it to open the workspace."); return null; }
    const savedProject: DesktopProject = { ...(projects.find((project) => project.id === createdId) ?? {} as DesktopProject), id: createdId, name, instructions, folderPaths, updatedAt: result.updatedAt ?? new Date().toISOString(), gitHubRepository: projects.find((project) => project.id === createdId)?.gitHubRepository ?? null };
    const refreshed = await request("projects.list");
    if (mutationId !== projectMutationRef.current) return savedProject;
    if (!refreshed.ok) { setProjects((current) => [savedProject, ...current.filter((project) => project.id !== createdId)]); onError(null); return savedProject; }
    const updatedProjects = (refreshed.result as DesktopProject[]) ?? [];
    const createdProject = updatedProjects.find((project) => project.id === createdId) ?? savedProject;
    const finalProjects = updatedProjects.some((project) => project.id === createdId) ? updatedProjects : [savedProject, ...updatedProjects];
    setProjects((current) => mergeProjectLists(current, finalProjects));
    setSelectedProject((current) => current?.id === createdId ? finalProjects.find((project) => project.id === createdId) ?? savedProject : current);
    onError(null);
    return createdProject;
  };

  const selectProject = async (project: DesktopProject, navigateToProject = true) => {
    const selectionRequestId = ++projectSelectionRequestId.current;
    persistCurrentProjectDraft();
    const previousTerminalSessionId = terminalSessionRef.current;
    terminalGenerationRef.current += 1;
    terminalOperationRef.current += 1;
    terminalProjectRef.current = project.id;
    activeProjectIdRef.current = project.id;
    terminalSessionRef.current = null;
    terminalSessionProjectRef.current = null;
    setTerminalBusy(false);
    setTerminalOutput(null);
    setTerminalExitCode(null);
    setTerminalSessionId(null);
    setTerminalScreen(null);
    if (previousTerminalSessionId) {
      void request("project.terminal.close", { sessionId: previousTerminalSessionId }).catch(() => undefined);
    }
    projectActivityRequestId.current += 1;
    setProjectActivity([]);
    setProjectActivityBusy(false);
    setProjectChecksBusy(false);
    setProjectCheckBusy(false);
    setGitBusy(false);
    setGitDiffBusy(false);
    setGitCommitBusy(false);
    setGitPushBusy(false);
    setGitPullRequestBusy(false);
    fileReadRequestId.current += 1;
    fileWriteRequestId.current += 1;
    setFileBusy(false);
    localStorage.setItem("skai.selectedProject", project.id);
    setSelectedFile(null); setFileDraft(""); setFileOriginal(""); setFilePreview(null); setFilePreviewError(null); setFileHash(null); setFileUndoId(null); setGitStatus(null); setGitDiff(null);
    // Keep the workspace anchored to the user's selection while the file index loads.
    // A project row should open the Coding surface immediately; a later failed request
    // still clears this optimistic selection and returns the user to Projects.
    setSelectedProject(project);
    const response = await request("project.files", { id: project.id });
    if (selectionRequestId !== projectSelectionRequestId.current) return;
    if (!response.ok) { setSelectedProject(null); activeProjectIdRef.current = null; terminalProjectRef.current = null; terminalGenerationRef.current += 1; setProjectFiles([]); localStorage.removeItem("skai.selectedProject"); onError(`${response.error?.message ?? "Project folder is unavailable."} Reconnect its folder in Projects.`); if (navigateToProject) onNavigate("projects"); return; }
    const result = response.result as { files: DesktopProjectFile[]; protectedFilesSkipped: number; hitEntryLimit: boolean };
    if (selectionRequestId !== projectSelectionRequestId.current) return;
    setProjectFiles(result.files ?? []);
    void loadProjectChecks(project.id);
    void loadProjectActivity(project.id);
    setFileSummary(`${result.files.length} readable files · ${result.protectedFilesSkipped} protected names hidden${result.hitEntryLimit ? " · entry limit reached" : ""}`);
    await refreshGitStatus(project.id);
    if (navigateToProject) onNavigate("coding");
  };

  useEffect(() => {
    if (route !== "coding" || connection !== "ready" || !projectsLoaded || restoredProjectSelection.current) return;
    restoredProjectSelection.current = true;
    if (selectedProject) return;
    const storedProjectId = localStorage.getItem("skai.selectedProject");
    if (!storedProjectId) return;
    const storedProject = projects.find((project) => project.id === storedProjectId);
    if (!storedProject) {
      localStorage.removeItem("skai.selectedProject");
      return;
    }
    void selectProject(storedProject, false);
  }, [connection, projects, projectsLoaded, route, selectedProject]);

  const loadProjectChecks = async (projectId = selectedProject?.id) => {
    if (!projectId || projectChecksBusy) return;
    const selectionRequestId = projectSelectionRequestId.current;
    setProjectChecksBusy(true);
    const response = await request("project.checks.list", { id: projectId });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return;
    setProjectChecksBusy(false);
    if (!response.ok) { setProjectChecks([]); onError(response.error?.message ?? "Project checks could not be detected."); return; }
    setProjectChecks((response.result as { checks?: DesktopProjectCheck[] }).checks ?? []);
  };

  const loadProjectActivity = async (projectId = selectedProject?.id) => {
    if (!projectId) return;
    const requestId = ++projectActivityRequestId.current;
    setProjectActivityBusy(true);
    try {
      const response = await request("project.activity.list", { id: projectId });
      if (requestId !== projectActivityRequestId.current) return;
      if (!response.ok) { setProjectActivity([]); onError(response.error?.message ?? "Project activity could not be loaded."); return; }
      const result = response.result as { activity?: DesktopProjectActivityEvent[] };
      setProjectActivity(result.activity ?? []);
    } catch (error) {
      if (requestId === projectActivityRequestId.current) {
        setProjectActivity([]);
        onError(error instanceof Error ? error.message : "Project activity could not be loaded.");
      }
    } finally {
      if (requestId === projectActivityRequestId.current) setProjectActivityBusy(false);
    }
  };

  const runProjectCheck = async (projectId: string, taskId: string, checkId: string) => {
    if (projectCheckBusy) return;
    const selectionRequestId = projectSelectionRequestId.current;
    setProjectCheckBusy(true);
    const response = await request("project.check.run", { projectId, taskId, checkId });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return null;
    setProjectCheckBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "The selected project check failed to run."); return null; }
    void loadProjectActivity(projectId);
    onError(null);
    return response.result;
  };

  const refreshGitStatus = async (projectId = selectedProject?.id) => {
    if (!projectId || gitBusy) return;
    const selectionRequestId = projectSelectionRequestId.current;
    setGitBusy(true);
    const response = await request("project.git.status", { id: projectId });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return;
    setGitBusy(false);
    if (!response.ok) { setGitStatus(null); onError(response.error?.message ?? "Git status could not be loaded."); return; }
    setGitStatus(response.result as DesktopGitStatus);
    onError(null);
  };

  const loadGitDiff = async (selectedPaths?: string[]) => {
    if (!selectedProject || !gitStatus?.changes.length || gitDiffBusy) return;
    const projectId = selectedProject.id;
    const selectionRequestId = projectSelectionRequestId.current;
    const paths = selectedPaths?.length ? selectedPaths : gitStatus.changes.map((change) => change.path);
    setGitDiffBusy(true);
    const response = await request("project.git.diff", { id: projectId, paths });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return;
    setGitDiffBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Git diff could not be loaded."); return; }
    setGitDiff(response.result as DesktopGitDiff);
    onError(null);
  };

  const commitGitChanges = async (message: string, selectedPaths?: string[], selectedHunks?: Record<string, number[]>) => {
    if (!selectedProject || !gitStatus?.changes.length || !message.trim() || gitCommitBusy) return false;
    const projectId = selectedProject.id;
    const selectionRequestId = projectSelectionRequestId.current;
    const paths = (selectedPaths?.length ? selectedPaths : gitStatus.changes.map((change) => change.path)).filter((path, index, all) => all.indexOf(path) === index);
    if (!paths.length) return false;
    setGitCommitBusy(true);
    const response = await request("project.git.commit", { id: projectId, paths, message: message.trim(), ...(selectedHunks ? { hunks: selectedHunks } : {}) });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return false;
    setGitCommitBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Local Git commit was rejected."); return false; }
    setGitDiff(null);
    void loadProjectActivity(projectId);
    await refreshGitStatus(projectId);
    onError(null);
    return true;
  };

  const pushGitChanges = async () => {
    if (!selectedProject || gitPushBusy) return false;
    const projectId = selectedProject.id;
    const selectionRequestId = projectSelectionRequestId.current;
    setGitPushBusy(true);
    const response = await request("project.git.push", { id: projectId });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return false;
    setGitPushBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Git push was rejected."); return false; }
    void loadProjectActivity(projectId);
    await refreshGitStatus(projectId);
    onError(null);
    return true;
  };

  const createGitPullRequest = async (title: string, body: string, draft = false) => {
    if (!selectedProject || gitPullRequestBusy || !title.trim()) return false;
    const projectId = selectedProject.id;
    const selectionRequestId = projectSelectionRequestId.current;
    setGitPullRequestBusy(true);
    const response = await request("project.git.pullRequest", { id: projectId, title: title.trim(), body: body.trim(), draft });
    if (!isCurrentProjectOperation(projectId, selectionRequestId)) return false;
    setGitPullRequestBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Pull request creation was unavailable."); return false; }
    void loadProjectActivity(projectId);
    onError(null);
    return true;
  };

  const openProjectFile = async (relativePath: string, preserveCurrentDraft = true, projectOverride?: DesktopProject) => {
    const activeProject = projectOverride ?? selectedProject;
    if (!activeProject) return;
    if (selectedFile && preserveCurrentDraft) persistCurrentProjectDraft();
    const requestId = ++fileReadRequestId.current;
    fileWriteRequestId.current += 1;
    setFileBusy(false);
    setSelectedFile(relativePath); setFileDraft(""); setFileOriginal(""); setFilePreview(null); setFilePreviewError(null); setFileHash(null); setFileUndoId(null);
    const suffix = relativePath.toLowerCase().split(".").pop() ?? "";
    const kind = (activeProject.id === selectedProject?.id ? projectFiles.find((file) => file.relativePath === relativePath)?.kind : undefined) ?? (suffix === "pdf" ? "pdf" : ["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(suffix) ? "image" : "text");
    if (kind === "image" || kind === "pdf") {
      const previewResponse = await request("project.preview.read", { id: activeProject.id, relativePath });
      if (requestId !== fileReadRequestId.current) return;
      if (!previewResponse.ok) { const message = previewResponse.error?.message ?? "Project file preview failed."; setFilePreviewError(message); onError(message); return; }
      setFilePreview(previewResponse.result as DesktopProjectPreview);
      setFilePreviewError(null);
      onError(null);
      return;
    }
    const response = await request("project.file.read", { id: activeProject.id, relativePath });
    if (requestId !== fileReadRequestId.current) return;
    if (!response.ok) { onError(response.error?.message ?? "File preview failed."); return; }
    const result = response.result as { content: string; hash: string };
    const draftKey = projectDraftKey(activeProject.id, relativePath);
    const savedDraft = localFileDrafts.current.has(draftKey) ? localFileDrafts.current.get(draftKey)! : await loadProjectEditorDraft(activeProject.id, relativePath);
    if (requestId !== fileReadRequestId.current) return;
    const content = savedDraft ?? result.content;
    if (savedDraft !== null && savedDraft !== undefined) localFileDrafts.current.set(draftKey, savedDraft);
    else localFileDrafts.current.delete(draftKey);
    setFileDraft(content); setFileOriginal(result.content); setFileHash(result.hash);
  };

  const closeProjectFile = () => { persistCurrentProjectDraft(); fileReadRequestId.current += 1; fileWriteRequestId.current += 1; setFileBusy(false); setSelectedFile(null); setFileDraft(""); setFileOriginal(""); setFilePreview(null); setFilePreviewError(null); setFileHash(null); setFileUndoId(null); };

  const saveProjectFile = async () => {
    if (!selectedProject || !selectedFile || fileBusy) return false;
    if (!fileHash) { onError("The selected file is still loading. Wait for the editor to finish loading, then save again."); return false; }
    const projectId = selectedProject.id;
    const relativePath = selectedFile;
    const draft = fileDraft;
    const expectedHash = fileHash;
    const readRequestId = fileReadRequestId.current;
    const writeRequestId = ++fileWriteRequestId.current;
    const isCurrentWrite = () => fileReadRequestId.current === readRequestId && fileWriteRequestId.current === writeRequestId;
    setFileBusy(true);
    const response = await request("project.file.write", { id: projectId, relativePath, content: draft, expectedHash });
    if (!isCurrentWrite()) return false;
    setFileBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "File edit was rejected."); return false; }
    const result = response.result as { hash: string; undoId: string };
    setFileHash(result.hash); setFileOriginal(draft); setFileUndoId(result.undoId);
    if (isCurrentWrite()) {
      if (fileDraftSaveTimer.current !== null) window.clearTimeout(fileDraftSaveTimer.current);
      fileDraftSaveTimer.current = null;
      localFileDrafts.current.delete(projectDraftKey(projectId, relativePath));
      void removeProjectEditorDraft(projectId, relativePath);
    }
    onError(null);
    return true;
  };

  const undoProjectFile = async () => {
    if (!fileUndoId || fileBusy) return;
    const projectId = selectedProject?.id;
    const relativePath = selectedFile;
    if (!projectId || !relativePath) return;
    const readRequestId = fileReadRequestId.current;
    const writeRequestId = ++fileWriteRequestId.current;
    const undoId = fileUndoId;
    const isCurrentWrite = () => fileReadRequestId.current === readRequestId && fileWriteRequestId.current === writeRequestId;
    setFileBusy(true);
    const response = await request("project.file.undo", { undoId });
    if (!isCurrentWrite()) return;
    setFileBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Undo was rejected."); return; }
    setFileUndoId(null);
    if (isCurrentWrite()) {
      if (fileDraftSaveTimer.current !== null) window.clearTimeout(fileDraftSaveTimer.current);
      fileDraftSaveTimer.current = null;
      localFileDrafts.current.delete(projectDraftKey(projectId, relativePath));
      await removeProjectEditorDraft(projectId, relativePath);
      setFileHash(null);
      setFileDraft("");
    }
    if (isCurrentWrite()) await openProjectFile(relativePath, false, selectedProject ?? undefined);
  };

  const runTerminal = async (projectId: string, command: string, cwd: string) => {
    const operationGeneration = terminalGenerationRef.current;
    const operationId = ++terminalOperationRef.current;
    const isCurrentOperation = () => terminalGenerationRef.current === operationGeneration
      && terminalOperationRef.current === operationId
      && terminalProjectRef.current === projectId;
    setTerminalBusy(true); setTerminalOutput(null);
    const response = await request("project.command.run", { id: projectId, command, relativeWorkingDirectory: cwd || ".", timeoutSeconds: 30 });
    if (!isCurrentOperation()) return;
    setTerminalBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Command failed to run."); return; }
    const result = response.result as { output: string; exitCode: number; timedOut: boolean; outputTruncated: boolean; isolationStatus?: string };
    setTerminalOutput(`${result.output || "(no output)"}${result.timedOut ? "\n\n[command timed out]" : result.outputTruncated ? "\n\n[output truncated]" : ""}${result.isolationStatus ? `\n\n[${result.isolationStatus}]` : ""}`);
    setTerminalExitCode(result.exitCode);
  };

  const startTerminalSession = async (projectId: string, cwd: string) => {
    const operationGeneration = terminalGenerationRef.current;
    const operationId = ++terminalOperationRef.current;
    const isCurrentOperation = () => terminalGenerationRef.current === operationGeneration
      && terminalOperationRef.current === operationId
      && terminalProjectRef.current === projectId;
    setTerminalBusy(true);
    const response = await request("project.terminal.start", { id: projectId, relativeWorkingDirectory: cwd || ".", columns: 100, rows: 26 });
    if (!isCurrentOperation()) {
      if (response.ok) {
        const staleSessionId = (response.result as { sessionId?: string }).sessionId;
        if (staleSessionId) void request("project.terminal.close", { sessionId: staleSessionId }).catch(() => undefined);
      }
      return false;
    }
    setTerminalBusy(false);
    if (!response.ok) { onError(response.error?.message ?? "Persistent terminal could not start."); return false; }
    const result = response.result as { sessionId: string; screen: string; exitCode?: number | null };
    terminalSessionRef.current = result.sessionId;
    terminalSessionProjectRef.current = projectId;
    setTerminalSessionId(result.sessionId); setTerminalScreen(result.screen); setTerminalExitCode(result.exitCode ?? null); onError(null); return true;
  };

  const writeTerminalSession = async (text: string) => {
    const sessionId = terminalSessionRef.current;
    const sessionProjectId = terminalSessionProjectRef.current;
    if (!sessionId || !sessionProjectId || !text) return false;
    const operationId = ++terminalOperationRef.current;
    const isCurrentOperation = () => terminalOperationRef.current === operationId
      && terminalSessionRef.current === sessionId
      && terminalSessionProjectRef.current === sessionProjectId
      && terminalProjectRef.current === sessionProjectId;
    const response = await request("project.terminal.write", { sessionId, text });
    if (!isCurrentOperation()) return false;
    if (!response.ok) { onError(response.error?.message ?? "Terminal input could not be sent."); return false; }
    const result = response.result as { screen: string; exitCode?: number | null };
    setTerminalScreen(result.screen); setTerminalExitCode(result.exitCode ?? null); return true;
  };

  const refreshTerminalSession = async () => {
    const sessionId = terminalSessionRef.current;
    const sessionProjectId = terminalSessionProjectRef.current;
    if (!sessionId || !sessionProjectId) return false;
    const operationId = ++terminalOperationRef.current;
    const isCurrentOperation = () => terminalOperationRef.current === operationId
      && terminalSessionRef.current === sessionId
      && terminalSessionProjectRef.current === sessionProjectId
      && terminalProjectRef.current === sessionProjectId;
    const response = await request("project.terminal.read", { sessionId });
    if (!isCurrentOperation()) return false;
    if (!response.ok) { onError(response.error?.message ?? "Terminal screen could not be read."); return false; }
    const result = response.result as { screen: string; exitCode?: number | null };
    setTerminalScreen(result.screen); setTerminalExitCode(result.exitCode ?? null); return true;
  };

  const closeTerminalSession = async () => {
    const sessionId = terminalSessionRef.current;
    const sessionProjectId = terminalSessionProjectRef.current;
    if (!sessionId || !sessionProjectId) return true;
    const operationId = ++terminalOperationRef.current;
    const isCurrentOperation = () => terminalOperationRef.current === operationId
      && terminalSessionRef.current === sessionId
      && terminalSessionProjectRef.current === sessionProjectId;
    const response = await request("project.terminal.close", { sessionId });
    if (!isCurrentOperation()) return false;
    if (!response.ok) { onError(response.error?.message ?? "Terminal session could not be closed."); return false; }
    terminalSessionRef.current = null;
    terminalSessionProjectRef.current = null;
    setTerminalSessionId(null); setTerminalScreen(null); setTerminalExitCode(null); return true;
  };

  return { projects, projectsLoaded, harnessAdapters, refreshHarnessAdapters, selectedProject, projectFiles, selectedFile, fileDraft, fileOriginal, filePreview, filePreviewError, fileSummary, fileBusy, fileUndoAvailable: Boolean(fileUndoId), terminalBusy, terminalOutput, terminalExitCode, terminalSessionId, terminalScreen, gitStatus, gitBusy, gitDiff, gitDiffBusy, gitCommitBusy, gitPushBusy, gitPullRequestBusy, projectChecks, projectChecksBusy, projectCheckBusy, projectActivity, projectActivityBusy, pickProjectFolder, saveProject, selectProject, openProjectFile, closeProjectFile, setFileDraft: updateFileDraft, saveProjectFile, undoProjectFile, runTerminal, startTerminalSession, writeTerminalSession, refreshTerminalSession, closeTerminalSession, refreshGitStatus, loadGitDiff, commitGitChanges, pushGitChanges, createGitPullRequest, loadProjectChecks, loadProjectActivity, runProjectCheck };
}
