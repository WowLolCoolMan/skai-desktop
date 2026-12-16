import { useCallback, useEffect, useState } from "react";
import { reorderItem } from "../../app/reorderItem";

export type CodingPanePanel = "activity" | "editor" | "files-changes" | "side-chat" | "terminal" | "review" | "scratchpad" | "preview";
export type CodingPanePage = { id: string; panel: CodingPanePanel; filePath?: string };
export type CodingPanePreset = "single" | "chat-files" | "chat-terminal" | "review" | "research";

export function canRestoreCodingSplit(pages: CodingPanePage[], isSplitOpen: boolean) {
  return !isSplitOpen && pages.length > 1;
}

const DEFAULT_PAGES: CodingPanePage[] = [
  { id: "coding-editor", panel: "editor" },
];

const pagePanels: CodingPanePanel[] = ["activity", "editor", "files-changes", "side-chat", "terminal", "review", "scratchpad", "preview"];
const MAX_PAGES = 24;

const PRESET_PAGES: Record<CodingPanePreset, CodingPanePage[]> = {
  single: [{ id: "coding-editor", panel: "editor" }],
  "chat-files": [{ id: "coding-side-chat", panel: "side-chat" }, { id: "coding-files-changes", panel: "files-changes" }],
  "chat-terminal": [{ id: "coding-side-chat", panel: "side-chat" }, { id: "coding-terminal", panel: "terminal" }],
  review: [{ id: "coding-editor", panel: "editor" }, { id: "coding-side-chat", panel: "side-chat" }, { id: "coding-files-changes", panel: "files-changes" }],
  research: [{ id: "coding-side-chat", panel: "side-chat" }, { id: "coding-scratchpad", panel: "scratchpad" }, { id: "coding-files-changes", panel: "files-changes" }],
};

const pagesKey = (projectId: string) => `skai.coding.panePages.${projectId}`;
const versionKey = (projectId: string) => `skai.coding.panePagesVersion.${projectId}`;
const activePageKey = (projectId: string) => `skai.coding.activePanePage.${projectId}`;
const splitOpenKey = (projectId: string) => `skai.coding.splitOpen.${projectId}`;
const PANE_ORDER: CodingPanePanel[] = ["activity", "editor", "side-chat", "files-changes", "terminal", "review", "scratchpad", "preview"];
const presetKey = (projectId: string) => `skai.coding.panePreset.${projectId}`;

function normalizeCodingPanePage(value: unknown): CodingPanePage | null {
  if (!value || typeof value !== "object") return null;
  const page = value as Partial<CodingPanePage>;
  if (typeof page.id !== "string" || typeof page.panel !== "string" || (page.filePath !== undefined && typeof page.filePath !== "string")) return null;
  const panel = page.panel as string;
  if (panel === "files" || panel === "changes" || panel === "files-changes") return { id: "coding-files-changes", panel: "files-changes" };
  return pagePanels.includes(page.panel as CodingPanePanel) ? { ...page, panel: page.panel as CodingPanePanel } as CodingPanePage : null;
}

function normalizeCodingPanePageId(id: string | null) {
  return id === "coding-files" || id === "coding-changes" ? "coding-files-changes" : id;
}

export function codingPanePageTitle(page: CodingPanePage) {
  if (page.filePath) return page.filePath.split(/[\\/]/).pop() ?? page.filePath;
  return page.panel === "activity" ? "Activity" : page.panel === "side-chat" ? "Side chat" : page.panel === "editor" ? "Editor" : page.panel === "files-changes" ? "Files & Changes" : page.panel === "terminal" ? "Terminal" : page.panel === "review" ? "Review" : page.panel === "scratchpad" ? "Scratchpad" : "Preview";
}

