const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'docs', 'skills-review-preview.md'), 'utf8');
const html = fs.readFileSync(path.join(root, 'scripts', 'skill-review-preview.html'), 'utf8');
const previewHarness = fs.readFileSync(path.join(root, 'scripts', 'test-skill-review-preview.cjs'), 'utf8');
const normalizeSource = value => value.toLowerCase().replace(/[\s"'`]+/g, '');
const normalizedHtml = normalizeSource(html);
const normalizedHarness = normalizeSource(previewHarness);
const required = [
  'skai.skill-review.v1',
  'local-validation',
  'read-only-review',
  'local-fixture',
  'SHA-256',
  'Pending',
  'ReapprovalRequired',
  'Approved',
  'Denied',
  'requested/effective/blocked',
  '64 permission/capability entries',
  'Production integration checklist',
];
for (const marker of required) {
  if (!doc.includes(marker)) throw new Error(`Missing Skills handoff contract marker: ${marker}`);
}
for (const forbidden of ['Approve button', 'auto-enable', 'automatic activation']) {
  if (doc.includes(forbidden)) throw new Error(`Handoff must not promise forbidden behavior: ${forbidden}`);
}
for (const boundary of ['not a production route', 'not wired into Marketplace', 'intentionally unimplemented']) {
  if (!doc.includes(boundary)) throw new Error(`Handoff must retain the explicit prototype boundary: ${boundary}`);
}
for (const safety of ['local-only fixture', 'does not make a network request', 'no-execution behavior', 'absence of implicit network or process actions']) {
  if (!doc.includes(safety)) throw new Error(`Handoff must retain the safety boundary: ${safety}`);
}
const checklist = doc.match(/## Production integration checklist[\s\S]*$/)?.[0] ?? '';
const unchecked = (checklist.match(/^- \[ \]/gm) ?? []).length;
if (unchecked < 8) throw new Error('Production checklist must keep the integration boundary explicit.');
if (!/Production integration still needs/.test(doc)) throw new Error('Handoff must identify production integration as unfinished.');
for (const forbiddenApi of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'eval(']) {
  if (html.includes(forbiddenApi)) throw new Error(`Local preview must not contain network or dynamic-execution API: ${forbiddenApi}`);
  const normalizedForbidden = normalizeSource(forbiddenApi);
  if (normalizedHarness.includes(normalizedForbidden)) throw new Error(`Preview harness must not contain network or dynamic-execution API: ${forbiddenApi}`);
}
if (normalizedHtml.includes('newfunction(')) throw new Error('Local preview must not construct dynamic code.');
if (!normalizedHarness.includes('newfunction(')) throw new Error('Harness must retain its explicit inert DOM shim boundary.');
console.log(`Skills review handoff contract passed: ${required.length} markers, ${unchecked} explicit production gates, prototype and network/execution boundaries retained.`);
