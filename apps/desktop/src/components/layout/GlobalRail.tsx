import { readSupportShortcut } from "../../features/personas/supportVisibility";
import { COMPANION_SEARCH_TERMS } from "../../features/companion/companionIdentity";
import { useCompanionDisplayName } from "../../features/companion/useCompanionDisplayName";
import { rememberVoiceReturn } from "../../app/voiceReturn";
import { navigatePersonaWorkshop, navigateSupportSession, supportSessionId } from "../../app/navigation";
import { createShortcut, marketplaceShortcut } from "../../app/viewShortcut";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Route } from "../../app/types";
import type { DesktopTask } from "../../../shared/contracts";
import { NavIcon, type NavIconName } from "../ui/NavIcon";
import { installedVoiceModels } from "../../services/nativeTts";

export const trayOwner = {
  chat: "Home", workbench: "Home", compare: "Home", search: "Search",
  projects: "Projects", coding: "Projects", terminal: "Projects",
  "persona-workshop": "Companion", personas: "Companion", "persona-groups": "Companion", "voice-workbench": "Companion",
  images: "Create", video: "Create", marketplace: "Marketplace", models: "Marketplace", plugins: "Marketplace",
  memory: "Profiler", settings: "Profiler", "pet-workshop": "Profiler",
  scheduled: "More", onboarding: "More", usage: "More", "skai-support": "More",
} as const satisfies Record<Route, string>;

const destinations: Array<{ route: Route; icon: NavIconName; label: string }> = [
  { route: "chat", icon: "home", label: "Home" },
  { route: "search", icon: "search", label: "Search" },
  { route: "projects", icon: "project", label: "Projects" },
  { route: "persona-workshop", icon: "headset", label: "Companion" },
  { route: "images", icon: "image", label: "Create" },
  { route: "marketplace", icon: "marketplace", label: "Marketplace" },
];

type FeatureShortcut = {
  id: string;
  route: Route;
  label: string;
  icon: NavIconName;
  area: string;
  description: string;
  keywords: string;
  activate?: () => void;
};

const featureShortcuts: FeatureShortcut[] = [
  { id: "voice-setup", route: "voice-workbench", label: "Voice Setup", icon: "audio", area: "Voice", description: "Check local speech, voice models, and microphone readiness", keywords: "stt tts text to speech whisper kokoro call companion", },
  { id: "mcp", route: "marketplace", label: "MCP servers", icon: "terminal", area: "Marketplace", description: "Browse and review local server connections", keywords: "mcp servers model context protocol tools connectors", activate: () => marketplaceShortcut.open("MCP Servers") },
  { id: "tools", route: "marketplace", label: "Tools", icon: "terminal", area: "Marketplace", description: "Browse available tool integrations", keywords: "tools plugins extensions compatible apps", activate: () => marketplaceShortcut.open("Plugins") },
  { id: "create-video", route: "images", label: "Create video", icon: "video", area: "Create", description: "Open the video workspace for local ComfyUI workflows", keywords: "movie clip animation video gen wan workflow", activate: () => createShortcut.open("video") },
  { id: "create-3d", route: "images", label: "Create 3D", icon: "model", area: "Create", description: "Open 3D generation and review its ComfyUI requirements", keywords: "mesh 3d model tridimensional trellis asset", activate: () => createShortcut.open("threeD") },
  { id: "create-music", route: "images", label: "Music (planned)", icon: "audio", area: "Create", description: "See the planned tool without starting generation", keywords: "music audio generation soundtrack", activate: () => createShortcut.open("plannedMusic") },
];

const recentExtraRoutes: Route[] = ["memory", "voice-workbench", "pet-workshop"];
const railOrderKey = "skai.global-rail.order.v1";
const pinnedRoutesKey = "skai.global-rail.pinned.v1";
const pinnableRoutes: Route[] = ["onboarding", "compare", "terminal", "memory", "voice-workbench", "pet-workshop", "scheduled", "usage", "models", "video"];

function readRailOrder(): Route[] {
  const fallback = destinations.map((item) => item.route);
  try {
    const value = JSON.parse(localStorage.getItem(railOrderKey) ?? "[]") as unknown;
    if (!Array.isArray(value)) return fallback;
    const stored = value.filter((item, index): item is Route => [...fallback, ...pinnableRoutes].includes(item as Route) && value.indexOf(item) === index);
    // v1 always persisted the default icon rail on mount. Do not inherit that
    // incidental ordering or rewrite the old key when rendering the new Tray.
    if (stored.join() === "chat,projects,scheduled,marketplace,images,usage") return fallback;
    return [...stored, ...fallback.filter((route) => !stored.includes(route))];
  } catch { return fallback; }
}

