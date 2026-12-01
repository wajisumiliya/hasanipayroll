import assert from 'node:assert/strict';
import test from 'node:test';
import { allowsScopedRequest, loginAllowed } from '../src/admin-permissions.js';

test('restricted administrators can only reach the administration workspace and their session', () => {
  assert.equal(allowsScopedRequest('GET', '/api/auth/me'), true);
  assert.equal(allowsScopedRequest('POST', '/api/auth/change-password'), true);
  assert.equal(allowsScopedRequest('GET', '/api/administration/payroll-review'), true);
  assert.equal(allowsScopedRequest('PATCH', '/api/administration/branches/ALOR%20SETAR'), true);
  assert.equal(allowsScopedRequest('GET', '/api/admin/payroll-page'), false);
  assert.equal(allowsScopedRequest('GET', '/api/data/payroll'), false);
  assert.equal(allowsScopedRequest('POST', '/api/data/rpc/schedule_monthly_payslip_release'), false);
  assert.equal(allowsScopedRequest('PATCH', '/api/administration/admins/alex/scope'), false);
});

test('branch and employee login honor their setting without affecting administrators', async () => {
  const pool = {
    query: async (sql, values) => ({ rows: [{ enabled: values[0] !== 'employee_login' }] }),
  };
  assert.equal(await loginAllowed(pool, 'branch'), true);
  assert.equal(await loginAllowed(pool, 'employee'), false);
  assert.equal(await loginAllowed(null, 'admin'), true);
  const databaseError = Object.assign(new Error('Connection refused'), { code: '08006' });
  await assert.rejects(loginAllowed({ query: async () => { throw databaseError; } }, 'employee'), databaseError);
});
