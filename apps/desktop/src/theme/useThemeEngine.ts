import { useEffect } from "react";
import type { AgentResponse } from "../../shared/contracts";
import type { ThemeMode } from "../app/types";
import { themeEngine } from "./themeEngine";
import "./surfaces.css";
import "./appearance.css";

type Request = (method: string, params?: Record<string, unknown>) => Promise<AgentResponse>;

export function resolveScheme(themeMode: ThemeMode, prefersDark: boolean): "light" | "dark" {
  return themeMode === "system" ? (prefersDark ? "dark" : "light") : themeMode;
}

export function useThemeEngine(request: Request, themeMode: ThemeMode) {
  // Theme: load built-in and user themes and keep them live-reloading.
  useEffect(() => { themeEngine.start(request); }, [request]);

  // Windows owns the title-bar controls when titleBarOverlay is enabled. Keep
  // their native hit targets and window actions, while syncing the button area
  // and glyph color to the currently applied Skai palette.
  useEffect(() => {
    if (!window.skaiAgent?.window || window.skaiAgent.window.platform !== "win32") return;
    const root = document.documentElement;
    let queued = false;
    let generation = 0;
    let confirmed = { background: "", foreground: "" };
    const sync = () => {
      queued = false;
      const style = getComputedStyle(root);
      const background = style.getPropertyValue("--skai-color-canvas").trim();
      const foreground = style.getPropertyValue("--skai-color-text").trim();
      if (!/^#[0-9a-f]{6}$/i.test(background) || !/^#[0-9a-f]{6}$/i.test(foreground)) return;
      const requestGeneration = generation;
      void window.skaiAgent?.window?.setTitleBarTheme(background, foreground).then((applied) => {
        if (requestGeneration !== generation) return;
        if (applied) {
          // The native title-bar surface has changed. Switch the HTML toolbar's
          // foreground and surface as one style update so the first painted frame
          // cannot combine text from one palette with the previous native surface.
          root.style.setProperty("--skai-native-titlebar-background", background);
          root.style.setProperty("--skai-native-titlebar-foreground", foreground);
          confirmed = { background, foreground };
        }
        delete root.dataset.nativeTitlebarSyncing;
      }).catch(() => {
        if (requestGeneration === generation) delete root.dataset.nativeTitlebarSyncing;
      });
    };
    const scheduleSync = () => {
      if (queued) return;
      queued = true;
      generation += 1;
      if (confirmed.background && confirmed.foreground) {
        root.style.setProperty("--skai-native-titlebar-background", confirmed.background);
        root.style.setProperty("--skai-native-titlebar-foreground", confirmed.foreground);
        root.dataset.nativeTitlebarSyncing = "true";
      }
      requestAnimationFrame(sync);
    };
    const observer = new MutationObserver(scheduleSync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-scheme", "data-theme-id"] });
    const initialStyle = getComputedStyle(root);
    confirmed = {
      background: initialStyle.getPropertyValue("--skai-color-canvas").trim(),
      foreground: initialStyle.getPropertyValue("--skai-color-text").trim(),
    };
    generation += 1;
    sync();
    return () => observer.disconnect();
  }, []);

  // Theme: keep Electron's nativeTheme in step with the app's Light/Dark/System pick
  // (otherwise select popups, scrollbars, dialogs and the window frame follow the OS),
  // and publish the resolved scheme as <html data-scheme="light|dark"> so tokens.css
  // writes each palette once. System follows OS changes live. Switching from an
  // explicit mode to System, Chromium's prefers-color-scheme updates a moment after
  // nativeTheme does, so the bridge's answer (dark or not) is applied straight away.
  useEffect(() => {
    let current = true;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = (prefersDark: boolean) => {
      if (!current) return;
      const scheme = resolveScheme(themeMode, prefersDark);
      document.documentElement.dataset.scheme = scheme;
      themeEngine.setScheme(scheme);
    };
    const onChange = () => apply(media.matches);
    apply(media.matches);
    media.addEventListener("change", onChange);
    if (window.skaiAgent) {
      void request("appearance.setNativeTheme", { mode: themeMode })
        .then((response) => { const result = response.result as { dark?: unknown } | undefined; if (response.ok && typeof result?.dark === "boolean") apply(result.dark); })
        .catch(() => undefined);
    }
    return () => { current = false; media.removeEventListener("change", onChange); };
  }, [request, themeMode]);
}
