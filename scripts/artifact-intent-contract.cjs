const assert = require('node:assert/strict');

function classify(text, context = {}) {
  const value = String(text ?? '').trim().toLowerCase();
  const inCoding = context.workspace === 'coding';
  const hasCreate = /\b(make|create|generate|draw|paint|render|design|illustrate|build)\b/.test(value);
  const asksExplain = /\b(how do i|what is|explain|teach me|describe)\b/.test(value);
  const asksCode = /\b(write|implement|code|exporter|script|fix|refactor|add .* to (our|the) (game|project)|game)\b/.test(value);
  const has3d = /\b(3d|model|mesh|sculpt|chess piece)\b/.test(value);
  const format = /\b(obj|fbx|glb|gltf)\b/.exec(value)?.[1] ?? null;
  const image = /\b(image|picture|illustration|portrait|art|artwork|poster|logo|wallpaper|dragon|landscape|character|scene)\b/.test(value);
  if (!value) return { status: 'clarify', kind: 'none', reason: 'empty request' };
  if (asksExplain && !asksCode && !(hasCreate && has3d)) return { status: 'explain', kind: 'text', reason: 'explanation request' };
  if (has3d && hasCreate && format) return { status: 'create-3d', kind: 'artifact', format, scope: inCoding ? 'coding-approval-required' : 'artifact-store-only', reason: 'explicit 3D creation and export format' };
  if (has3d && hasCreate && !format) return { status: 'clarify', kind: '3d-artifact', reason: '3D output format is missing' };
  if (asksCode && (has3d || /\b(game|project|assembly|exporter)\b/.test(value))) return { status: 'code-or-edit', kind: 'code', scope: inCoding ? 'coding-approval-required' : 'chat-plan-only', reason: 'code or project side effect signal' };
  if (hasCreate && image && !asksCode) return { status: 'create-image', kind: 'artifact', scope: 'artifact-store-only', reason: 'visual creation request' };
  if (/\b(generate|create|make)\b/.test(value) && /\b(audio|video|voice)\b/.test(value)) return { status: 'unsupported-capability', kind: 'artifact', reason: 'capability needs an explicit supported workflow' };
  if (/\b(it|that|this)\b/.test(value) && value.split(/\s+/).length < 8) return { status: 'clarify', kind: 'followup', reason: 'missing referenced artifact or target' };
  return { status: 'clarify', kind: 'unknown', reason: 'intent is not sufficiently specific' };
}

function describeFallback(classification) {
  if (classification.status === 'unsupported-capability') return 'This output is not available in the current local workflow. Choose a supported format or review setup.';
  if (classification.status === 'clarify') return 'I need the target artifact, output format, or intended workspace before I take action.';
  return null;
}

assert.deepEqual(classify('make a 3D model of a chess piece as OBJ'), { status: 'create-3d', kind: 'artifact', format: 'obj', scope: 'artifact-store-only', reason: 'explicit 3D creation and export format' });
assert.equal(classify('make a 3D model of a chess piece as OBJ', { workspace: 'coding' }).scope, 'coding-approval-required');
assert.equal(classify('how do I model a chess piece?').status, 'explain');
assert.equal(classify('write an OBJ exporter').status, 'code-or-edit');
assert.equal(classify('make a chess game in Assembly').status, 'code-or-edit');
assert.equal(classify('add that model to our game', { workspace: 'coding' }).status, 'code-or-edit');
assert.equal(classify('make a 3D model of a chess piece').status, 'clarify');
assert.equal(classify('make it better').status, 'clarify');
assert.equal(classify('make a video').status, 'unsupported-capability');
assert.equal(classify('OBJ').status, 'clarify');
assert.match(describeFallback(classify('make a video')), /not available/);
assert.match(describeFallback(classify('make it better')), /target artifact/);
assert.equal(describeFallback(classify('make a chess game in Assembly')), null);
console.log('artifact intent contract passed: explain/create-3d/image/code/clarify/unsupported and scoped approval cases');
