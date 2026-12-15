const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const doc = fs.readFileSync(path.join(root, 'docs', 'skills-review-preview.md'), 'utf8');
const html = fs.readFileSync(path.join(root, 'scripts', 'skill-review-preview.html'), 'utf8');
const previewScript = fs.readFileSync(path.join(root, 'scripts', 'skill-review-preview.js'), 'utf8');
const previewHarness = fs.readFileSync(path.join(root, 'scripts', 'test-skill-review-preview.cjs'), 'utf8');
const normalizeSource = value => value.toLowerCase().replace(/[\s"'`]+/g, '');
const normalizedHtml = normalizeSource(html);
const normalizedScript = normalizeSource(previewScript);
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
if (!html.includes('<script src="./skill-review-preview.js" defer></script>')) {
  throw new Error('Preview must load the checked-in script through a fixed relative URL.');
}
if (/<script\b[^>]*>[^\s<]/i.test(html) || /<script\b(?![^>]*\bsrc=)/i.test(html)) {
  throw new Error('Preview must not embed inline code.');
}
if (!previewHarness.includes("require('./skill-review-preview.js')") ||
    !normalizedHarness.includes('bindpreview({document:documentshim,crypto:cryptoshim,textencoder})')) {
  throw new Error('Harness must import the checked-in script and bind it to the fixture DOM.');
}
for (const forbiddenApi of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'eval(', 'newFunction(']) {
  const normalizedForbidden = normalizeSource(forbiddenApi);
  if ([normalizedHtml, normalizedScript, normalizedHarness].some(source => source.includes(normalizedForbidden))) {
    throw new Error('Preview and harness must not contain network or dynamic-execution API: ' + forbiddenApi);
  }
}
console.log(`Skills review handoff contract passed: ${required.length} markers, ${unchecked} explicit production gates, prototype and network/execution boundaries retained.`);
