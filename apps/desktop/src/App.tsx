import { HomeModeSwitch } from "./features/chat/HomeModeSwitch";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { AppRouteView } from "./app/AppRouteView";
import { useDesktopWorkspace } from "./app/useDesktopWorkspace";
import { Sidebar } from "./components/layout/Sidebar";
import { SkaiProfiler } from "./components/layout/SkaiProfiler";
import { dismissSettings, personaWorkshopLocation, routeFromLocation } from "./app/navigation";
import { rememberVoiceReturn } from "./app/voiceReturn";
import { GlobalRail, trayOwner } from "./components/layout/GlobalRail";
import { WorkspaceTabs } from "./components/layout/WorkspaceTabs";
import { Toolbar, type WorkspaceLayoutPreset } from "./components/layout/Toolbar";
import { CommandPalette } from "./components/overlays/CommandPalette";
import { CloseChoiceDialog } from "./components/overlays/CloseChoiceDialog";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { UpdateNotice } from "./components/overlays/UpdateNotice";
import { NavIcon } from "./components/ui/NavIcon";
import { AchievementToast } from "./components/overlays/AchievementToast";
import type { DesktopTask } from "../shared/contracts";
import { TaskNotificationMonitor } from "./features/tasks/TaskNotifications";

function containTab(event: Pick<KeyboardEvent, "key" | "shiftKey" | "defaultPrevented" | "preventDefault">, region: HTMLElement) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const targets = [...region.querySelectorAll<HTMLElement>("button, input, textarea, select, a[href], [tabindex]")]
    .filter((item) => item.tabIndex >= 0 && !item.matches(":disabled") && !item.closest("[inert]") && item.getClientRects().length);
  if (!targets.length) { event.preventDefault(); return; }
  const target = document.activeElement;
  const inside = target instanceof HTMLElement && region.contains(target);
  if (!inside || (event.shiftKey ? target === targets[0] : target === targets.at(-1))) {
    event.preventDefault();
    (event.shiftKey ? targets.at(-1) : targets[0])?.focus();
  }
}