function readPinnedRoutes(): Route[] {
  try {
    const value = JSON.parse(localStorage.getItem(pinnedRoutesKey) ?? "[]") as unknown;
    return Array.isArray(value) ? value.filter((item): item is Route => pinnableRoutes.includes(item as Route)).filter((route, index, items) => items.indexOf(route) === index) : [];
  } catch { return []; }
}

export function GlobalRail({ route, tasks, onNavigate, onHome, onMode, onDismiss, compact, companionOpen }: {
  route: Route; tasks: DesktopTask[]; onNavigate: (route: Route) => void; onHome: () => void;
  onMode: (mode: "ChatBot" | "Coding Agent") => void; onDismiss: () => void; compact: boolean; companionOpen: boolean;
}) {
  const companionName = useCompanionDisplayName();
  const trigger = useRef<HTMLButtonElement>(null);
  const dismissMenu = () => {
    setMenuOpen(false);
    setQuery("");
  };
  const closeMenu = () => {
    dismissMenu();
    trigger.current?.focus({ preventScroll: true });
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [customizeRail, setCustomizeRail] = useState(false);
  const [railOrder, setRailOrder] = useState<Route[]>(readRailOrder);
  const [pinnedRoutes, setPinnedRoutes] = useState<Route[]>(readPinnedRoutes);
  const [showSupportShortcut, setShowSupportShortcut] = useState(readSupportShortcut);
  const supportOpen = route === "skai-support";
  const owner = supportOpen ? (showSupportShortcut ? "Support" : "More") : trayOwner[route];
  useEffect(() => {
    const refresh = () => setShowSupportShortcut(readSupportShortcut());
    window.addEventListener("skai:support-visibility", refresh);
    window.addEventListener("storage", refresh);
    return () => { window.removeEventListener("skai:support-visibility", refresh); window.removeEventListener("storage", refresh); };
  }, []);
  const [showPetWorkshop, setShowPetWorkshop] = useState(() => localStorage.getItem("skai.pet.workshop.enabled") === "true");
  const [hasInstalledVoiceModels, setHasInstalledVoiceModels] = useState(() => installedVoiceModels.length > 0);
  const [query, setQuery] = useState("");
  const [lastActivityVisit, setLastActivityVisit] = useState(() => Number(localStorage.getItem("skai.workspace-activity.last-visit.v1") ?? 0));
  const [recentRoutes, setRecentRoutes] = useState<Route[]>(() => {
    try { const value = JSON.parse(localStorage.getItem("skai.extras.recent") ?? "[]"); return Array.isArray(value) ? value.filter((route): route is Route => recentExtraRoutes.includes(route)).filter((route, index, items) => items.indexOf(route) === index).slice(0, 3) : []; }
    catch { return []; }
  });
  const menuRef = useRef<HTMLDivElement>(null);
  const draggedRailRouteRef = useRef<Route | null>(null);
  useEffect(() => {
    const refresh = () => setShowPetWorkshop(localStorage.getItem("skai.pet.workshop.enabled") === "true");
    window.addEventListener("storage", refresh);
    window.addEventListener("skai:pet-workshop-setting", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("skai:pet-workshop-setting", refresh); };
  }, []);
  useEffect(() => {
    const refresh = () => setHasInstalledVoiceModels(installedVoiceModels.length > 0);
    refresh();
    window.addEventListener("skai:voice-models-updated", refresh);
    return () => window.removeEventListener("skai:voice-models-updated", refresh);
  }, []);
  useEffect(() => {
    const refresh = () => setLastActivityVisit(Number(localStorage.getItem("skai.workspace-activity.last-visit.v1") ?? 0));
    window.addEventListener("storage", refresh);
    window.addEventListener("skai:workspace-activity-read", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("skai:workspace-activity-read", refresh); };
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) dismissMenu(); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); closeMenu(); } };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, [menuOpen]);
  const menuItems = useMemo<Array<{ route: Route; label: string; icon: NavIconName; description: string; unavailable: boolean; attention?: number }>>(() => [
    { route: "search" as Route, label: "Search & Activity", icon: "search" as NavIconName, description: "Find work or review live task progress", unavailable: false, attention: tasks.filter((task) => ["awaiting_approval", "blocked", "paused", "proposed", "failed"].includes(task.status) || (task.status === "completed" && Date.parse(task.updatedAt) > lastActivityVisit)).length },
    { route: "scheduled", label: "Scheduled tasks", icon: "clock", description: "View scheduled work", unavailable: false },
    { route: "models", label: "My models", icon: "model", description: "Installed models and benchmarks", unavailable: false },
    { route: "video", label: "Video timeline preview", icon: "video", description: "See the planned timeline editor, not video generation", unavailable: false },
    { route: "onboarding" as Route, label: "Getting started", icon: "sparkle" as NavIconName, description: "Setup checklist, privacy, and local readiness", unavailable: false },
    { route: "compare" as Route, label: "Compare", icon: "compare" as NavIconName, description: "Compare model responses", unavailable: false },
    { route: "marketplace" as Route, label: "Marketplace", icon: "marketplace" as NavIconName, description: "Browse models, media, skills, tools, and MCP servers", unavailable: false },
    { route: "images" as Route, label: "Visuals Workshop", icon: "image" as NavIconName, description: "Create and organize image, video, 3D, and texture work", unavailable: false },
    { route: "usage" as Route, label: "Usage", icon: "activity" as NavIconName, description: "Review local model usage", unavailable: false },
    { route: "terminal" as Route, label: "Terminal", icon: "terminal" as NavIconName, description: "Run a project command", unavailable: false },
    { route: "persona-workshop" as Route, label: "Personas", icon: "sparkle" as NavIconName, description: "Create and manage personas", unavailable: false },
    { route: "skai-support", label: "Skai Support", icon: "chat", description: "Optional private reflection with a local AI", unavailable: false },
    { route: "memory" as Route, label: "Memory", icon: "memory" as NavIconName, description: "Review saved notes and documents", unavailable: false },
    { route: "voice-workbench" as Route, label: "Voice Workbench", icon: "audio" as NavIconName, description: "Choose and preview local voices", unavailable: !hasInstalledVoiceModels },
    ...(showPetWorkshop ? [{ route: "pet-workshop" as Route, label: "Pets", icon: "sparkle" as NavIconName, description: "Customize your desktop companion", unavailable: false }] : []),
  ], [hasInstalledVoiceModels, lastActivityVisit, showPetWorkshop, tasks]);
  const companionShortcut: FeatureShortcut = {
    id: "companion-home", route: "persona-workshop", label: companionName, icon: "headset", area: "Personal",
    description: "Open your Companion workspace", keywords: COMPANION_SEARCH_TERMS,
  };
  const searchQuery = query.normalize("NFC").trim().toLowerCase();
  const words = searchQuery.split(/\s+/);
  const matchingShortcuts = searchQuery ? [
    companionShortcut,
    ...featureShortcuts,
    ...menuItems.filter((item) => item.route !== "voice-workbench").map((item): FeatureShortcut => ({
      ...item,
      id: item.route,
      area: item.route === "video" ? "Planned" : item.route === "skai-support" ? "Wellbeing" : trayOwner[item.route],
      keywords: item.route === "images" ? "create image generate generation" : item.route === "skai-support" ? "therapist counseling journal reflection" : "",
    })),
  ].filter((item) => {
    const searchable = [item.label, item.area, item.description, item.keywords].join(" ").normalize("NFC").toLowerCase();
    return words.every((word) => searchable.includes(word));
  }).sort((a, b) => Number(b.label.toLowerCase() === searchQuery) - Number(a.label.toLowerCase() === searchQuery)) : [];

  const pinnedDestinations = pinnedRoutes.map((itemRoute) => menuItems.find((item) => item.route === itemRoute)).filter((item): item is (typeof menuItems)[number] => Boolean(item));
  const railDestinations = [...destinations, ...pinnedDestinations];
  const railRoutes = railDestinations.map((item) => item.route);
  const orderedDestinations = [...railOrder.filter((itemRoute) => railRoutes.includes(itemRoute)), ...railRoutes.filter((itemRoute) => !railOrder.includes(itemRoute))].map((itemRoute) => railDestinations.find((item) => item.route === itemRoute)).filter((item): item is (typeof railDestinations)[number] => Boolean(item));
  const moveRailRoute = (targetRoute: Route) => {
    const sourceRoute = draggedRailRouteRef.current;
    draggedRailRouteRef.current = null;
    if (!sourceRoute || sourceRoute === targetRoute) return;
    const next = railOrder.filter((item) => item !== sourceRoute);
    next.splice(Math.max(0, next.indexOf(targetRoute)), 0, sourceRoute);
    setRailOrder(next);
    localStorage.setItem(railOrderKey, JSON.stringify(next));
  };
  const togglePinned = (itemRoute: Route) => {
    const pinned = pinnedRoutes.includes(itemRoute);
    const pins = pinned ? pinnedRoutes.filter((id) => id !== itemRoute) : [...pinnedRoutes, itemRoute];
    const order = railOrder.filter((id) => id !== itemRoute);
    if (!pinned) order.push(itemRoute);
    setPinnedRoutes(pins);
    setRailOrder(order);
    localStorage.setItem(pinnedRoutesKey, JSON.stringify(pins));
    localStorage.setItem(railOrderKey, JSON.stringify(order));
  };
  const openExtra = (itemRoute: Route) => {
    if (recentExtraRoutes.includes(itemRoute)) {
      const next = [itemRoute, ...recentRoutes.filter((route) => route !== itemRoute)].slice(0, 3);
      setRecentRoutes(next);
      localStorage.setItem("skai.extras.recent", JSON.stringify(next));
    }
    setMenuOpen(false);
    setQuery("");
    if (itemRoute === "persona-workshop") { navigatePersonaWorkshop("library"); onDismiss(); }
    else if (itemRoute === "skai-support" && supportOpen && supportSessionId()) { navigateSupportSession(null); onDismiss(); }
    else {
      if (itemRoute === "voice-workbench" && companionOpen) rememberVoiceReturn("companion");
      onNavigate(itemRoute);
    }
  };
  const groups: Array<[string, Route[]]> = [
    ["Workspace", ["scheduled", "terminal", "usage"]],
    ["Models & media", ["models", "compare", "video"]],
    ["Wellbeing", ["skai-support"]],
    ["Personal", ["persona-workshop", "voice-workbench", "memory", "pet-workshop"]],
    ["Help", ["onboarding"]],
  ];
  const attention = menuItems.find((item) => item.route === "search")?.attention;
  const openCompanion = () => {
    if (companionOpen && menuOpen) closeMenu();
    else dismissMenu();
    if (!companionOpen) navigatePersonaWorkshop("companion");
    onDismiss();
  };
  const activate = (target: Route) => {
    if (target === "chat") onHome();
    else if (target === "persona-workshop") openCompanion();
    else openExtra(target);
  };
  const shortcut = (item: (typeof menuItems)[number]) => {
    const pinned = pinnedRoutes.includes(item.route);
    return <div className="tray-extra-row" key={item.route}>
      <button type="button" className="tray-link" onClick={() => openExtra(item.route)} title={item.description} data-feature={item.route}>
        <NavIcon name={item.icon} /><span>{item.label}</span>{item.unavailable ? <small>Set up</small> : recentRoutes.includes(item.route) && <small>Recent</small>}
      </button>
      {pinnableRoutes.includes(item.route) && <button type="button" aria-pressed={pinned}
        aria-label={(pinned ? "Unpin " : "Pin ") + item.label} onClick={() => togglePinned(item.route)}>{pinned ? "Unpin" : "Pin"}</button>}
    </div>;
  };
  return <nav className="tray-navigation" aria-label="Primary navigation">
    {orderedDestinations.map((item) => {
      const active = owner === item.label && !(route === "coding" && item.route === "projects");
      const home = item.route === "chat";
      const label = item.label === "Companion" ? companionName : item.label;
      return <div key={item.route} className="tray-row" data-active={!home && active}
        draggable={customizeRail} onDragStart={() => { draggedRailRouteRef.current = item.route; }}
        onDragOver={(event) => { if (customizeRail) event.preventDefault(); }}
        onDrop={() => { if (customizeRail) moveRailRoute(item.route); }}>
        {home ? <div className="tray-workspace-switch" data-compact={compact} role="group" aria-label="Workspaces">
          <button className="tray-workspace-choice" type="button" aria-label="Chat workspace" aria-current={route === "chat" ? "page" : undefined} title="Chat" onClick={() => onMode("ChatBot")}><NavIcon name="chat" /><span>Chat</span></button>
          <button className="tray-workspace-choice" type="button" aria-label="Coding workspace" aria-current={route === "coding" ? "page" : undefined} title="Coding" onClick={() => onMode("Coding Agent")}><NavIcon name="code" /><span>Coding</span></button>
        </div> : <button type="button" className="tray-link" data-owner={item.label} aria-current={active ? "page" : undefined}
          title={customizeRail ? "Drag to reorder " + label : label}
          aria-label={label} onClick={() => activate(item.route)}>
          <NavIcon name={item.icon} /><span><bdi>{label}</bdi></span>
          {item.route === "search" && !!attention && <small aria-label={attention + " updates"}>{attention}</small>}
          {customizeRail && <NavIcon name="more" />}
        </button>}
      </div>;
    })}
    <div className="tray-menu" ref={menuRef} onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) dismissMenu();
    }}>
      <button className="tray-link" type="button" title="More" ref={trigger} data-owner="More" aria-label="More"
        aria-current={owner === "More" ? "page" : undefined} aria-haspopup="dialog" aria-expanded={menuOpen}
        onClick={() => menuOpen ? closeMenu() : setMenuOpen(true)}>
        <NavIcon name="more" /><span>More</span><NavIcon name="chevron-right" />
      </button>
      {menuOpen && <section className="tray-catalog" role="dialog" aria-label="More features">
        <header><strong>More</strong><button type="button" aria-pressed={customizeRail} onClick={() => {
          setCustomizeRail(!customizeRail); closeMenu();
        }}>{customizeRail ? "Done arranging" : "Arrange"}</button>
        <button type="button" aria-label="Close More" onClick={closeMenu}><NavIcon name="close" /></button></header>
        <input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" || !matchingShortcuts.length) return;
            event.preventDefault();
            menuRef.current?.querySelector<HTMLButtonElement>(".tray-feature-result")?.focus();
          }} placeholder="Find a feature" aria-label="Search features" />
        {searchQuery ? <>
          <p className="tray-search-status" role="status">{matchingShortcuts.length ? `${matchingShortcuts.length} matching feature${matchingShortcuts.length === 1 ? "" : "s"}` : "No matching features. Try a feature name, such as Voice Setup or Video."}</p>
          <ul className="tray-search-results" aria-label="Feature results">{matchingShortcuts.map((item) => <li key={item.id}>
            <button type="button" className="tray-link tray-feature-result" aria-label={item.label} data-feature={item.id} onClick={() => {
              if (item.id === companionShortcut.id) { openCompanion(); return; }
              item.activate?.();
              openExtra(item.route);
            }}>
              <NavIcon name={item.icon} />
              <span className="tray-feature-copy">
                <span className="tray-feature-title"><strong><bdi>{item.label}</bdi></strong>{item.area !== item.label && <small className="tray-feature-area">{item.area}</small>}</span>
                <small className="tray-feature-description">{item.description}</small>
              </span>
              <NavIcon name="chevron-right" />
            </button>
          </li>)}</ul>
        </> : groups.map(([label, routes]) => {
          const items = menuItems.filter((item) => routes.includes(item.route));
          return items.length ? <section key={label} aria-label={label}><h3>{label}</h3>
            {label === "Personal" && <div className="tray-extra-row"><button type="button" className="tray-link" data-feature={companionShortcut.id}
              title={companionName} onClick={openCompanion}><NavIcon name="headset" /><span><bdi>{companionName}</bdi></span></button></div>}
            {items.map(shortcut)}</section> : null;
        })}
      </section>}
    </div>
    {showSupportShortcut && <div className="tray-row tray-support-shortcut" data-active={supportOpen}><button className="tray-link" type="button" title="Skai Support" aria-label="Skai Support" aria-current={supportOpen ? "page" : undefined} onClick={() => openExtra("skai-support")}><NavIcon name="chat" /><span>Skai Support</span></button></div>}
    {customizeRail && !compact && <button type="button" className="tray-done" onClick={() => setCustomizeRail(false)}>Drag to reorder · Done</button>}
    {!compact && owner === "Companion" && <div className="tray-context" aria-label="Companion tools">
      <button type="button" className="tray-link" onClick={() => openExtra("persona-workshop")}
        aria-pressed={route === "persona-workshop" && !companionOpen}><NavIcon name="sparkle" /><span>Personas</span></button>
      {!pinnedRoutes.includes("voice-workbench") && <button type="button" className="tray-link" onClick={() => openExtra("voice-workbench")}
        aria-pressed={route === "voice-workbench"}><NavIcon name="audio" /><span>Voice Workbench</span></button>}
    </div>}
  </nav>;
}
