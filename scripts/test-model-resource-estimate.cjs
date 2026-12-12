const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'apps', 'desktop', 'src', 'features', 'catalog', 'modelResourceEstimate.ts'), 'utf8');
const executable = source
  .replace(/import type[^;]+;\s*/g, '')
  .replace(/export type [\s\S]*?};\s*/g, '')
  .replace(/export function estimateModelResources/, 'function estimateModelResources')
  .replace(/: MarketplaceModel/g, '')
  .replace(/: \{ ramAvailableBytes\?: number \| null; gpu\?: \{ availableBytes\?: number \| null \} \| null \} \| null/g, '')
  .replace(/: ModelResourceEstimate/g, '')
  .replace(/: number \| null/g, '')
  .replace(/: "fits" \| "exceeds" \| "unknown"/g, '')
  .replace(/: "estimated" \| "unknown"/g, '')
  .replace(/: string/g, '')
  + '\nmodule.exports = { estimateModelResources };';
const sandbox = { module: { exports: {} }, exports: {} };
vm.runInNewContext(executable, sandbox);
const estimate = sandbox.module.exports.estimateModelResources;
const model = { sizeBytes: 10 * 1024 ** 3 };
assert.equal(estimate(model, null).label, 'Fit unknown · capacity not measured');
assert.equal(estimate(model, { ramAvailableBytes: 20 * 1024 ** 3, gpu: null }).ram, 'fits');
assert.equal(estimate(model, { ramAvailableBytes: 8 * 1024 ** 3, gpu: { availableBytes: 16 * 1024 ** 3 } }).gpu, 'fits');
assert.equal(estimate({ sizeBytes: null }, { ramAvailableBytes: 20 * 1024 ** 3, gpu: null }).confidence, 'unknown');
console.log(JSON.stringify({ passed: true, unknown: true, ramFit: true, gpuFit: true, missingSize: true }));
