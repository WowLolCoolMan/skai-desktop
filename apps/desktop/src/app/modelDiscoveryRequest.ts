import type { AgentResponse } from "../../shared/contracts";
import type { Model } from "./types";

type ModelDiscoveryResponse = {
  request: () => Promise<AgentResponse>;
  isCurrent: () => boolean;
  onModels: (models: Model[]) => void;
  onError: (message: string) => void;
};

/** Applies inventory only while its captured provider and endpoint remain active. */
export async function runModelDiscoveryRequest({ request, isCurrent, onModels, onError }: ModelDiscoveryResponse): Promise<boolean> {
  try {
    const response = await request();
    // A discarded request is not a failure of the route the user has selected now.
    if (!isCurrent()) return true;
    if (!response.ok) {
      onError(response.error?.message ?? "Model discovery failed.");
      return false;
    }
    onModels((response.result as Model[]) ?? []);
    return true;
  } catch (error) {
    // Old provider/endpoint failures must not replace the current route's status.
    if (!isCurrent()) return true;
    onError(error instanceof Error ? error.message : "Model discovery failed.");
    return false;
  }
}
