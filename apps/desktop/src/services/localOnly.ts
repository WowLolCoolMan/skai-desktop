const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1"]);

/** Providers that are available as ordinary local routes on a clean install. */
export const LOCAL_PROVIDERS = ["Ollama", "LM Studio", "Local API"] as const;
/** Optional runtimes are intentionally not part of the clean-install provider list. */
export const OPTIONAL_LOCAL_PROVIDERS = ["AirLLM"] as const;
export type LocalProvider = typeof LOCAL_PROVIDERS[number] | typeof OPTIONAL_LOCAL_PROVIDERS[number];

export const LOCAL_ENDPOINT_ERROR = "Skai Desktop only connects to local services. Use localhost, 127.0.0.1, or ::1.";

export function isLocalProvider(value: string): value is LocalProvider {
  return LOCAL_PROVIDERS.includes(value as (typeof LOCAL_PROVIDERS)[number])
    || OPTIONAL_LOCAL_PROVIDERS.includes(value as (typeof OPTIONAL_LOCAL_PROVIDERS)[number]);
}

export function isAirLlmProvider(value: string | null | undefined): boolean {
  return value?.trim().toLowerCase() === "airllm";
}

/** AirLLM uses Hugging Face repository IDs; Ollama's explicit proxy IDs use hf.co/. */
export function isAirLlmModelId(value: string | null | undefined): boolean {
  const normalized = value?.trim().toLowerCase() ?? "";
  return normalized.includes("/") && !normalized.startsWith("hf.co/");
}

export function localProviderOrFallback(value: string | null | undefined, fallback: LocalProvider = "Ollama"): LocalProvider {
  switch (value?.trim().toLowerCase()) {
    case "ollama": return "Ollama";
    case "lm studio": return "LM Studio";
    case "local api": return "Local API";
    case "airllm": return "AirLLM";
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
