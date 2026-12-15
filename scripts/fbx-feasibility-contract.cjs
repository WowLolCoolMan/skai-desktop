const assert = require('node:assert/strict');

const observedInstalledConverters = [];
const supportedFormats = new Set(['obj', 'glb', 'gltf']);

function assess(format, source = 'user-request') {
  const normalized = String(format ?? '').trim().toLowerCase().replace(/^\./, '');
  if (normalized !== 'fbx') return supportedFormats.has(normalized) ? { status: 'supported-by-contract', format: normalized, source } : { status: 'unknown-format', format: normalized, source };
  if (!observedInstalledConverters.length) return { status: 'unsupported-local-capability', format: 'fbx', source, message: 'No verified local FBX validator/exporter is available. Choose OBJ or GLB, or explicitly configure a reviewed converter.' };
  return { status: 'available-after-explicit-review', format: 'fbx', source, converter: observedInstalledConverters[0] };
}

assert.equal(observedInstalledConverters.length, 0);
assert.equal(assess('FBX').status, 'unsupported-local-capability');
assert.equal(assess('OBJ').status, 'supported-by-contract');
assert.equal(assess('GLB').status, 'supported-by-contract');
assert.equal(assess('FBX', 'pasted-file-name').source, 'pasted-file-name');
assert.notEqual(assess('FBX').status, 'supported-by-contract');
console.log(JSON.stringify({ passed: true, observedInstalledConverters, fbx: assess('FBX'), safeFallbacks: ['OBJ', 'GLB'], roundtripRequired: true }, null, 2));
