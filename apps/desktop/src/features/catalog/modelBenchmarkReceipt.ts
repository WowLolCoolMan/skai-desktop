import type { BenchmarkMeasurement } from "./benchmarkPresentation";

// Matches the Host's persisted LocalModelPerformance.Key; do not fold model ID case.
export function hostBenchmarkKey(endpoint: string, model: string) {
  return endpoint.trim().replace(/\/+$/, "").toLowerCase() + "\n" + model;
}

function isMilliseconds(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function parseBenchmarkReceipt(value: unknown, expectedKey: string): BenchmarkMeasurement | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const { key, samples, estimatedTokensPerSecond, timeToFirstTokenMilliseconds, averageGenerationMilliseconds, lastMeasuredAt } = result;
  if (key !== expectedKey || typeof samples !== "number" || !Number.isSafeInteger(samples) || samples < 1 ||
    typeof estimatedTokensPerSecond !== "number" || !Number.isFinite(estimatedTokensPerSecond) || estimatedTokensPerSecond <= 0 ||
    !isMilliseconds(timeToFirstTokenMilliseconds) || typeof lastMeasuredAt !== "string" || !Number.isFinite(Date.parse(lastMeasuredAt))) return null;
  if (averageGenerationMilliseconds != null && !isMilliseconds(averageGenerationMilliseconds)) return null;
  return { samples, estimatedTokensPerSecond, timeToFirstTokenMilliseconds, averageGenerationMilliseconds: averageGenerationMilliseconds ?? null, lastMeasuredAt };
}
