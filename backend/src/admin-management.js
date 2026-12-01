import { operations, delegations } from './admin-permissions.js';
import bcrypt from 'bcryptjs';

const route = '/api/administration/admins';
const reserved = ['admin', 'adminloc', 'adminfrn', 'hbreq', 'account', 'account@attendance.local'];
const fields = 'username, display_name, email, is_active, admin_last_login AS last_login, admin_scope AS operational_scope, admin_delegations AS delegations';
const manageable = "lower(role) = 'admin' AND NOT is_super_admin AND employee_id IS NULL AND lower(trim(username)) <> ALL($1::text[])";

function invalid(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function readProfile(body, creating) {
  const displayName = String(body?.display_name ?? '').trim();
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = body?.password ?? '';
  if (!displayName || displayName.length > 100 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof body?.is_active !== 'boolean') {
    throw invalid('Enter a display name, valid email, and account status.');
  }
  if (typeof password !== 'string' || ((creating || password) &&
      (password.length < 16 || Buffer.byteLength(password) > 72))) {
    throw invalid('Temporary passwords must contain at least 16 characters and fit within 72 bytes.');
  }
  return { displayName, email, password, active: body.is_active };
}

export function installAdminManagement(app, { pool, authenticate }) {
  function requireOwner(req, res, next) {
    if (req.user?.is_super_admin !== true || req.auth?.app_metadata?.staff_scope != null ||
        req.auth?.app_metadata?.is_reviewer === true) {
      return res.status(403).json({ ok: false, message: 'Super Admin access required.' });
    }
    res.set('Cache-Control', 'no-store');
    next();
  }

  const respond = (operation) => async (req, res) => {
    try {
      res.json({ ok: true, ...await operation(req) });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ ok: false, message: error.message });
      if (error.code === '23505') {
        return res.status(409).json({ ok: false, message: 'That username or email is already registered.' });
      }
      res.status(503).json({ ok: false, message: 'Could not manage administrators. Check that the administration migration has been applied.' });
    }
  };

  app.get(route, authenticate, requireOwner, respond(async () => {
    const result = await pool.query(
      `SELECT ${fields} FROM public.app_user WHERE ${manageable} ORDER BY lower(username)`, [reserved],
    );
    return { admins: result.rows };
  }));

  app.post(route, authenticate, requireOwner, respond(async ({ body }) => {
    const username = String(body?.username ?? '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_.-]{3,39}$/.test(username) || reserved.includes(username)) {
      throw invalid('Enter a username of 4 to 40 letters, digits, dots, underscores, or hyphens, starting with a letter.');
    }
    const { displayName, email, password, active } = readProfile(body, true);
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO public.app_user
        (username, display_name, email, "passwordHash", role, is_active, first_login, must_change_password)
       SELECT $1, $2, $3, $4, 'admin', $5, TRUE, TRUE
       WHERE NOT EXISTS (
         SELECT 1 FROM public.app_user WHERE lower(trim(username)) = ANY($6::text[])
           OR lower(trim(email)) = ANY($6::text[]) OR lower(trim(employee_id)) = ANY($6::text[])
       )
       RETURNING ${fields}`,
      [username, displayName, email, hash, active, [username, email]],
    );
    if (!result.rowCount) throw invalid('That username or email is already registered.', 409);
    return { admin: result.rows[0] };
  }));

  app.patch(route + '/:username', authenticate, requireOwner, respond(async ({ params, body }) => {
    const { displayName, email, password, active } = readProfile(body, false);
    const hash = password ? await bcrypt.hash(password, 12) : null;
    const result = await pool.query(
      `UPDATE public.app_user AS account
       SET display_name=$3, email=$4, is_active=$5, updated_at=now(),
           "passwordHash"=COALESCE($6, account."passwordHash"),
           first_login=CASE WHEN $6 IS NULL THEN first_login ELSE TRUE END,
           must_change_password=CASE WHEN $6 IS NULL THEN must_change_password ELSE TRUE END,
           password_changed_at=CASE WHEN $6 IS NULL THEN password_changed_at ELSE now() END,
           admin_session_version=admin_session_version + CASE WHEN $6 IS NOT NULL OR is_active<>$5 THEN 1 ELSE 0 END
       WHERE ${manageable} AND username=$2 AND NOT EXISTS (
         SELECT 1 FROM public.app_user AS other WHERE other.username<>account.username
           AND (lower(trim(other.username))=$4 OR lower(trim(other.email))=$4 OR lower(trim(other.employee_id))=$4)
       )
       RETURNING ${fields}`,
      [reserved, params.username, displayName, email, active, hash],
    );
    if (!result.rowCount) throw invalid('The account is protected, missing, or the email is already registered.', 409);
    return { admin: result.rows[0] };
  }));

  app.patch(route + '/:username/scope', authenticate, requireOwner, respond(async ({ params, body }) => {
    const scope = body?.scope;
    if (scope !== null &&
        (!scope || !Array.isArray(scope.permissions) || !scope.permissions.length ||
         scope.permissions.some(permission => !operations.includes(permission)) ||
         !(scope.branch_ids === null || (Array.isArray(scope.branch_ids) &&
           scope.branch_ids.length && scope.branch_ids.every(id => typeof id === 'string' && id.length <= 120))))) {
      throw invalid('Select at least one operation and choose the branches it applies to.');
    }
    if (scope?.branch_ids) {
      const ids = [...new Set(scope.branch_ids)];
      const matched = await pool.query('SELECT id FROM public.branches WHERE id=ANY($1::text[])', [ids]);
      if (matched.rowCount !== ids.length) throw invalid('One or more branches no longer exist.');
    }
    const result = await pool.query(
      `UPDATE public.app_user SET admin_scope=$3::jsonb,admin_session_version=admin_session_version+1
       WHERE ${manageable} AND username=$2`, [reserved, params.username, scope === null ? null : JSON.stringify(scope)],
    );
    if (!result.rowCount) throw invalid('Administrator account not found.', 404);
  }));

  app.patch(route + '/:username/delegations', authenticate, requireOwner, respond(async ({ params, body }) => {
    const values = body?.delegations;
    if (!Array.isArray(values) || values.some(value => !delegations.includes(value))) {
      throw invalid('Choose valid configuration permissions.');
    }
    const result = await pool.query(
      `UPDATE public.app_user SET admin_delegations=$3::text[],admin_session_version=admin_session_version+1
       WHERE ${manageable} AND username=$2`, [reserved, params.username, [...new Set(values)]],
    );
    if (!result.rowCount) throw invalid('Administrator account not found.', 404);
  }));

  app.post(route + '/:username/revoke', authenticate, requireOwner, respond(async ({ params }) => {
    const result = await pool.query(
      `UPDATE public.app_user SET admin_session_version=admin_session_version+1
       WHERE ${manageable} AND username=$2`,
      [reserved, params.username],
    );
    if (!result.rowCount) throw invalid('Administrator account not found.', 404);
  }));
}
