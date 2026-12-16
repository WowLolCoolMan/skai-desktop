import { readNavigationState, routeFromLocation } from "./navigation";
import type { Route } from "./types";

const key = "skai.voice-setup.return.v1";
type VoiceReturnRoute = "chat" | "coding" | "companion" | "marketplace";
type VoiceReturn = { route: VoiceReturnRoute; sourceIndex?: number };

export function rememberVoiceReturn(route: Route | "companion") {
  try {
    if (route === "companion") {
      const { index } = readNavigationState(routeFromLocation());
      sessionStorage.setItem(key, `companion:${index}`);
    } else if (route === "chat" || route === "coding") {
      sessionStorage.setItem(key, route);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch { /* navigation still works */ }
}

export function readVoiceReturn(): VoiceReturn {
  try {
    const value = sessionStorage.getItem(key) ?? "";
    if (value === "chat" || value === "coding") return { route: value };
    const companion = /^companion:(\d+)$/.exec(value);
    if (companion) return { route: "companion", sourceIndex: Number(companion[1]) };
  } catch { /* use normal destination */ }
  return { route: "marketplace" };
}

export function takeVoiceReturn(): VoiceReturn {
  const origin = readVoiceReturn();
  try { sessionStorage.removeItem(key); } catch { /* use observed destination */ }
  return origin;
}

export function canFollowCompanionVoiceReturn(origin: VoiceReturn) {
  const current = routeFromLocation();
  return origin.route === "companion" && origin.sourceIndex !== undefined && current === "voice-workbench"
    && readNavigationState(current).index === origin.sourceIndex + 1;
}
