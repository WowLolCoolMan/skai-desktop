export type BenchmarkIdentity = { provider?: string | null; endpoint?: string | null; model?: string | null; repository?: string | null };

export function benchmarkIdentityKey(identity: BenchmarkIdentity) {
  const provider = (identity.provider ?? "").trim().toLowerCase();
  const endpoint = (identity.endpoint ?? "").trim().replace(/\/+$/, "").toLowerCase();
  const model = (identity.model ?? identity.repository ?? "").trim().toLowerCase();
  return `${provider}|${endpoint}|${model}`;
}
