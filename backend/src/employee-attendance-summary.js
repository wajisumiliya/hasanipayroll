import { buildLateReport, duration as clockDuration } from './late-report.js';

const dateLabel = (year, month, day) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const offStatuses = new Set(['OFF', 'PH-OFF']);
const minutes = (value) => {
  const number = Number(value ?? 0);
  return Number.isInteger(number) && number >= 0 && number <= 1440 ? number : 0;
};

export function summarizeEmployeeAttendance({ attendance, daily, monthly, year, month, today }) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = (day) => dateLabel(year, month, day);
  const submittedByDate = new Map(attendance
    .filter((row) => row.is_submitted === true && row.attendance_date <= today)
    .map((row) => [row.attendance_date, row]));

  // A submission range may contain gaps in older data. The totals only claim
  // coverage through the last uninterrupted submitted day of the month.
  const covered = [];
  for (let day = 1; day <= last && submittedByDate.has(date(day)); day++) {
    covered.push(submittedByDate.get(date(day)));
  }

  const checkpoints = [[1, 10], [11, 20], [21, last]].map(([start, end]) => {
    let submittedDays = 0;
    for (let day = start; day <= end; day++) {
      if (submittedByDate.has(date(day))) submittedDays++;
    }
    return { start: date(start), end: date(end), submittedDays, totalDays: end - start + 1 };
  });

  const { reports, missing_records: missingRecords } = buildLateReport({
    attendance: covered, daily, monthly, employees: [], year, month,
    minimum: 1, includeApprovedArrivals: true,
  });
  const events = reports.flatMap((report) => report.events);
  const sumEvents = (type) => events
    .filter((event) => event.type === type)
    .reduce((sum, event) => sum + (event.minutes ?? 0), 0);
  const totals = {
    workingMinutes: 0,
    breakMinutes: 0,
    lateMinutes: sumEvents('arrival'),
    approvedOtMinutes: 0,
    excessBreakMinutes: sumEvents('break'),
    offDays: 0,
  };
  for (const row of covered) {
    const breaks = minutes(row.break_minutes);
    const work = minutes(row.work_minutes) || clockDuration(row.check_in, row.check_out) || 0;
    const net = work > 0 ? Math.max(0, work - breaks) : minutes(row.net_working_minutes);
    totals.workingMinutes += net;
    totals.breakMinutes += breaks;
    totals.approvedOtMinutes += row.approved_ot_minutes == null && row.ot_authorized
      ? minutes(row.overtime_minutes)
      : minutes(row.approved_ot_minutes);
    if (offStatuses.has(String(row.status ?? '').trim().toUpperCase()) && net === 0) {
      totals.offDays++;
    }
  }

  return {
    monthStart: date(1),
    through: covered.at(-1)?.attendance_date ?? null,
    checkpoints,
    totals,
    hasIncompleteTiming: missingRecords.length > 0 || events.some((event) => event.minutes == null),
  };
}

export function installEmployeeAttendanceSummaryApi(app, { authenticate, pool }) {
  app.get('/api/attendance/employee-summary', authenticate, async (req, res) => {
    const employeeId = String(req.user?.employeeId ?? req.user?.employee_id ?? '').trim();
    if (String(req.user?.role ?? '').trim().toUpperCase() !== 'EMPLOYEE' || !employeeId) {
      return res.status(403).json({ ok: false, message: 'Employee access required.' });
    }
    // Malaysia uses UTC+08:00 throughout the year.
    const local = new Date(Date.now() + 8 * 60 * 60 * 1000);
    const today = dateLabel(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate());
    const requestedPeriod = req.query?.period ?? today.slice(0, 7);
    if (typeof requestedPeriod !== 'string' ||
        !/^20\d{2}-(0[1-9]|1[0-2])$/.test(requestedPeriod) ||
        requestedPeriod > today.slice(0, 7)) {
      return res.status(400).json({ ok: false, message: 'Choose a current or previous attendance month.' });
    }
    const [year, month] = requestedPeriod.split('-').map(Number);
    const start = dateLabel(year, month, 1);
    const scoped = 'employee_id = $1';
    const inMonth = (column) => `${column} >= $2::date AND ${column} < ($2::date + INTERVAL '1 month')`;
    try {
      const [attendance, daily, monthly, employee] = await Promise.all([
        pool.query(`SELECT *, attendance_date::text AS attendance_date FROM public.attendance
          WHERE ${scoped} AND ${inMonth('attendance_date')} AND is_submitted = true`, [employeeId, start]),
        pool.query(`SELECT *, roster_date::text AS roster_date FROM public.daily_rosters
          WHERE ${scoped} AND ${inMonth('roster_date')}`, [employeeId, start]),
        pool.query(`SELECT * FROM public.monthly_rosters
          WHERE ${scoped} AND roster_year = $2 AND roster_month = $3`, [employeeId, year, month]),
        pool.query(`SELECT COALESCE(b.name, e.branch_id) AS branch
          FROM public.employees e LEFT JOIN public.branches b ON b.id = e.branch_id
          WHERE e.employee_id = $1`, [employeeId]),
      ]);
      return res.json({
        ok: true,
        summary: {
          ...summarizeEmployeeAttendance({
            attendance: attendance.rows, daily: daily.rows, monthly: monthly.rows, year, month, today,
          }),
          branch: employee.rows[0]?.branch ?? '',
        },
      });
    } catch (error) {
      console.error('EMPLOYEE ATTENDANCE SUMMARY ERROR:', error.message);
      return res.status(503).json({ ok: false, message: 'Attendance summary is temporarily unavailable.' });
    }
  });
}
