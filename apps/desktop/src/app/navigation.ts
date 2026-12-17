import type { Route } from "./types";

const STORAGE_KEY = "skai.navigation.route";
const HISTORY_KEY = "skaiNavigation";
const SETTINGS_ORIGIN_KEY = "skaiSettingsOrigin";
const PERSONA_PAGES = ["companion", "library", "threads", "groups", "create", "settings", "memories", "knowledge", "chat"] as const;
const PERSONA_WORKSHOP_PATH = "persona-workshop";
const SUPPORT_PATH = "skai-support";
// Reserved Host profile identity; this is not a user-editable persona.
export const SKAI_SUPPORT_ID = "skai-local-support";
export function isSupportSessionId(id: string) {
  return /^support-thread-[a-z0-9-]{1,100}$/i.test(id);
}

export type PersonaWorkshopPage = typeof PERSONA_PAGES[number];
export type PersonaWorkshopLocation = { page: PersonaWorkshopPage; personaId: string | null; conversationId: string | null };

export type NavigationState = {
  route: Route;
  index: number;
  length: number;
};

function decodeNavigationSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
    return null;
  }
}

function navigationParts() {
  return (window.location.protocol === "file:" ? window.location.hash.replace(/^#/, "") : window.location.pathname).split("/").filter(Boolean);
}

function legacySupportSegments(parts: string[]) {
  const index = parts.indexOf(PERSONA_WORKSHOP_PATH);
  if (index < 0) return null;
  const [, page, persona, session] = parts.slice(index);
  return page === "support" || decodeNavigationSegment(persona ?? "") === SKAI_SUPPORT_ID
    ? [page, session]
    : null;
}

export function supportSessionId(): string | null {
  const parts = navigationParts();
  const legacy = legacySupportSegments(parts);
  const segment = legacy && (legacy[0] === "chat" || legacy[0] === "support")
    ? legacy[1]
    : parts[0] === SUPPORT_PATH ? parts[1] : undefined;
  const id = segment ? decodeNavigationSegment(segment) : null;
  return id && isSupportSessionId(id) ? id : null;
}

export function routeFromLocation(): Route {
  const parts = navigationParts();
  if (legacySupportSegments(parts)) return SUPPORT_PATH;
  const hashRoute = parts[0] ?? "";
  if (hashRoute === "workbench") return "chat";
  if (hashRoute === "plugins") return "marketplace";
  if (hashRoute === "personas" || hashRoute === "persona-groups") return "persona-workshop";
  if (hashRoute === "persona-workshop") return "persona-workshop";
  if (isRoute(hashRoute)) return hashRoute;
  const pathSegments = window.location.pathname.split("/").filter(Boolean);
  const route = decodeNavigationSegment(pathSegments.find((segment) => isRoute(segment)) ?? pathSegments[pathSegments.length - 1] ?? "") ?? "";
  if (route === "workbench") return "chat";
  if (route === "plugins") return "marketplace";
  if (route === "personas" || route === "persona-groups") return "persona-workshop";
  if (isRoute(route)) return route;
  const storedRoute = localStorage.getItem(STORAGE_KEY) ?? "";
  if (storedRoute === "personas" || storedRoute === "persona-groups") return "persona-workshop";
  return storedRoute === "plugins" || storedRoute === "workbench" ? "chat" : (isRoute(storedRoute) ? storedRoute : "chat");
}

export function personaWorkshopLocation(): PersonaWorkshopLocation {
  const parts = navigationParts();
  const baseIndex = parts.indexOf(PERSONA_WORKSHOP_PATH);
  const scopedParts = baseIndex >= 0 ? parts.slice(baseIndex) : [PERSONA_WORKSHOP_PATH];
  const page = scopedParts[1] as PersonaWorkshopPage;
  let personaPart = scopedParts[2] ?? "";
  let conversationPart = scopedParts[3] ?? "";
  // Older group-thread URLs dropped the empty persona slot, so their
  // conversation ID landed in personaId. Recover that unambiguous /chat/:id
  // shape while new URLs use an explicit placeholder for stable positions.
  if (page === "chat" && personaPart && !conversationPart) {
    conversationPart = personaPart;
    personaPart = "";
  }
  return {
    page: PERSONA_PAGES.includes(page) ? page : parts[0] === "persona-groups" ? "groups" : "library",
    personaId: personaPart && personaPart !== "-" ? decodeNavigationSegment(personaPart) : null,
    conversationId: conversationPart && conversationPart !== "-" ? decodeNavigationSegment(conversationPart) : null,
  };
}

export function navigatePersonaWorkshop(page: PersonaWorkshopPage, personaId?: string | null, conversationId?: string | null, replace = false) {
  const segments = [PERSONA_WORKSHOP_PATH, page, personaId ? encodeURIComponent(personaId) : "-", conversationId ? encodeURIComponent(conversationId) : "-"];
  return navigateToPath("persona-workshop", `/${segments.join("/")}`, replace);
}

export function navigateSupportSession(id: string | null, replace = false) {
  const session = id && isSupportSessionId(id) ? id : null;
  return navigateToPath(SUPPORT_PATH, `/${SUPPORT_PATH}${session ? "/" + session : ""}`, replace);
}

export function isRoute(value: string): value is Route {
  return ["chat", "projects", "coding", "settings", "models", "compare", "images", "video", "marketplace", "terminal", "memory", "usage", "scheduled", "onboarding", "search", "pet-workshop", "voice-workbench", "persona-workshop", "personas", "persona-groups", SUPPORT_PATH].includes(value);
}

function readHistoryState(): NavigationState | null {
  const state = window.history.state?.[HISTORY_KEY];
  if (!state || typeof state !== "object" || !isRoute(String(state.route))) return null;
  const index = Number(state.index);
  const length = Number(state.length);
  if (!Number.isInteger(index) || !Number.isInteger(length) || index < 0 || length < 1 || index >= length) return null;
  return { route: state.route, index, length };
}

export function readNavigationState(fallbackRoute: Route): NavigationState {
  return readHistoryState() ?? { route: fallbackRoute, index: 0, length: 1 };
}

export function rememberWorkspaceRoute(route: Route) {
  // Settings is an overlay, not the next startup workspace.
  if (route !== "settings") localStorage.setItem(STORAGE_KEY, route);
}

export function initializeNavigation(route: Route): NavigationState {
  const current = readHistoryState();
  const state = current?.route === route ? current : { route, index: current?.index ?? 0, length: Math.max(current?.length ?? 1, (current?.index ?? 0) + 1) };
  const fileUrl = window.location.protocol === "file:";
  const currentPath = fileUrl ? window.location.hash.replace(/^#/, "") : window.location.pathname;
  const supportSession = route === SUPPORT_PATH ? supportSessionId() : null;
  const path = route === SUPPORT_PATH
    ? `/${SUPPORT_PATH}${supportSession ? "/" + supportSession : ""}`
    : route === "persona-workshop" && currentPath.includes("/persona-workshop/")
    ? currentPath
    : route === "persona-workshop" && currentPath.replace(/^\//, "").split("/")[0] === "persona-groups"
      ? "/persona-workshop/groups/-/-"
      : `/${route}`;
  const url = fileUrl ? `#${path}` : `${path}${window.location.search}${window.location.hash}`;
  window.history.replaceState({ ...(window.history.state ?? {}), [HISTORY_KEY]: state }, "", url);
  rememberWorkspaceRoute(route);
  return state;
}

type SettingsOrigin = { route: Route; index: number; persona: PersonaWorkshopLocation | null };

export function settingsOrigin(): SettingsOrigin | null {
  const navigation = readHistoryState();
  const origin = window.history.state?.[SETTINGS_ORIGIN_KEY] as SettingsOrigin | undefined;
  if (navigation?.route !== "settings" || !origin || !isRoute(origin.route)
    || origin.route === "settings" || origin.index < 0 || origin.index !== navigation.index - 1) return null;
  const persona = origin.persona;
  return {
    route: origin.route,
    index: origin.index,
    persona: origin.route === "persona-workshop" && persona && PERSONA_PAGES.includes(persona.page)
      ? { page: persona.page, personaId: typeof persona.personaId === "string" ? persona.personaId : null, conversationId: typeof persona.conversationId === "string" ? persona.conversationId : null }
      : null,
  };
}

export function dismissSettings() {
  if (routeFromLocation() !== "settings") return;
  // Follow the actual previous history entry, including its complete URL.
  // Direct Settings links never leave the app or create a history loop.
  if (settingsOrigin()) window.history.back();
  else navigate("chat", true);
}

export function navigate(route: Route, replace = false) {
  if (route === "plugins") route = "marketplace";
  const currentRoute = routeFromLocation();
  const current = readNavigationState(currentRoute);
  if (!replace && current.route === route) return current;
  return navigateToPath(route, `/${route}`, replace, current);
}

function navigateToPath(route: Route, path: string, replace: boolean, current = readNavigationState(routeFromLocation())) {
  const nextLength = Math.max(current.length, current.index + 2);
  const state = replace
    ? { route, index: current.index, length: current.length }
    : { route, index: current.index + 1, length: nextLength };
  rememberWorkspaceRoute(route);
  if (!replace) {
    window.history.replaceState({ ...(window.history.state ?? {}), [HISTORY_KEY]: { ...current, length: nextLength } }, "", window.location.href);
  }
  const settingsReturn: SettingsOrigin | null = !replace && route === "settings" && current.route !== "settings"
    ? { route: current.route, index: current.index, persona: current.route === "persona-workshop" ? personaWorkshopLocation() : null }
    : null;
  window.history[replace ? "replaceState" : "pushState"]({ ...(window.history.state ?? {}), [HISTORY_KEY]: state, [SETTINGS_ORIGIN_KEY]: settingsReturn }, "", window.location.protocol === "file:" ? `#${path}` : path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  return state;
}
