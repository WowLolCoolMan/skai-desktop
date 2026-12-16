import type { ReactNode } from "react";
import { presentBenchmark, type BenchmarkMeasurement } from "./benchmarkPresentation";
import { parseBenchmarkReceipt } from "./modelBenchmarkReceipt";
import { StatusBadge } from "../../components/ui/Primitives";

export function SavedBenchmarkCard({ measurement, modelLabel, action }: {
  measurement: BenchmarkMeasurement | null; modelLabel: string; action: ReactNode;
}) {
  const benchmark = presentBenchmark(measurement);
  const valid = measurement && parseBenchmarkReceipt({ ...measurement, key: "history" }, "history");
  return <section className="model-benchmark-saved" aria-labelledby="model-benchmark-heading" data-benchmark-state={valid ? "measured" : measurement ? "invalid" : "not-measured"}>
    <header className="model-benchmark-heading">
      <div><p className="section-kicker">LOCAL PERFORMANCE</p><h3 id="model-benchmark-heading">Benchmark</h3><p>{modelLabel}</p></div>
      {action}
    </header>
    {valid ? <>
      <div className="model-benchmark-history"><StatusBadge tone="neutral">Saved result</StatusBadge><time dateTime={valid.lastMeasuredAt}>{benchmark.measuredAtLabel}</time></div>
      <dl>
        <div><dt>Local runs</dt><dd><data value={String(valid.samples)}>{valid.samples}</data></dd></div>
        <div><dt>First output</dt><dd><data value={String(valid.timeToFirstTokenMilliseconds)}>{Math.round(valid.timeToFirstTokenMilliseconds)} ms</data></dd></div>
        <div><dt>After first output</dt><dd>{valid.averageGenerationMilliseconds != null ? <data value={String(valid.averageGenerationMilliseconds)}>{Math.round(valid.averageGenerationMilliseconds)} ms</data> : "Not reported"}</dd></div>
        <div><dt>Estimated throughput</dt><dd><data value={String(valid.estimatedTokensPerSecond)}>{valid.estimatedTokensPerSecond.toFixed(1)} tok/s</data></dd></div>
      </dl>
      <small>Results average saved samples. First output measures when Skai receives text, including buffered replies. Throughput uses response length, not model-native token counts. This does not test quality or current load.</small>
    </> : <p className="model-benchmark-empty">{measurement ? "Saved result is invalid. Run again to get a reliable result." : "No benchmark saved for this model and endpoint."}</p>}
  </section>;
}
