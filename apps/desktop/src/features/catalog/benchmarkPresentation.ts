export type BenchmarkMeasurement = {
  samples: number;
  timeToFirstTokenMilliseconds: number;
  estimatedTokensPerSecond: number;
  averageGenerationMilliseconds?: number | null;
  lastMeasuredAt: string;
};

export type BenchmarkPresentation = {
  state: "measured" | "not-measured" | "invalid";
  samplesLabel: string;
  latencyLabel: string;
  throughputLabel: string;
  generationLabel: string;
  sourceLabel: string;
  measuredAtLabel: string;
};

function measuredAtLabel(value: string) {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return "Measurement date unavailable";
  return `Measured ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(time))}`;
}

export function presentBenchmark(measurement: BenchmarkMeasurement | null): BenchmarkPresentation {
  if (!measurement) return { state: "not-measured", samplesLabel: "No local runs", latencyLabel: "Not measured on this PC", throughputLabel: "Not measured on this PC", generationLabel: "Generation time not measured", sourceLabel: "Not measured", measuredAtLabel: "No local measurement" };
  if (!Number.isSafeInteger(measurement.samples) || measurement.samples < 1 || !Number.isFinite(measurement.timeToFirstTokenMilliseconds) || measurement.timeToFirstTokenMilliseconds < 0 || !Number.isFinite(measurement.estimatedTokensPerSecond) || measurement.estimatedTokensPerSecond <= 0 ||
      !Number.isFinite(Date.parse(measurement.lastMeasuredAt)) ||
      (measurement.averageGenerationMilliseconds != null &&
        (!Number.isFinite(measurement.averageGenerationMilliseconds) || measurement.averageGenerationMilliseconds < 0))) {
    return { state: "invalid", samplesLabel: "Measurement needs review", latencyLabel: "Not reported", throughputLabel: "Not reported", generationLabel: "Not reported", sourceLabel: "Invalid local measurement", measuredAtLabel: "Measurement date unavailable" };
  }
  const generation = Number.isFinite(measurement.averageGenerationMilliseconds) && (measurement.averageGenerationMilliseconds ?? 0) >= 0
    ? `${Math.round(measurement.averageGenerationMilliseconds ?? 0)} ms after first output`
    : "Generation time not reported";
  return { state: "measured", samplesLabel: `${measurement.samples} local run${measurement.samples === 1 ? "" : "s"}`, latencyLabel: `${Math.round(measurement.timeToFirstTokenMilliseconds)} ms to first output`, throughputLabel: `${measurement.estimatedTokensPerSecond.toFixed(1)} tok/s (est.)`, generationLabel: generation, sourceLabel: "Measured locally", measuredAtLabel: measuredAtLabel(measurement.lastMeasuredAt) };
}
