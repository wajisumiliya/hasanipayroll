export const operations = ['branch_management', 'attendance_review', 'payroll_review'];
export const delegations = ['access_settings', 'payroll_controls'];
const base = '/api/administration';
const settings = {
  access_settings: ['branch_login', 'employee_login'],
  payroll_controls: ['payroll_generation', 'payslip_publishing'],
};

export function isScopedAdmin(user) {
  return user?.admin_scope != null && String(user.role).toLowerCase() === 'admin';
}

export function allowsScopedRequest(method, path) {
  if (method === 'GET') {
    return ['/api/auth/me', ...['capabilities', 'branches', 'attendance-review',
      'payroll-review', 'settings'].map(name => base + '/' + name)].includes(path);
  }
  if (method === 'POST') return ['/api/auth/change-password','/api/auth/workspace-presence'].includes(path);
  return method === 'PATCH' && (path === base + '/settings' ||
    /^\/api\/administration\/branches\/[^/]+$/.test(path));
}

export async function loginAllowed(pool, role) {
  if (!['branch', 'employee'].includes(role)) return true;
  try {
    const { rows } = await pool.query(
      'SELECT enabled FROM app_private.hasani_admin_settings WHERE key=$1', [role + '_login'],
    );
    return rows[0]?.enabled !== false;
  } catch (error) {
    if (error.code === '42P01' || error.code === '3F000') return true;
    throw error;
  }
}

function canConfigure(req, group) {
  return req.user.is_super_admin === true || req.user.admin_delegations?.includes(group);
}

export function installAdminPermissions(app, { pool, authenticate }) {
  function run(handler) {
    return async (req, res) => {
      const meta = req.auth?.app_metadata;
      if (String(req.user.role).toLowerCase() !== 'admin' || meta?.is_reviewer || meta?.staff_scope != null) {
        return res.status(403).json({ ok: false, message: 'Administrator access required.' });
      }
      try {
        res.set('Cache-Control', 'no-store');
        res.json({ ok: true, ...await handler(req) });
      } catch (error) {
        res.status(error.status ?? 503).json({
          ok: false, message: error.status ? error.message : 'Administration data is unavailable.',
        });
      }
    };
  }

  function reject(message, status = 403) {
    throw Object.assign(new Error(message), { status });
  }

  function branchScope(req, permission) {
    const scope = req.user.admin_scope;
    if (scope == null) return null;
    if (!scope.permissions?.includes(permission)) reject('This operation is outside your access.');
    return scope.branch_ids === null ? null : Array.isArray(scope.branch_ids) ? scope.branch_ids : [];
  }

  app.get(base + '/capabilities', authenticate, run(async req => ({
    scope: req.user.admin_scope ?? null,
    delegations: delegations.filter(group => canConfigure(req, group)),
  })));

  app.get(base + '/branches', authenticate, run(async req => {
    const branches = branchScope(req, 'branch_management');
    const { rows } = await pool.query(
      `SELECT id,name,location,is_active FROM public.branches
       WHERE ($1::text[] IS NULL OR id=ANY($1)) ORDER BY name,id`, [branches],
    );
    return { branches: rows };
  }));

  app.patch(base + '/branches/:id', authenticate, run(async req => {
    const branches = branchScope(req, 'branch_management');
    const name = String(req.body?.name ?? '').trim();
    const location = String(req.body?.location ?? '').trim();
    if (!name || name.length > 120 || location.length > 160) reject('Enter a valid branch name and location.', 400);
    const result = await pool.query(
      `UPDATE public.branches SET name=$2,location=$3,updated_at=now()
       WHERE id=$1 AND ($4::text[] IS NULL OR id=ANY($4))`, [req.params.id, name, location, branches],
    );
    if (!result.rowCount) reject('Branch not found or outside your access.', 404);
  }));

  const reviews = {
    attendance: {
      permission: 'attendance_review',
      sql: `SELECT employee_id,branch_id,attendance_date::text AS date,status,is_submitted
        FROM public.attendance WHERE attendance_date >= $1::date
        AND attendance_date < $1::date + interval '1 month'
        AND ($2::text[] IS NULL OR branch_id=ANY($2))
        ORDER BY attendance_date DESC,employee_id LIMIT 501`,
    },
    payroll: {
      permission: 'payroll_review',
      sql: `SELECT p.employee_id,coalesce(p.review_branch_id,nullif(to_jsonb(p)->>'branch_id','')) AS branch_id,
        p.period::text AS date,p.is_published
        FROM public.payroll p WHERE p.period >= $1::date AND p.period < $1::date + interval '1 month'
        AND ($2::text[] IS NULL OR coalesce(p.review_branch_id,nullif(to_jsonb(p)->>'branch_id',''))=ANY($2))
        ORDER BY p.period DESC,p.employee_id LIMIT 501`,
    },
  };
  for (const [name, review] of Object.entries(reviews)) {
    app.get(base + '/' + name + '-review', authenticate, run(async req => {
      const branches = branchScope(req, review.permission);
      const month = req.query.month;
      if (typeof month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) reject('Choose a valid month.', 400);
      const { rows } = await pool.query(review.sql, [month + '-01', branches]);
      return { records: rows.slice(0, 500), truncated: rows.length > 500 };
    }));
  }

  function keys(req) {
    const group = req.query.group;
    if (typeof group !== 'string' || !Object.hasOwn(settings, group) || !canConfigure(req, group)) {
      reject('You do not have permission to manage these settings.');
    }
    return settings[group];
  }

  app.get(base + '/settings', authenticate, run(async req => {
    const { rows } = await pool.query(
      'SELECT key,enabled,updated_at,updated_by FROM app_private.hasani_admin_settings WHERE key=ANY($1::text[]) ORDER BY key',
      [keys(req)],
    );
    return { settings: rows };
  }));

  app.patch(base + '/settings', authenticate, run(async req => {
    const allowed = keys(req);
    const values = req.body?.settings;
    if (!values || typeof values !== 'object' || Array.isArray(values) ||
        !Object.keys(values).length || Object.entries(values).some(([key, value]) =>
          !allowed.includes(key) || typeof value !== 'boolean')) {
      reject('Choose settings from this page.', 400);
    }
    await pool.query(
      `UPDATE app_private.hasani_admin_settings s SET enabled=v.value::boolean,updated_at=now(),updated_by=$2
       FROM jsonb_each_text($1::jsonb) v WHERE s.key=v.key`,
      [JSON.stringify(values), req.user.username],
    );
  }));
}
