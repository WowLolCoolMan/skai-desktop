const assert = require('node:assert/strict');

function isLoopback(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  } catch { return false; }
}

function validateResponse(body, limit = 64 * 1024) {
  if (typeof body !== 'string') return { ok: false, reason: 'response-not-text' };
  if (body.length > limit) return { ok: false, reason: 'response-too-large' };
  try { JSON.parse(body); return { ok: true }; } catch { return { ok: false, reason: 'malformed-json' }; }
}

function sanitizeDiagnostic(message) {
  return String(message).replace(/(token|password|secret|authorization|connectionString)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]');
}

assert.equal(isLoopback('http://127.0.0.1:4312'), true);
assert.equal(isLoopback('http://localhost:4312'), true);
assert.equal(isLoopback('https://127.0.0.1:4312'), false);
assert.equal(isLoopback('http://192.168.1.8:4312'), false);
assert.equal(isLoopback('http://127.0.0.1:4312/redirect/http://example.com'), true, 'redirects require a separate post-response host check');
assert.deepEqual(validateResponse('{"ok":true}'), { ok: true });
assert.deepEqual(validateResponse('not json'), { ok: false, reason: 'malformed-json' });
assert.deepEqual(validateResponse('x'.repeat(10), 5), { ok: false, reason: 'response-too-large' });
assert.equal(sanitizeDiagnostic('token=abc123 password=hunter2 path=/tmp').includes('abc123'), false);
assert.equal(sanitizeDiagnostic('connectionString=postgres://user:pass@host/db').includes('postgres://'), false);
console.log('ARTEX security contract passed: loopback, bounded responses, and diagnostic redaction');