export default function App() {
  const workspace = useDesktopWorkspace();
  const openTaskFromNotification = useCallback((task: DesktopTask) => {
    if (task.conversationId) {
      workspace.routeActions.onSelectConversation(task.conversationId);
      workspace.onNavigate("chat");
      return;
    }
    if (task.projectId) {
      const project = workspace.routeState.projects.find((entry) => entry.id === task.projectId);
      if (project) {
        workspace.routeActions.onOpenProject(project);
        workspace.onNavigate("coding");
        return;
      }
    }
    workspace.onNavigate("usage");
  }, [workspace.onNavigate, workspace.routeActions.onOpenProject, workspace.routeActions.onSelectConversation, workspace.routeState.projects]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(() => localStorage.getItem("skai.sidebar.collapsed") !== "true");
  const trayMedia = "(max-width: 900px)";
  const [compactViewport, setCompactViewport] = useState(() => window.matchMedia(trayMedia).matches);
  const settingsOpen = workspace.route === "settings";
  const settingsCloseRef = useRef<HTMLButtonElement>(null);
  const settingsReturnFocusRef = useRef<HTMLElement | null>(null);
  const settingsWasOpen = useRef(false);
  const settingsFromMarketplace = useRef(false);
  const settingsClosing = useRef(false);
  const closeSettings = useCallback(() => {
    if (settingsClosing.current) return;
    settingsClosing.current = true;
    dismissSettings();
  }, []);
  const closeCompactTray = useCallback(() => {
    setMobileSidebarOpen(false);
    document.querySelector<HTMLButtonElement>(".toolbar-sidebar-toggle")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const media = window.matchMedia(trayMedia);
    const update = () => { setCompactViewport(media.matches); if (!media.matches) setMobileSidebarOpen(false); };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const setTrayOpen = useCallback((open: boolean) => {
    setDesktopSidebarOpen(open);
    localStorage.setItem("skai.sidebar.collapsed", String(!open));
  }, []);
  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const first = document.querySelector<HTMLButtonElement>(".tray-navigation .tray-link");
    first?.focus({ preventScroll: true });
    const onTrayKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") { event.preventDefault(); closeCompactTray(); return; }
      const tray = document.getElementById("workspace-sidebar");
      const inModeMenu = document.activeElement?.closest(".home-mode-menu");
      if (tray && !inModeMenu) containTab(event, tray);
    };
    window.addEventListener("keydown", onTrayKeyDown);
    return () => window.removeEventListener("keydown", onTrayKeyDown);
  }, [mobileSidebarOpen, closeCompactTray]);
  const shellStyle = { "--skai-sidebar-width": `${workspace.sidebarWidth}px` } as CSSProperties;
  const mainContentRoute = workspace.routeState.route;
  // Ordinary Chat uses the sidebar as its conversation switcher. Coding Agent
  // keeps its thread tabs even when it is opened through the chat route.
  const workspaceTabsVisible = mainContentRoute === "coding"
    || (mainContentRoute === "chat" && workspace.agentMode === "Coding Agent");
  const codingAgentWorkspace = mainContentRoute === "coding"
    || (mainContentRoute === "chat" && workspace.agentMode === "Coding Agent");
  const hasCodingTools = workspaceTabsVisible && mainContentRoute === "coding" && Boolean(workspace.routeState.selectedProject);
  const codingProjectTabs = mainContentRoute === "coding" && workspace.routeState.selectedProject
    ? workspace.workspaceTabs.filter((tab) => tab.projectId === workspace.routeState.selectedProject?.id)
    : [];
  const activeCodingProjectTab = codingProjectTabs.find((tab) => tab.id === workspace.activeWorkspaceTabId) ?? codingProjectTabs[0];
  const workspaceTabItems = mainContentRoute === "coding" && workspace.routeState.selectedProject
    ? [activeCodingProjectTab].filter((tab) => tab !== undefined)
    : workspace.workspaceTabs;
  const contextualTabAction = mainContentRoute === "coding" && workspace.routeState.selectedProject ? workspace.openSideChat : workspace.openNewWorkspaceTab;
  const contextualTabLabel = mainContentRoute === "coding" && workspace.routeState.selectedProject ? "New side chat" : codingAgentWorkspace ? "New coding thread" : "New tab";
  const applyLayoutPreset = useCallback((preset: WorkspaceLayoutPreset) => {
    const layouts: Record<WorkspaceLayoutPreset, { route: Parameters<typeof workspace.onNavigate>[0]; sidebarOpen: boolean; sidebarWidth: number }> = {
      chat: { route: "chat", sidebarOpen: false, sidebarWidth: 276 },
      coding: { route: "coding", sidebarOpen: true, sidebarWidth: 300 },
      review: { route: "coding", sidebarOpen: true, sidebarWidth: 276 },
      research: { route: "memory", sidebarOpen: true, sidebarWidth: 288 },
      media: { route: "images", sidebarOpen: false, sidebarWidth: 276 },
    };
    const layout = layouts[preset];
    localStorage.setItem("skai.layoutPreset", preset);
    workspace.resizeSidebar(layout.sidebarWidth);
    setTrayOpen(layout.sidebarOpen);
    setMobileSidebarOpen(false);
    workspace.onNavigate(layout.route);
  }, [workspace.onNavigate, workspace.resizeSidebar, setTrayOpen]);
  // Layout presets are explicit commands. The individual layout preferences
  // already persist; never replay navigation over a startup or deep link.
  useEffect(() => {
    const toggleWithShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || settingsOpen || !(event.ctrlKey || event.metaKey)
        || !event.shiftKey || event.key.toLowerCase() !== "s") return;
      event.preventDefault();
      if (compactViewport) setMobileSidebarOpen((open) => !open);
      else setTrayOpen(!desktopSidebarOpen);
    };
    window.addEventListener("keydown", toggleWithShortcut);
    return () => window.removeEventListener("keydown", toggleWithShortcut);
  }, [compactViewport, desktopSidebarOpen, settingsOpen, setTrayOpen]);
  useEffect(() => {
    const applyWithShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || settingsOpen || !(event.ctrlKey || event.metaKey)
        || !event.altKey || !["1", "2", "3", "4", "5"].includes(event.key)) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      applyLayoutPreset(({ "1": "chat", "2": "coding", "3": "review", "4": "research", "5": "media" } as const)[event.key as "1" | "2" | "3" | "4" | "5"]);
    };
    window.addEventListener("keydown", applyWithShortcut);
    return () => window.removeEventListener("keydown", applyWithShortcut);
  }, [applyLayoutPreset, settingsOpen]);
  useEffect(() => {
    if (!settingsOpen) {
      settingsClosing.current = false;
      if (!settingsWasOpen.current) return;
      settingsWasOpen.current = false;
      const returnRoute = workspace.route;
      const returnToReview = settingsFromMarketplace.current && returnRoute === "marketplace";
      settingsFromMarketplace.current = false;
      const preferred = settingsReturnFocusRef.current;
      const owner = document.activeElement;
      const reviewCancel = returnToReview ? document.querySelector<HTMLButtonElement>(".marketplace-model-review [data-review-return-focus]") : null;
      const review = reviewCancel?.closest(".marketplace-model-review");
      let owned = true;
      const relinquish = () => { owned = false; };
      const release = () => {
        document.removeEventListener("focusin", relinquish, true);
        document.removeEventListener("pointerdown", relinquish, true);
        document.removeEventListener("keydown", relinquish, true);
      };
      document.addEventListener("focusin", relinquish, true);
      document.addEventListener("pointerdown", relinquish, true);
      document.addEventListener("keydown", relinquish, true);
      const frame = window.requestAnimationFrame(() => {
        release();
        if (!owned || document.activeElement !== owner || routeFromLocation() !== returnRoute) return;
        if (reviewCancel) {
          if (!reviewCancel.isConnected || !review?.isConnected || !review.contains(reviewCancel)
            || reviewCancel.disabled || !reviewCancel.getClientRects().length
            || reviewCancel.closest('[inert], [hidden], [aria-hidden="true"]')
            || getComputedStyle(reviewCancel).visibility === "hidden") return;
          reviewCancel.focus({ preventScroll: true });
          return;
        }
        if (preferred?.isConnected) preferred.focus({ preventScroll: true });
        if (!preferred || document.activeElement !== preferred) {
          const fallback = window.matchMedia(trayMedia).matches ? document.querySelector<HTMLElement>(".toolbar-sidebar-toggle") : document.getElementById("main-content");
          fallback?.focus({ preventScroll: true });
        }
      });
      return () => { owned = false; release(); window.cancelAnimationFrame(frame); };
    }
    if (!settingsWasOpen.current) settingsFromMarketplace.current = workspace.settingsReturnRoute === "marketplace";
    settingsWasOpen.current = true;
    const focusFrame = window.requestAnimationFrame(() => settingsCloseRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(focusFrame);
  }, [settingsOpen, closeSettings, workspace.route, workspace.settingsReturnRoute]);
  const isSidebarOpen = compactViewport ? mobileSidebarOpen : desktopSidebarOpen;
  const companionOpen = mainContentRoute === "persona-workshop"
    && (workspace.route === "settings" ? workspace.settingsPersona : personaWorkshopLocation())?.page === "companion";
  const dismissTray = () => setMobileSidebarOpen(false);
  const navigateTray = (next: typeof workspace.route) => {
    if (next === "settings" && document.activeElement instanceof HTMLElement) settingsReturnFocusRef.current = document.activeElement;
    workspace.onNavigate(next);
    dismissTray();
  };
  const trayFooter = <div className="tray-footer" data-owner="Profiler" data-active={trayOwner[workspace.route] === "Profiler"}>
    <SkaiProfiler compact={!isSidebarOpen} onSettings={() => navigateTray("settings")}
      onVoiceSetup={() => { rememberVoiceReturn(companionOpen ? "companion" : workspace.route); navigateTray("voice-workbench"); }} />
  </div>;
  return <ErrorBoundary><div data-route={workspace.route} onFocusCapture={(event) => { if (!settingsOpen) settingsReturnFocusRef.current = event.target; }} className={`app-shell unified-shell ${workspaceTabsVisible && (workspace.workspaceTabs.length || hasCodingTools) ? "has-workspace-tabs" : ""} ${mobileSidebarOpen ? "mobile-sidebar-open" : ""} ${isSidebarOpen ? "" : "workspace-sidebar-collapsed"}`} style={shellStyle}>
    <TaskNotificationMonitor tasks={workspace.routeState.tasks} scheduledTasks={workspace.routeState.scheduledTasks} loading={workspace.routeState.tasksLoading} onOpenTask={openTaskFromNotification} />
    <a className="skip-link" href="#main-content" inert={settingsOpen || mobileSidebarOpen || undefined} onClick={(event) => { event.preventDefault(); document.getElementById("main-content")?.focus(); }}>Skip to content</a>
    <Toolbar inert={settingsOpen} route={workspace.route} companionOpen={workspace.route !== "settings" && companionOpen} connection={workspace.connection} canGoBack={workspace.canGoBack} canGoForward={workspace.canGoForward} onBack={workspace.goBack} onForward={workspace.goForward} onRetryConnection={workspace.retryConnection} onNavigate={workspace.onNavigate} onNewChat={workspace.startNewChat} onOpenCommandPalette={workspace.openCommandPalette} onApplyLayoutPreset={applyLayoutPreset} onToggleSidebar={() => { if (compactViewport) setMobileSidebarOpen((open) => !open); else setTrayOpen(!desktopSidebarOpen); }} sidebarOpen={isSidebarOpen} windowsTitleBarOverlay={window.skaiAgent?.window?.platform === "win32"} />
    {mobileSidebarOpen && <button className="mobile-sidebar-backdrop" tabIndex={-1} type="button" aria-label="Close workspace navigation" onClick={closeCompactTray} />}
    <Sidebar inert={settingsOpen} compact={!isSidebarOpen} footer={trayFooter} className={`tray-workspace ${mobileSidebarOpen ? "is-mobile-open" : ""}`} route={mainContentRoute} activeConversationId={workspace.routeState.conversationId} activeProjectId={mainContentRoute === "coding" ? workspace.routeState.selectedProject?.id ?? localStorage.getItem("skai.selectedProject") : null} activeCodingThreadTitle={mainContentRoute === "coding" && workspace.routeState.conversationTitle !== "New chat" ? workspace.routeState.conversationTitle : "New coding thread"} agentMode={mainContentRoute === "coding" ? "Coding Agent" : workspace.agentMode} onNavigate={(route) => { workspace.onNavigate(route); setMobileSidebarOpen(false); }} conversations={workspace.conversations} projects={workspace.routeState.projects} tasks={workspace.routeState.tasks} query={workspace.conversationQuery} sidebarWidth={workspace.sidebarWidth} onSidebarWidthChange={workspace.resizeSidebar} onQueryChange={workspace.setConversationQuery} onNewChat={() => { workspace.startNewChat(); setMobileSidebarOpen(false); }} onNewProjectThread={(project) => { workspace.openNewProjectThread(project); setMobileSidebarOpen(false); }} onOpenProject={(project) => { workspace.routeActions.onOpenProject(project); setMobileSidebarOpen(false); }} onSelectConversation={(id) => { workspace.selectConversation(id); setMobileSidebarOpen(false); }} onConversationMetadata={workspace.updateConversationMetadata}>
      <GlobalRail route={workspace.route} tasks={workspace.routeState.tasks} compact={!isSidebarOpen} companionOpen={companionOpen}
        onNavigate={navigateTray} onDismiss={dismissTray} onMode={(mode) => { workspace.openHomeMode(mode); dismissTray(); }}
        onHome={() => {
          if (workspace.route === "coding") workspace.openHomeMode("ChatBot");
          else if (workspace.route !== "chat") workspace.openHomeMode(workspace.agentMode);
          else if (!isSidebarOpen) {
            if (compactViewport) setMobileSidebarOpen(true);
            else setTrayOpen(true);
          }
          if (isSidebarOpen) dismissTray();
        }} />
    </Sidebar>
    {workspaceTabsVisible && <div className="workspace-tabs-hotkeys" inert={mobileSidebarOpen || workspace.route === "settings" ? true : undefined}><WorkspaceTabs tabs={workspaceTabItems} tasks={workspace.routeState.tasks} activeId={workspace.activeWorkspaceTabId} onSelect={workspace.selectWorkspaceTab} onClose={workspace.closeWorkspaceTab} onCloseMany={workspace.closeWorkspaceTabs} onReorder={workspace.reorderWorkspaceTab} onNew={contextualTabAction} newActionLabel={contextualTabLabel} showNewButton={!(mainContentRoute === "coding" && workspace.routeState.selectedProject)} canRestore={workspace.canRestoreWorkspaceTab} onRestore={workspace.restoreWorkspaceTab} />
      {hasCodingTools && <div id="coding-secondary-tab-group" className="coding-secondary-tab-group" />}
    </div>}
    <main className="app-main" inert={mobileSidebarOpen && workspace.route !== "settings" ? true : undefined}>
      <div className="backdrop-effects" aria-hidden="true" />
      <div id="main-content" tabIndex={0} aria-hidden={workspace.route === "settings" ? true : undefined} inert={workspace.route === "settings" ? true : undefined} className={`app-content ${workspace.route === "settings" ? "is-settings-underlay" : ""} ${mainContentRoute === "chat" ? "app-content-chat" : ""} ${mainContentRoute === "compare" ? "app-content-compare" : ""} ${["coding", "projects"].includes(mainContentRoute) ? "app-content-coding" : ""} ${["persona-workshop", "personas", "persona-groups"].includes(mainContentRoute) ? "app-content-persona" : ""} ${mainContentRoute === "images" ? "app-content-images" : ""} ${mainContentRoute === "marketplace" ? "app-content-marketplace" : ""} ${mainContentRoute === "plugins" ? "app-content-plugins" : ""} ${mainContentRoute === "terminal" ? "app-content-terminal" : ""} ${mainContentRoute === "scheduled" ? "app-content-scheduled" : ""}`}>
        {!isSidebarOpen && mainContentRoute === "coding" && !workspace.routeState.selectedProject && <HomeModeSwitch coding onChange={workspace.openHomeMode} />}
        <AppRouteView companionOpen={companionOpen} foreground={!settingsOpen && !mobileSidebarOpen && !workspace.commandOpen} homeModeControl={!isSidebarOpen && (mainContentRoute === "chat" || (mainContentRoute === "coding" && workspace.routeState.selectedProject)) ? <HomeModeSwitch coding={mainContentRoute === "coding"} onChange={workspace.openHomeMode} /> : undefined} state={{ ...workspace.routeState, connection: workspace.connection, health: workspace.health, route: mainContentRoute }} actions={workspace.routeActions} />{workspace.error && <div className="global-error" role="alert"><span>{workspace.error.split("\n")[0]}</span><details><summary>Technical details</summary><pre>{workspace.error}</pre></details><button type="button" onClick={workspace.dismissError} aria-label="Dismiss notification">Dismiss</button></div>}{workspace.health && <span className="sr-only">{workspace.health.service} protocol {workspace.health.protocolVersion}</span>}</div>
      {workspace.route === "settings" && <div className="settings-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeSettings(); }}><section className="settings-overlay-panel" role="dialog" aria-modal="true" aria-labelledby="settings-overlay-title" onKeyDown={(event) => {
        // Never send modal shortcuts to the still-mounted project or composer.
        event.stopPropagation();
        if (event.defaultPrevented) return;
        if (event.key === "Escape") { event.preventDefault(); closeSettings(); return; }
        containTab(event, event.currentTarget);
      }}><header className="settings-overlay-header"><div className="settings-overlay-title"><span className="settings-overlay-icon"><NavIcon name="settings" /></span><span><strong id="settings-overlay-title">Settings</strong><small>Personalize your Skai workspace</small></span></div><button ref={settingsCloseRef} type="button" aria-label="Close settings" onClick={closeSettings}><NavIcon name="close" /></button></header><AppRouteView state={{ ...workspace.routeState, connection: workspace.connection, health: workspace.health, route: "settings" }} actions={workspace.routeActions} /></section></div>}
    </main>
    <CommandPalette open={workspace.commandOpen} onClose={workspace.closeCommandPalette} onNavigate={workspace.onNavigate} route={workspace.route} projects={workspace.routeState.projects} tasks={workspace.routeState.tasks} onOpenProject={workspace.routeActions.onOpenProject} onOpenTask={openTaskFromNotification} onNewChat={workspace.startNewChat} onApplyLayoutPreset={applyLayoutPreset} />
    <CloseChoiceDialog />
    <UpdateNotice />
    <AchievementToast />
  </div></ErrorBoundary>;
}
