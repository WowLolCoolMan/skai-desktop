export const COMPANION_PREFERENCES_KEY = "skai.companion.preferences.v1";
export const companionIdentityEvent = "skai-companion-preferences-changed";
export const DEFAULT_COMPANION_NAME = "Skai Companion";
export const COMPANION_NAME_LIMIT = 32;

// Keep established discovery terms even when the local display name changes.
export const COMPANION_SEARCH_TERMS = "companion skai companion sky companion sky skai voice";
const invalidFormatting = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}<>]/u;
// Preserve meaningful internal joiners and braille spaces, but require something visible.
const visibleCharacter = /[^\p{White_Space}\p{M}\p{Default_Ignorable_Code_Point}\u2800]/u;

type NameResult = { ok: true; name: string } | { ok: false; error: string };

export function validateCompanionDisplayName(value: unknown): NameResult {
  if (typeof value !== "string" || value.length > 128 || invalidFormatting.test(value.replace(/[\u200C\u200D]/gu, "")))
    return { ok: false, error: "Use plain text without angle brackets, line breaks, or hidden formatting." };
  const name = value.normalize("NFC").trim().replace(/\p{Zs}+/gu, " ");
  if (!visibleCharacter.test(name) || Array.from(name).length > COMPANION_NAME_LIMIT)
    return { ok: false, error: "Enter a name of 1 to 32 characters." };
  return { ok: true, name };
}

export function resolveCompanionDisplayName(value: unknown): string {
  const result = validateCompanionDisplayName(value);
  return result.ok ? result.name : DEFAULT_COMPANION_NAME;
}

// React text renders the name without markup. Use this for plain-text sentences
// and native accessible labels, so an RTL name cannot reorder surrounding text.
export function isolateCompanionDisplayName(value: unknown) {
  return "\u2068" + resolveCompanionDisplayName(value) + "\u2069";
}

// Separate the exact displayed command from its plain, searchable equivalent.
export function companionQuickActionLabels(name: unknown) {
  return { label: "Open " + isolateCompanionDisplayName(name), searchLabel: "Open " + resolveCompanionDisplayName(name) };
}

export function matchesCompanionSearch(query: string, name: string) {
  const needle = query.normalize("NFC").trim().toLowerCase();
  const visibleName = resolveCompanionDisplayName(name).toLowerCase();
  return Boolean(needle) && (needle === visibleName || (needle.length > 1 &&
    (visibleName.includes(needle) || COMPANION_SEARCH_TERMS.includes(needle))));
}

function preferenceRecord(): Record<string, unknown> {
  const raw = localStorage.getItem(COMPANION_PREFERENCES_KEY);
  try {
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch { return {}; }
}

export function readCompanionPreferences() {
  try { return preferenceRecord(); } catch { return {}; }
}

export function readCompanionDisplayName(): string {
  return resolveCompanionDisplayName(readCompanionPreferences().name);
}

function publish(prefs: Record<string, unknown>) {
  localStorage.setItem(COMPANION_PREFERENCES_KEY, JSON.stringify(prefs));
  if (typeof window !== "undefined") window.dispatchEvent(new Event(companionIdentityEvent));
}

// Avatar, model and project preference writes must not replay a stale name.
export function writeCompanionSettings(changes: Record<string, unknown>) {
  const { name: _reservedName, ...settings } = changes;
  try { publish({ ...preferenceRecord(), ...settings }); return true; } catch { return false; }
}

function updateCompanionName(name: string | null, expectedName?: string): NameResult {
  try {
    const prefs = preferenceRecord();
    if (expectedName !== undefined && resolveCompanionDisplayName(prefs.name) !== expectedName)
      return { ok: false, error: "The name changed elsewhere. Reload the current name before saving." };
    if (name === null) delete prefs.name;
    else prefs.name = name;
    publish(prefs);
    return { ok: true, name: name ?? DEFAULT_COMPANION_NAME };
  } catch {
    return { ok: false, error: "This profile could not save the name. The current name is unchanged." };
  }
}

export function saveCompanionDisplayName(value: string, expectedName?: string): NameResult {
  const checked = validateCompanionDisplayName(value);
  return checked.ok ? updateCompanionName(checked.name, expectedName) : checked;
}

export function resetCompanionDisplayName(expectedName?: string): NameResult {
  return updateCompanionName(null, expectedName);
}

export function subscribeCompanionDisplayName(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  const storageChanged = (event: StorageEvent) => {
    if (event.key === COMPANION_PREFERENCES_KEY || event.key === null) listener();
  };
  window.addEventListener(companionIdentityEvent, listener);
  window.addEventListener("storage", storageChanged);
  return () => {
    window.removeEventListener(companionIdentityEvent, listener);
    window.removeEventListener("storage", storageChanged);
  };
}
