const assert = require('node:assert/strict');

function validate(record) {
  const required = ['publisher', 'sourceUrl', 'version', 'license', 'packageSha256', 'rollbackVersion', 'installScope'];
  const missing = required.filter((key) => typeof record?.[key] !== 'string' || !record[key].trim());
  if (missing.length) return { ok: false, reason: 'incomplete-provenance', missing };
  if (!/^https:\/\/github\.com\//i.test(record.sourceUrl)) return { ok: false, reason: 'untrusted-source' };
  if (!/^[a-f0-9]{64}$/i.test(record.packageSha256)) return { ok: false, reason: 'invalid-package-digest' };
  if (record.installScope !== 'user-local-isolated') return { ok: false, reason: 'unbounded-install-scope' };
  return { ok: true, reviewRequired: true };
}

const valid = { publisher: 'ARTEX', sourceUrl: 'https://github.com/example/artex', version: '1.2.3', license: 'AGPL-3.0', packageSha256: 'a'.repeat(64), rollbackVersion: '1.2.2', installScope: 'user-local-isolated' };
assert.deepEqual(validate(valid), { ok: true, reviewRequired: true });
for (const key of ['license', 'packageSha256', 'rollbackVersion', 'installScope']) {
  const copy = { ...valid, [key]: '' };
  assert.equal(validate(copy).ok, false, key);
}
assert.equal(validate({ ...valid, sourceUrl: 'http://example.com/artex' }).reason, 'untrusted-source');
assert.equal(validate({ ...valid, packageSha256: 'not-a-digest' }).reason, 'invalid-package-digest');
assert.equal(validate({ ...valid, installScope: 'system-wide' }).reason, 'unbounded-install-scope');
console.log('ARTEX provenance contract passed: incomplete, untrusted, invalid, and unbounded package states fail closed');
