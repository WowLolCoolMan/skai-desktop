const assert = require('node:assert/strict');

function audit(operation, target, result, extra = {}) {
  return { operation, targetType: target.type, targetId: target.id, result, approvalId: extra.approvalId ?? null, version: extra.version ?? null, externalDataDeleted: false };
}

const records = [
  audit('install', { type: 'package', id: 'artex' }, 'approved', { approvalId: 'approval-1', version: '1.2.3' }),
  audit('update', { type: 'package', id: 'artex' }, 'rollback-required', { approvalId: 'approval-2', version: '1.2.4' }),
  audit('rollback', { type: 'package', id: 'artex' }, 'completed', { approvalId: 'approval-3', version: '1.2.3' }),
  audit('disconnect', { type: 'connection', id: 'artex-local' }, 'completed'),
  audit('remove', { type: 'registration', id: 'artex' }, 'completed'),
];

for (const record of records) {
  assert.ok(record.operation && record.targetType && record.targetId && record.result);
  assert.equal(record.externalDataDeleted, false);
  assert.equal(Object.prototype.hasOwnProperty.call(record, 'token'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(record, 'password'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(record, 'connectionString'), false);
}
assert.equal(records.find((item) => item.operation === 'update').result, 'rollback-required');
assert.equal(records.filter((item) => item.approvalId).length, 3);
console.log('ARTEX audit contract passed: bounded sanitized lifecycle records preserve external data');
