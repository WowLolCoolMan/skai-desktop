export type PerformanceSample = {
  name: string;
  durationMs: number;
  capturedAtUtc?: string;
};

export type PerformanceBaseline = {
  name: string;
  samples: number;
  minimumMs: number;
  medianMs: number;
  maximumMs: number;
  capturedAtUtc: string | null;
};

export function toPerformanceSample(name: string, durationMs: number, capturedAtUtc = new Date().toISOString()): PerformanceSample | null {
  const normalizedName = name.trim().slice(0, 96);
  if (!normalizedName || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 10 * 60 * 1000) return null;
  return { name: normalizedName, durationMs: Math.round(durationMs * 100) / 100, capturedAtUtc: capturedAtUtc.slice(0, 40) };
}

const MAX_SAMPLES = 64;

export function summarizePerformanceSamples(name: string, samples: readonly PerformanceSample[]): PerformanceBaseline | null {
  const normalizedName = name.trim().slice(0, 96);
  if (!normalizedName) return null;
  const valid = samples
    .filter((sample) => sample.name === name && Number.isFinite(sample.durationMs) && sample.durationMs >= 0 && sample.durationMs <= 10 * 60 * 1000)
    .slice(-MAX_SAMPLES)
    .sort((left, right) => left.durationMs - right.durationMs);
  if (!valid.length) return null;
  const middle = Math.floor(valid.length / 2);
  const median = valid.length % 2 === 1 ? valid[middle].durationMs : (valid[middle - 1].durationMs + valid[middle].durationMs) / 2;
  const capturedAtUtc = valid.map((sample) => sample.capturedAtUtc).find((value) => typeof value === "string" && value.length > 0) ?? null;
  return {
    name: normalizedName,
    samples: valid.length,
    minimumMs: Math.round(valid[0].durationMs),
    medianMs: Math.round(median),
    maximumMs: Math.round(valid[valid.length - 1].durationMs),
    capturedAtUtc,
  };
}
