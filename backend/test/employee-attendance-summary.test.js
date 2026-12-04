import assert from 'node:assert/strict';
import test from 'node:test';
import {
  installEmployeeAttendanceSummaryApi, summarizeEmployeeAttendance,
} from '../src/employee-attendance-summary.js';

const identity = { employee_id: 'E1', branch_id: 'B1' };
const row = (day, fields = {}) => ({
  ...identity,
  attendance_date: `2026-12-${String(day).padStart(2, '0')}`,
  status: 'Present',
  is_submitted: true,
  check_in: '09:00',
  check_out: '18:00',
  work_minutes: 540,
  break_minutes: 90,
  ...fields,
});
const weekly = {
  ...identity, roster_year: 2026, roster_month: 12, week_number: 1,
  shift_start: '09:00', shift_end: '18:00', break_minutes: 90,
};

test('submitted attendance totals respect the first gap and daily roster overrides', () => {
  const summary = summarizeEmployeeAttendance({
    year: 2026, month: 12, today: '2026-12-10', monthly: [weekly],
    daily: [{ ...identity, roster_date: '2026-12-02', shift_start: '09:10',
      shift_end: '18:00', break_minutes: 60 }],
    attendance: [
      row(1, { approved_ot_minutes: 45 }),
      row(2, { check_in: '09:35', work_minutes: 505, break_minutes: 75, overtime_minutes: 120 }),
      row(3, { status: 'OFF', check_in: '-', check_out: '-', work_minutes: 0, break_minutes: 0 }),
      row(4, { is_submitted: false }),
      row(5, { approved_ot_minutes: 90 }),
      row(11, { approved_ot_minutes: 60 }),
    ],
  });
  assert.equal(summary.through, '2026-12-03');
  assert.deepEqual(summary.totals, {
    workingMinutes: 880, breakMinutes: 165, lateMinutes: 25,
    approvedOtMinutes: 45, excessBreakMinutes: 15, offDays: 1,
  });
  assert.deepEqual(summary.checkpoints.map((checkpoint) => checkpoint.submittedDays), [4, 0, 0]);
  assert.equal(summary.checkpoints.at(-1).end, '2026-12-31');
  assert.equal(summary.hasIncompleteTiming, false);
});

test('February month-end and pending submissions use the real calendar', () => {
  const summary = summarizeEmployeeAttendance({
    attendance: [], daily: [], monthly: [], year: 2028, month: 2, today: '2028-02-01',
  });
  assert.equal(summary.through, null);
  assert.deepEqual(summary.checkpoints.at(-1), {
    start: '2028-02-21', end: '2028-02-29', submittedDays: 0, totalDays: 9,
  });
});

test('summary queries use the authenticated employee regardless of query parameters', async () => {
  let handler;
  const calls = [];
  installEmployeeAttendanceSummaryApi({ get: (_path, _authenticate, route) => { handler = route; } }, {
    authenticate: () => {},
    pool: { query: async (_sql, params) => { calls.push(params); return { rows: [] }; } },
  });
  const response = { status(code) { this.code = code; return this; }, json(data) { return data; } };
  const denied = await handler({ user: { role: 'BRANCH', employeeId: 'E1' } }, response);
  assert.equal(response.code, 403);
  assert.equal(denied.ok, false);
  assert.equal(calls.length, 0);
  const result = await handler({ user: { role: 'EMPLOYEE', employeeId: 'E1' }, query: { employee_id: 'E2' } }, response);
  assert.equal(result.ok, true);
  assert.equal(calls.length, 4);
  assert.ok(calls.every(([employeeId]) => employeeId === 'E1'));
});

test('employee summary accepts earlier months and rejects invalid or future periods', async () => {
  let handler;
  const calls = [];
  installEmployeeAttendanceSummaryApi({
    get: (_path, _authenticate, route) => { handler = route; },
  }, {
    authenticate: () => {},
    pool: {
      query: async (_sql, params) => {
        calls.push(params);
        return { rows: [] };
      },
    },
  });
  const user = { role: 'EMPLOYEE', employeeId: 'E1' };
  const response = { status(code) { this.code = code; return this; }, json(data) { return data; } };
  const result = await handler({ user, query: { period: '2025-11' } }, response);
  assert.equal(result.summary.monthStart, '2025-11-01');
  assert.deepEqual(calls[0], ['E1', '2025-11-01']);
  assert.equal(result.summary.checkpoints.at(-1).end, '2025-11-30');

  for (const period of ['2025-13', '2099-12', ['2025-11']]) {
    await handler({ user, query: { period } }, response);
    assert.equal(response.code, 400);
  }
  assert.equal(calls.length, 4);
});
