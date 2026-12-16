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
    const bridge = window.skaiAgent.window;
    if (typeof bridge.setTitleBarTheme !== "function") return;
    let queued = false;
    let busy = false;
    let disposed = false;
    type Pair = { background: string; foreground: string };
    const startup = getComputedStyle(root);
    let confirmed: Pair = {
      background: startup.getPropertyValue("--skai-color-native-toolbar-bootstrap-background").trim(),
      foreground: startup.getPropertyValue("--skai-color-native-toolbar-bootstrap-foreground").trim(),
    };
    if (![confirmed.background, confirmed.foreground].every((color) => /^#[0-9a-f]{6}$/i.test(color))) return;
    root.dataset.nativeTitlebarOverlay = "true";
    let desired: Pair = confirmed;
    const same = (a: Pair, b: Pair) => a.background === b.background && a.foreground === b.foreground;
    const pin = () => {
      root.style.setProperty("--skai-native-titlebar-background", confirmed.background);
      root.style.setProperty("--skai-native-titlebar-foreground", confirmed.foreground);
      root.dataset.nativeTitlebarSyncing = "true";
    };
    const pump = async () => {
      if (busy || disposed) return;
      busy = true;
      try {
        while (!disposed && !same(desired, confirmed)) {
          const sent = desired;
          let applied = false;
          try { applied = await bridge.setTitleBarTheme(sent.background, sent.foreground); }
          catch { /* Keep the last acknowledged native palette. */ }
          if (disposed) return;
          if (applied) {
            confirmed = sent;
            pin();
          } else if (same(sent, desired)) {
            break;
          }
        }
        if (!disposed && !queued && same(desired, confirmed)) {
          delete root.dataset.nativeTitlebarSyncing;
        }
      } finally { busy = false; }
    };
    const sync = () => {
      queued = false;
      if (disposed) return;
      const style = getComputedStyle(root);
      const background = style.getPropertyValue("--skai-color-canvas").trim();
      const foreground = style.getPropertyValue("--skai-color-text").trim();
      if (!/^#[0-9a-f]{6}$/i.test(background) || !/^#[0-9a-f]{6}$/i.test(foreground)) return;
      desired = { background, foreground };
      pin();
      void pump();
    };
    const scheduleSync = () => {
      if (queued || disposed) return;
      queued = true;
      pin();
      requestAnimationFrame(sync);
    };
    const observer = new MutationObserver(scheduleSync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-scheme", "data-theme-id"] });
    sync();
    return () => { disposed = true; observer.disconnect(); delete root.dataset.nativeTitlebarSyncing; delete root.dataset.nativeTitlebarOverlay; };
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
