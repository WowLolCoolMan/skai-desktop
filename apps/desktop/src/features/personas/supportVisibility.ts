export const SUPPORT_ENABLED_KEY = "skai.support.enabled.v1";
export const SUPPORT_SHORTCUT_KEY = "skai.support.tray.v1";

export function readSupportShortcut() {
  try {
    return localStorage.getItem(SUPPORT_ENABLED_KEY) === "1" && localStorage.getItem(SUPPORT_SHORTCUT_KEY) === "1";
  } catch { return false; }
}
