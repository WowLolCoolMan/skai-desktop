import { useSyncExternalStore } from "react";
import { DEFAULT_COMPANION_NAME, readCompanionDisplayName, subscribeCompanionDisplayName } from "./companionIdentity";

export function useCompanionDisplayName() {
  return useSyncExternalStore(subscribeCompanionDisplayName, readCompanionDisplayName, () => DEFAULT_COMPANION_NAME);
}
