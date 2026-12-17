import { isRetiredLocalSelection, localEndpointOrFallback, localProviderOrFallback, readPreferredLocalModel } from "../services/localOnly";
import type { ThemeMode } from "./types";

export function readPetInteractionDemoPreference(): boolean {
  const preferenceKey = "skai.pet.interactionDemo";
  const defaultOffMigrationKey = "skai.pet.interactionDemoDefaultOff.v1";
  if (localStorage.getItem(defaultOffMigrationKey) !== "true") {
    localStorage.setItem(preferenceKey, "false");
    localStorage.setItem(defaultOffMigrationKey, "true");
    return false;
  }
  return localStorage.getItem(preferenceKey) === "true";
}

const preferredChatModel = readPreferredLocalModel("chat");
const persistedProvider = preferredChatModel ? preferredChatModel.provider : localStorage.getItem("skai.provider");
const persistedModel = preferredChatModel?.model ?? localStorage.getItem("skai.model") ?? "llama3.2";
export const defaultSelectionRetired = isRetiredLocalSelection(persistedProvider, persistedModel);
const localEndpoint = localStorage.getItem("skai.endpoint");
export const defaultEndpoint = localEndpointOrFallback(defaultSelectionRetired ? localEndpoint : preferredChatModel?.endpoint ?? localEndpoint, "http://localhost:11434/v1");
export const defaultModel = defaultSelectionRetired ? "" : persistedModel;
export const defaultProvider = localProviderOrFallback(persistedProvider);
export const SIDEBAR_WIDTH_KEY = "skai.sidebar.width";
const DEFAULT_SIDEBAR_WIDTH = 276;
export const MIN_SIDEBAR_WIDTH = 248;
export const MAX_SIDEBAR_WIDTH = 360;
export function readAgentMode(): "ChatBot" | "Coding Agent" {
  return localStorage.getItem("skai.agentMode") === "Coding Agent" ? "Coding Agent" : "ChatBot";
}

export function readSidebarWidth() {
  const storedValue = localStorage.getItem(SIDEBAR_WIDTH_KEY);
  if (!storedValue) return DEFAULT_SIDEBAR_WIDTH;
  const stored = Number(storedValue);
  return Number.isFinite(stored) ? Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, stored)) : DEFAULT_SIDEBAR_WIDTH;
}

export function readThemeMode(): ThemeMode {
  const stored = localStorage.getItem("skai.themeMode");
  // Match AppSettings.ThemeMode so a fresh workspace does not paint dark first
  // and then flash to the persisted light default after the agent connects.
  return stored === "light" || stored === "dark" || stored === "system" ? stored : "light";
}

export function readStoredBoolean(key: string, fallback: boolean) {
  const stored = localStorage.getItem(key);
  return stored === null ? fallback : stored === "true";
}
