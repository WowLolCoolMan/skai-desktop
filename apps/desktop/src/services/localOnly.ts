const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1"]);

export const LOCAL_PROVIDERS = ["Ollama", "LM Studio", "Local API"] as const;
export type LocalProvider = typeof LOCAL_PROVIDERS[number];
export const LOCAL_ENDPOINT_ERROR = "Skai Desktop only connects to local services. Use localhost, 127.0.0.1, or ::1.";
export const RETIRED_LOCAL_SELECTION_ERROR = "This local model runtime is no longer supported. Choose a supported model and provider.";
export const CHOOSE_LOCAL_MODEL = "Choose a local model before sending.";
export const LOCAL_MODEL_ROUTE_LOADING = "Checking your saved model settings. Wait or choose a local model.";
const normalize = (value: unknown): string => typeof value === "string" ? value.trim().toLowerCase() : "";
const DISCOVERABLE_LOCAL_PROVIDERS = [...LOCAL_PROVIDERS, "GPT4All", "Jan", "LocalAI / llama.cpp", "vLLM", "KoboldCpp", "Text Generation WebUI"];

export function exactLocalProvider(value: unknown): string | null {
  return DISCOVERABLE_LOCAL_PROVIDERS.find((provider) => normalize(provider) === normalize(value)) ?? null;
}

export function isLocalProvider(value: string): value is LocalProvider {
  return LOCAL_PROVIDERS.includes(value as LocalProvider);
}

/** Old profiles and Host readbacks may carry a removed route. Never dispatch it. */
export function isRetiredLocalProvider(value: unknown): boolean {
  const provider = normalize(value);
  return provider === "airllm" || provider === "retired-local-selection";
}

/** Unqualified legacy repository IDs have no proven route. Namespaced IDs on an explicit supported runtime are valid. */
export function isRetiredLocalSelection(provider: unknown, model: unknown): boolean {
  const id = normalize(model);
  return isRetiredLocalProvider(provider) || (!normalize(provider) && id.includes("/") && !id.startsWith("hf.co/"));
}

export function localProviderOrFallback(value: string | null | undefined, fallback: LocalProvider = "Ollama"): LocalProvider {
  switch (normalize(value)) {
    case "ollama": return "Ollama";
    case "lm studio": return "LM Studio";
    case "local api": return "Local API";
    default: return fallback;
  }
}

export function isLocalEndpoint(value: string) {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return (url.protocol === "http:" || url.protocol === "https:") && loopbackHosts.has(host);
  } catch {
    return false;
  }
}

export function localEndpointOrFallback(value: string | null | undefined, fallback: string) {
  return value && isLocalEndpoint(value) ? value : fallback;
}

export type LocalModelSelection = { model: string; provider?: string | null; endpoint?: string | null };
export type LocalModelRoute = { model: string; provider: string; endpoint: string };
export type PreferredModelSlot = "chat" | "coding" | "rewrite" | "vision";

export function readPreferredLocalModel(slot: PreferredModelSlot, storage: Pick<Storage, "getItem"> = localStorage): LocalModelSelection | null {
  try {
    const stored = JSON.parse(storage.getItem("skai.preferredModels.v1") ?? "{}");
    const choice = stored?.[slot];
    if (typeof choice?.model !== "string" || !choice.model.trim()) return null;
    return {
      model: choice.model.trim(),
      provider: typeof choice.provider === "string" ? choice.provider.trim() : null,
      endpoint: typeof choice.endpoint === "string" ? choice.endpoint.trim() : null,
    };
  } catch { return null; }
}

export function withoutRetiredLocalModels<T extends { provider?: string | null; model: string }>(models: readonly T[]): T[] {
  return models.filter((entry) => !isRetiredLocalSelection(entry.provider, entry.model));
}

export function localModelRouteError(route: LocalModelRoute, retiredSelection = false, settingsPending = false): string | null {
  if (retiredSelection || isRetiredLocalSelection(route.provider, route.model)) return RETIRED_LOCAL_SELECTION_ERROR;
  if (settingsPending) return LOCAL_MODEL_ROUTE_LOADING;
  if (!route.model.trim()) return CHOOSE_LOCAL_MODEL;
  return isLocalEndpoint(route.endpoint) ? null : LOCAL_ENDPOINT_ERROR;
}

export function resolvePreferredLocalRoute(choice: LocalModelSelection | null, active: LocalModelRoute): LocalModelRoute {
  if (!choice) return active;
  if (isRetiredLocalSelection(choice.provider, choice.model)) throw new Error(RETIRED_LOCAL_SELECTION_ERROR);
  const provider = choice.provider ? exactLocalProvider(choice.provider) : active.provider;
  if (!provider) throw new Error("Choose a supported local provider for this preferred model.");
  const sameRuntime = !choice.provider || normalize(provider) === normalize(active.provider);
  const endpoint = choice.endpoint || (sameRuntime ? active.endpoint : "");
  const route = { model: choice.model, provider, endpoint };
  const error = localModelRouteError(route);
  if (error) throw new Error(error);
  return route;
}

export const isRetiredLocalModelId = (model: unknown) => isRetiredLocalSelection(null, model);
