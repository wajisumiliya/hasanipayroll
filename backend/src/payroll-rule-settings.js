const root = '/api/administration/payroll-rules';
const limits = Object.freeze({
  normal_overtime_multiplier: [0, 10],
  overtime_cutoff: [0, 10000],
  shortage_waiver: [0, 10000],
  elaun_kedatangan: [0, 100000],
  elaun_perkhidmatan: [0, 100000],
  elaun_kerajinan: [0, 100000],
  elaun_makanan: [0, 100000],
});
const companyOnly = new Set(['overtime_cutoff', 'shortage_waiver']);

function validMonth(month) {
  return typeof month === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month);
}

export function resolvePayrollRules(rows) {
  const company = Object.create(null);
  const employees = Object.create(null);
  for (const row of rows) {
    if (row.value == null) continue;
    const rules = row.employee_id == null
      ? company
      : (employees[row.employee_id] ??= Object.create(null));
    rules[row.setting] = Number(row.value);
  }
  return { company, employees };
}

export function installPayrollRuleSettings(app, { pool, authenticate }) {
  function run(ownerOnly, handler) {
    return async (req, res) => {
      const metadata = req.auth?.app_metadata;
      if (String(req.user.role).toLowerCase() !== 'admin' || metadata?.is_reviewer ||
          ['attendance', 'requests'].includes(metadata?.staff_scope) ||
          (ownerOnly && (req.user.is_super_admin !== true || metadata?.staff_scope != null))) {
        return res.status(403).json({ ok: false, message: 'This account cannot access these payroll rules.' });
      }
      res.set('Cache-Control', 'no-store');
      try {
        res.json({ ok: true, ...await handler(req) });
      } catch (error) {
        if (!error.status) console.error('Payroll rule settings request failed:', error.code ?? 'unknown');
        const schemaMissing = ['42P01', '3F000', '42703'].includes(error.code);
        res.status(error.status ?? 503).json({
          ok: false,
          message: error.status ? error.message : schemaMissing
            ? 'Payroll settings are being set up. Try again after the backend deployment completes.'
            : 'Payroll settings are temporarily unavailable. Try again shortly.',
        });
      }
    };
  }

  function invalid(message) {
    throw Object.assign(new Error(message), { status: 400 });
  }

  app.get(root, authenticate, run(true, async req => {
    const key = req.query.setting;
    if (typeof key !== 'string' || !Object.hasOwn(limits, key)) invalid('Choose a payroll setting.');
    const { rows } = await pool.query(
      `SELECT r.employee_id,e.name AS employee_name,r.effective_month::text,r.value,r.reason,r.created_by
       FROM app_private.hasani_payroll_rules r LEFT JOIN public.employees e ON e.employee_id=r.employee_id
       WHERE r.setting=$1 ORDER BY r.effective_month DESC,r.id DESC LIMIT 100`, [key],
    );
    return { history: rows };
  }));

  app.get(root + '/employees', authenticate, run(true, async req => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const { rows } = await pool.query(
      `SELECT employee_id,name FROM public.employees
       WHERE strpos(lower(name),lower($1))>0 OR strpos(lower(employee_id),lower($1))>0
       ORDER BY name,employee_id LIMIT 50`, [search],
    );
    return { employees: rows };
  }));

  app.post(root, authenticate, run(true, async req => {
    const { setting, month, value, reason } = req.body ?? {};
    const employee = req.body?.employee_id ?? null;
    if (typeof setting !== 'string' || !Object.hasOwn(limits, setting) || !validMonth(month) ||
        (employee !== null && (typeof employee !== 'string' || !employee || employee.length > 100 || companyOnly.has(setting))) ||
        typeof reason !== 'string' || !reason.trim() || reason.trim().length > 400) {
      invalid('Choose a setting, scope, effective month, and reason.');
    }
    const [minimum, maximum] = limits[setting];
    if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum)) {
      invalid(`Enter a value between ${minimum} and ${maximum}, or use the default.`);
    }
    const result = await pool.query(
      `INSERT INTO app_private.hasani_payroll_rules (setting,employee_id,effective_month,value,reason,created_by)
       SELECT $1,$2,$3::date,$4,$5,$6
       WHERE $3::date>=date_trunc('month',now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date
         AND ($2::text IS NULL OR EXISTS(SELECT 1 FROM public.employees WHERE employee_id=$2))`,
      [setting, employee, month + '-01', value, reason.trim(), req.user.username],
    );
    if (!result.rowCount) invalid('Choose the current or a future month and an existing employee.');
  }));

  app.post(root + '/effective', authenticate, run(false, async req => {
    const { month, employee_ids: ids } = req.body ?? {};
    if (!validMonth(month) || !Array.isArray(ids) || ids.length > 3000 ||
        ids.some(id => typeof id !== 'string' || !id || id.length > 100)) {
      invalid('Choose a month and valid employee IDs.');
    }
    // A reset is a real version. Select it before discarding null values.
    const { rows } = await pool.query(
      `SELECT DISTINCT ON (setting,employee_id) setting,employee_id,value
       FROM app_private.hasani_payroll_rules
       WHERE effective_month <= $1::date AND (employee_id IS NULL OR employee_id=ANY($2::text[]))
       ORDER BY setting,employee_id,effective_month DESC,id DESC`,
      [month + '-01', ids],
    ).catch(error => {
      if (error.code === '42P01' || error.code === '3F000') return { rows: [] };
      throw error;
    });
    return resolvePayrollRules(rows);
  }));
}
