const BUILT_IN_PET_IDS = ["percy", "byte", "ember", "blaze", "nova", "rocky", "sprout"] as const;
const PET_VISIBLE_KEY = "skai.pet.visible";
const PET_VISIBLE_VERSION_KEY = "skai.pet.visible.version";
const PET_VISIBLE_VERSION = "2";
const PET_CHARACTER_KEY = "skai.pet.character";

type PetStorage = Pick<Storage, "getItem" | "setItem">;
type PetVisibilityBridge = { setVisible: (visible: boolean) => void };

export function readPetVisibilityPreference(storage: Pick<Storage, "getItem" | "setItem">, fallback = false): boolean {
  // Older releases wrote visible=true as the default. Treat that legacy value
  // as an unset preference once instead of showing the desktop pet unexpectedly.
  if (storage.getItem(PET_VISIBLE_VERSION_KEY) !== PET_VISIBLE_VERSION) {
    storage.setItem(PET_VISIBLE_KEY, "false");
    storage.setItem(PET_VISIBLE_VERSION_KEY, PET_VISIBLE_VERSION);
    return false;
  }
  const stored = storage.getItem(PET_VISIBLE_KEY);
  return stored === null ? fallback : stored === "true";
}

export function applyPetVisibilityPreference(
  visible: boolean,
  storage: Pick<Storage, "setItem">,
  updateState: (visible: boolean) => void,
  pet?: PetVisibilityBridge,
): void {
  storage.setItem(PET_VISIBLE_KEY, String(visible));
  storage.setItem(PET_VISIBLE_VERSION_KEY, PET_VISIBLE_VERSION);
  updateState(visible);
  pet?.setVisible(visible);
}

export function isValidPetCharacterPreference(value: string | null): value is string {
  return Boolean(value && (BUILT_IN_PET_IDS.includes(value as (typeof BUILT_IN_PET_IDS)[number]) || value.startsWith("custom:")));
}

export function readPetCharacterPreference(storage: Pick<Storage, "getItem">): string {
  const stored = storage.getItem(PET_CHARACTER_KEY);
  return isValidPetCharacterPreference(stored) ? stored : "percy";
}

export function syncPetCharacterPreference(
  event: Pick<StorageEvent, "key" | "newValue">,
  updateState: (character: string) => void,
): void {
  if (event.key === PET_CHARACTER_KEY && isValidPetCharacterPreference(event.newValue)) updateState(event.newValue);
}

export function shouldPausePetAnimation(appReducedMotion: boolean, systemReducedMotion: boolean, pageVisible = true): boolean {
  return appReducedMotion || systemReducedMotion || !pageVisible;
}

export function subscribeToPageVisibility(
  documentObject: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">,
  updateState: (visible: boolean) => void,
): () => void {
  const updateVisibility = () => updateState(!documentObject.hidden);
  updateVisibility();
  documentObject.addEventListener("visibilitychange", updateVisibility);
  return () => documentObject.removeEventListener("visibilitychange", updateVisibility);
}

export function subscribeToSystemReducedMotion(
  preference: Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener">,
  updateState: (reducedMotion: boolean) => void,
  readCurrent = () => typeof window === "undefined" ? preference.matches : window.matchMedia("(prefers-reduced-motion: reduce)").matches,
): () => void {
  let last = preference.matches;
  updateState(last);
  const publish = (value: boolean) => {
    if (value !== last) { last = value; updateState(value); }
  };
  const updatePreference = (event: MediaQueryListEvent) => publish(event.matches);
  preference.addEventListener("change", updatePreference);
  // Some Electron environments update matchMedia without delivering change.
  const timer = setInterval(() => publish(readCurrent()), 100);
  return () => { clearInterval(timer); preference.removeEventListener("change", updatePreference); };
}
