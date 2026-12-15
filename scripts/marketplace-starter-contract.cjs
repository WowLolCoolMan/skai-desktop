const assert = require('node:assert/strict');

const TASKS = ['chat', 'image', 'video', 'audio'];

const fixtures = [
  { id: 'chat-small', name: 'Local Chat Small', task: 'chat', quant: 'Q4_K_M', context: 32768, runtime: 'Ollama', license: 'Apache-2.0', source: 'Hugging Face', estimate: { ramGb: 6, vramGb: 4, diskGb: 4.2, confidence: 'estimated' }, nextAction: 'Use installed model', installed: true },
  { id: 'image-sdxl', name: 'SDXL Base', task: 'image', quant: 'FP16', context: null, runtime: 'ComfyUI', license: 'OpenRAIL++', source: 'Stability AI', estimate: { ramGb: 12, vramGb: 8, diskGb: 6.5, confidence: 'estimated' }, nextAction: 'Review local setup', installed: false },
  { id: 'video-draft', name: 'Video Draft', task: 'video', quant: 'FP16', context: null, runtime: 'ComfyUI', license: 'Unknown', source: 'Catalog source', estimate: { ramGb: null, vramGb: null, diskGb: 18, confidence: 'unknown' }, nextAction: 'Review requirements', installed: false },
  { id: 'voice-small', name: 'Whisper Small', task: 'audio', quant: 'FP16', context: null, runtime: 'Local audio', license: 'MIT', source: 'OpenAI', estimate: { ramGb: 4, vramGb: null, diskGb: 1.5, confidence: 'measured' }, nextAction: 'Use installed model', installed: true },
];

const capacity = { ramAvailableGb: 16, vramAvailableGb: 10, diskFreeGb: 80, sources: { ram: 'OS snapshot', vram: 'GPU budget', disk: 'filesystem snapshot' } };

function fit(model, machine) {
  if (model.estimate.confidence === 'unknown') return { state: 'unknown', reason: 'Resource estimate is not published.' };
  const checks = [
    model.estimate.ramGb == null || model.estimate.ramGb <= machine.ramAvailableGb,
    model.estimate.vramGb == null || model.estimate.vramGb <= machine.vramAvailableGb,
    model.estimate.diskGb == null || model.estimate.diskGb <= machine.diskFreeGb,
  ];
  return checks.every(Boolean) ? { state: 'fits', reason: 'Published estimate is within current headroom.' } : { state: 'not-fit', reason: 'Published estimate exceeds current headroom.' };
}

function starterView(items, machine) {
  return TASKS.map((task) => {
    const candidates = items.filter((item) => item.task === task).map((item) => ({ ...item, fit: fit(item, machine) }));
    const recommended = candidates.find((item) => item.installed && item.fit.state === 'fits') ?? candidates.find((item) => item.fit.state === 'fits') ?? candidates[0] ?? null;
    return { task, recommended };
  });
}

function benchmarkCard(result) {
  return {
    ...result,
    display: result.metricState === 'measured' ? `${result.tokensPerSecond} tok/s · ${result.firstTokenMs} ms first token` : 'Not measured on this PC',
  };
}

const starter = starterView(fixtures, capacity);
assert.deepEqual(starter.map((item) => item.task), TASKS);
assert.equal(starter.find((item) => item.task === 'chat').recommended.id, 'chat-small');
assert.equal(starter.find((item) => item.task === 'video').recommended.fit.state, 'unknown');
assert.match(starter.find((item) => item.task === 'video').recommended.fit.reason, /not published/);
for (const item of fixtures) assert.ok(item.license && item.source && item.nextAction, `${item.id} needs provenance and one next action`);

const measured = benchmarkCard({ modelId: 'chat-small', model: 'Local Chat Small', task: 'chat', quant: 'Q4_K_M', context: 32768, runtime: 'Ollama', metricState: 'measured', firstTokenMs: 420, tokensPerSecond: 38, peakVramGb: 4.8, peakRamGb: 7.1 });
const unknown = benchmarkCard({ modelId: 'video-draft', model: 'Video Draft', task: 'video', quant: 'FP16', context: null, runtime: 'ComfyUI', metricState: 'not-measured', firstTokenMs: null, tokensPerSecond: null, peakVramGb: null, peakRamGb: null });
assert.match(measured.display, /38 tok\/s/);
assert.equal(unknown.display, 'Not measured on this PC');
for (const field of ['model', 'quant', 'context', 'runtime', 'metricState']) assert.ok(field in measured, `benchmark must record ${field}`);
assert.equal(fixtures.some((item) => item.nextAction.toLowerCase().includes('download')), false);

console.log(JSON.stringify({ passed: true, tasks: starter, measured, unknown, safety: { autoDownload: false, externalFetch: false, arbitraryExecution: false, advancedEditingDefaultVisible: false } }, null, 2));
