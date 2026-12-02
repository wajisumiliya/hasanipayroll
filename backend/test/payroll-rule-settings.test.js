import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePayrollRules } from '../src/payroll-rule-settings.js';

test('effective payroll rules preserve zero and let a reset inherit company defaults', () => {
  const resolved = resolvePayrollRules([
    { setting: 'normal_overtime_multiplier', employee_id: null, value: '2.0' },
    { setting: 'normal_overtime_multiplier', employee_id: 'E1', value: null },
    { setting: 'elaun_makanan', employee_id: 'E1', value: '0.0' },
    { setting: 'normal_overtime_multiplier', employee_id: 'E2', value: '2.75' },
  ]);
  assert.deepEqual({ ...resolved.company }, { normal_overtime_multiplier: 2 });
  assert.deepEqual({ ...resolved.employees.E1 }, { elaun_makanan: 0 });
  assert.deepEqual({ ...resolved.employees.E2 }, { normal_overtime_multiplier: 2.75 });
});