export function useCodingPaneWorkspace(projectId: string, legacyProjectId = projectId, projectThreadId?: string | null) {
  const paneScopeId = projectThreadId ? "thread:" + JSON.stringify([legacyProjectId, projectThreadId]) : projectId;
  const [pages, setPages] = useState<CodingPanePage[]>(DEFAULT_PAGES);
  const [activePageId, setActivePageId] = useState("coding-editor");
  const [loadedProjectId, setLoadedProjectId] = useState<string | null>(null);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [splitLoadedProjectId, setSplitLoadedProjectId] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<CodingPanePreset | null>(null);

  useEffect(() => {
    if (window.skaiAgent?.benchmark?.mode) {
      setPages([{ id: "coding-activity", panel: "activity" }, { id: "coding-preview", panel: "preview" }]);
      setActivePageId("coding-preview");
      setIsSplitOpen(true);
      setLoadedProjectId(paneScopeId);
      setSplitLoadedProjectId(paneScopeId);
      return;
    }
    let restoredPages = DEFAULT_PAGES;
    let legacyEditorPageIds: string[] = [];
    let storedVersion = 0;
    let savedSplit: string | null = null;
    try {
      storedVersion = Number(localStorage.getItem(versionKey(paneScopeId)) ?? 0);
      savedSplit = projectThreadId ? localStorage.getItem(splitOpenKey(paneScopeId)) : null;
      const scopedValue = localStorage.getItem(pagesKey(paneScopeId))
        ?? (projectThreadId ? localStorage.getItem(pagesKey(projectId)) : null);
      const legacyValue = paneScopeId !== legacyProjectId ? localStorage.getItem(pagesKey(legacyProjectId)) : null;
      const stored = JSON.parse(scopedValue ?? legacyValue ?? "null");
      if (Array.isArray(stored)) {
        const valid = stored.map(normalizeCodingPanePage).filter((page): page is CodingPanePage => page !== null)
          .filter((page, index, items) => items.findIndex((entry) => entry.id === page.id) === index);
        if (valid.length) {
          const editorPages = valid.filter((page) => page.panel === "editor");
          legacyEditorPageIds = editorPages.map((page) => page.id);
          const primaryEditor = editorPages.find((page) => page.id === "coding-editor") ?? editorPages[0];
          restoredPages = valid
            .filter((page) => page.panel !== "editor" || page === primaryEditor)
            .map((page) => page === primaryEditor ? { id: "coding-editor", panel: "editor" as const } : page)
            .slice(0, MAX_PAGES);
          const legacyDefaultOrder = restoredPages.map((page) => page.panel).join(",") === "side-chat,editor,files-changes";
          if (legacyDefaultOrder) {
            restoredPages = [...restoredPages].sort((a, b) => PANE_ORDER.indexOf(a.panel) - PANE_ORDER.indexOf(b.panel));
          }
          if (storedVersion < 9) {
            const requiredPanels: CodingPanePanel[] = ["activity", "terminal", "review"];
            restoredPages = [...restoredPages, ...DEFAULT_PAGES.filter((page) => requiredPanels.includes(page.panel) && !restoredPages.some((existing) => existing.panel === page.panel))];
          }
        }
      }
      localStorage.setItem(versionKey(paneScopeId), "9");
    } catch { /* use the standard project pages */ }

    const storedActiveId = localStorage.getItem(activePageKey(paneScopeId))
      ?? (paneScopeId !== legacyProjectId ? localStorage.getItem(activePageKey(legacyProjectId)) : null);
    // Start with existing file names and changes, not a blank editor. Opening a
    // diff or reading a file still requires an explicit choice in the workspace.
    const firstVisit = Boolean(projectThreadId && savedSplit === null);
    if (firstVisit) {
      if (restoredPages.length === 1 && restoredPages[0].panel === "editor") restoredPages = [];
      if (!restoredPages.some((page) => page.panel === "files-changes")) {
        restoredPages = [{ id: "coding-files-changes", panel: "files-changes" as const }, ...restoredPages].slice(0, MAX_PAGES);
      }
    }
    setPages(restoredPages);
    setActivePreset(null);
    const storedPageId = normalizeCodingPanePageId(storedActiveId);
    const normalizedActiveId = storedPageId && legacyEditorPageIds.includes(storedPageId) ? "coding-editor" : storedPageId;
    setActivePageId(firstVisit ? "coding-files-changes" : normalizedActiveId && restoredPages.some((page) => page.id === normalizedActiveId)
      ? normalizedActiveId
      : restoredPages.find((page) => page.panel === "activity")?.id ?? restoredPages[0].id);
    setIsSplitOpen(firstVisit || savedSplit === "true");
    setLoadedProjectId(paneScopeId);
    setSplitLoadedProjectId(paneScopeId);
  }, [legacyProjectId, paneScopeId, projectId, projectThreadId]);

  useEffect(() => {
    if (loadedProjectId !== paneScopeId) return;
    try {
      localStorage.setItem(pagesKey(paneScopeId), JSON.stringify(pages));
      localStorage.setItem(activePageKey(paneScopeId), activePageId);
    } catch { /* keep the in-memory workspace usable when storage is unavailable */ }
  }, [activePageId, loadedProjectId, pages, paneScopeId]);

  useEffect(() => {
    if (splitLoadedProjectId !== paneScopeId) return;
    try { localStorage.setItem(splitOpenKey(paneScopeId), String(isSplitOpen)); }
    catch { /* split layout remains available for the current session */ }
  }, [isSplitOpen, paneScopeId, splitLoadedProjectId]);

  const activePage = pages.find((page) => page.id === activePageId) ?? pages[0] ?? null;

  const openPanel = useCallback((panel: CodingPanePanel, filePath?: string) => {
    // Keep one Editor page in the project tools strip. Open files as Editor
    // tabs inside it instead of adding a second page tab for every file.
    const id = panel === "editor"
      ? pages.find((page) => page.panel === "editor")?.id ?? "coding-editor"
      : filePath ? `coding-file-${filePath}` : `coding-${panel}`;
    setIsSplitOpen(true);
    setActivePreset(null);
    setPages((current) => current.some((page) => page.id === id)
      ? current
      : [...current, { id, panel }].slice(-MAX_PAGES));
    setActivePageId(id);
  }, [pages]);

  const closePage = useCallback((pageId: string) => {
    if (pages.length <= 1) return;
    const index = pages.findIndex((page) => page.id === pageId);
    const remaining = pages.filter((page) => page.id !== pageId);
    setPages(remaining);
    setActivePreset(null);
    if (activePageId === pageId) setActivePageId(remaining[Math.min(Math.max(index, 0), remaining.length - 1)].id);
  }, [activePageId, pages]);

  const reorderPage = useCallback((sourceId: string, targetId: string) => {
    setPages((current) => reorderItem(current, sourceId, targetId, (page) => page.id));
    setActivePreset(null);
  }, []);

  const selectPage = useCallback((page: CodingPanePage) => setActivePageId(page.id), []);
  const applyPreset = useCallback((preset: CodingPanePreset) => {
    const nextPages = PRESET_PAGES[preset].map((page) => ({ ...page }));
    setPages(nextPages);
    setIsSplitOpen(preset !== "single");
    setActivePageId(preset === "chat-terminal" ? "coding-terminal" : nextPages[preset === "single" ? 0 : 1]?.id ?? nextPages[0].id);
    setActivePreset(preset);
    localStorage.setItem(presetKey(paneScopeId), preset);
  }, [paneScopeId]);
  const ensureSplitOpen = useCallback(() => setIsSplitOpen(true), []);
  const closeSplitView = useCallback(() => setIsSplitOpen(false), []);

  return { pages, activePageId, activePage, panel: activePage?.panel ?? null, isSplitOpen, activePreset, openPanel, closePage, reorderPage, selectPage, applyPreset, ensureSplitOpen, closeSplitView };
}
