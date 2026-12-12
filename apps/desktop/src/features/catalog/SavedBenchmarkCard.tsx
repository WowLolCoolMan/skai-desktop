import { presentBenchmark, type BenchmarkMeasurement } from "./benchmarkPresentation";

export function SavedBenchmarkCard({ measurement }: { measurement: BenchmarkMeasurement | null }) {
  const benchmark = presentBenchmark(measurement);
  return <div className="model-benchmark-card" aria-label="Saved local benchmark"><p className="section-kicker">SAVED LOCAL BENCHMARK</p><div className="model-benchmark-grid"><span><small>Status</small><strong>{benchmark.sourceLabel}</strong></span><span><small>Samples</small><strong>{benchmark.samplesLabel}</strong></span><span><small>First token</small><strong>{benchmark.latencyLabel}</strong></span><span><small>Generation</small><strong>{benchmark.generationLabel}</strong></span><span><small>Throughput</small><strong>{benchmark.throughputLabel}</strong></span></div><small className="model-benchmark-date">{benchmark.measuredAtLabel}</small></div>;
}
