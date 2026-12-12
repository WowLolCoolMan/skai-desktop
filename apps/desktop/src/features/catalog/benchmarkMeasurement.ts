import type { BenchmarkMeasurement } from "./benchmarkPresentation";

export type BenchmarkRun = {
  startedAt: number;
  firstTokenAt: number | null;
  completedAt: number;
  responseCharacters: number;
};

/** Converts one bounded local streamed run into the persisted benchmark shape. */
export function summarizeBenchmarkRun(run: BenchmarkRun, measuredAt = new Date().toISOString()): BenchmarkMeasurement | null {
  if (!Number.isFinite(run.startedAt) || !Number.isFinite(run.completedAt) || run.completedAt < run.startedAt) return null;
  if (!Number.isFinite(run.responseCharacters) || run.responseCharacters <= 0) return null;
  const firstTokenAt = run.firstTokenAt == null ? run.completedAt : run.firstTokenAt;
  if (!Number.isFinite(firstTokenAt) || firstTokenAt < run.startedAt || firstTokenAt > run.completedAt) return null;
  const firstTokenMilliseconds = Math.max(0, firstTokenAt - run.startedAt);
  const generationMilliseconds = Math.max(1, run.completedAt - firstTokenAt);
  const estimatedTokensPerSecond = Math.max(0.1, (run.responseCharacters / 4) / (generationMilliseconds / 1000));
  return { samples: 1, timeToFirstTokenMilliseconds: firstTokenMilliseconds, estimatedTokensPerSecond, averageGenerationMilliseconds: generationMilliseconds, lastMeasuredAt: measuredAt };
}
