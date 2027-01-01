// EA generation creates private drafts; only explicit publish writes the employee-visible table.
const role = req => String(req.user?.role ?? '').toUpperCase();
const fullAdmin = req => role(req) === 'ADMIN' &&
  req.user?.admin_scope == null && req.auth?.app_metadata?.staff_scope == null &&
  !req.auth?.app_metadata?.is_reviewer;
const validYear = year => Number.isInteger(year) && year >= 2000 && year <= 2100;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reject = (status, message) => { throw Object.assign(new Error(message), { status }); };

async function transaction(pool, year, action) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('hasani-ea:' || $1::text))", [year]);
    const result = await action(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export function installEaFormsApi(app, { pool, authenticate }) {
  const run = handler => async (req, res) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      res.json({ ok: true, ...await handler(req) });
    } catch (error) {
      console.error('EA FORMS ERROR:', error.code || 'ea_request');
      res.status(error.status || 503).json({
        ok: false, message: error.status ? error.message : 'Unable to complete EA form request.',
      });
    }
  };

  app.get('/api/ea-forms', authenticate, run(async req => {
    const year = Number(req.query.year);
    if (!validYear(year)) reject(400, 'Invalid tax year.');
    if (role(req) === 'EMPLOYEE') {
      const id = String(req.user.employeeId ?? req.user.employee_id ?? '').trim().toUpperCase();
      if (!id) reject(403, 'Employee scope missing.');
      const result = await pool.query(
        `SELECT to_jsonb(f) || '{"publication_status":"published"}'::jsonb AS data
         FROM public.employee_ea_forms f WHERE tax_year=$1
         AND UPPER(TRIM(employee_id))=$2 ORDER BY employee_id`, [year, id]);
      return { forms: result.rows.map(row => row.data) };
    }
    if (!fullAdmin(req)) reject(403, 'Full payroll administrator access required.');
    const result = await pool.query(
      `SELECT data FROM (
         SELECT employee_id, 1 AS sort, to_jsonb(f) || '{"publication_status":"published"}'::jsonb AS data
         FROM public.employee_ea_forms f WHERE tax_year=$1
         UNION ALL
         SELECT employee_id, 0 AS sort, to_jsonb(d) || '{"publication_status":"draft"}'::jsonb AS data
         FROM app_private.employee_ea_form_drafts d WHERE tax_year=$1
       ) records ORDER BY employee_id, sort`, [year]);
    return { forms: result.rows.map(row => row.data) };
  }));

  app.post('/api/ea-forms/generate-drafts', authenticate, run(async req => {
    if (!fullAdmin(req)) reject(403, 'Full payroll administrator access required.');
    const { tax_year: year, forms } = req.body ?? {};
    if (!validYear(year) || !Array.isArray(forms) || !forms.length || forms.length > 2000)
      reject(400, 'Invalid tax year or draft form batch.');
    const ids = new Set();
    const rows = forms.map(row => {
      const id = typeof row?.employee_id === 'string' ? row.employee_id.trim() : '';
      const form = row?.form_data;
      if (!id || id.length > 100 || ids.has(id.toUpperCase()) ||
          row.tax_year !== year || !form || typeof form !== 'object' || Array.isArray(form) ||
          form.tax_year !== year || String(form.employee_id ?? '').trim() !== id)
        reject(400, 'Invalid or duplicate employee draft.');
      ids.add(id.toUpperCase());
      return { employee_id: id, form_data: form };
    });
    const count = await transaction(pool, year, async client => {
      const result = await client.query(
        `INSERT INTO app_private.employee_ea_form_drafts
           (employee_id,tax_year,form_data,generated_by,generated_at,updated_at)
         SELECT employee_id,$1,form_data,$2,now(),now()
         FROM jsonb_to_recordset($3::jsonb) AS r(employee_id text,form_data jsonb)
         ON CONFLICT (employee_id,tax_year) DO UPDATE SET
           id=gen_random_uuid(),form_data=EXCLUDED.form_data,
           generated_by=EXCLUDED.generated_by,generated_at=EXCLUDED.generated_at,updated_at=now()
         RETURNING employee_id`, [year, String(req.user.username), JSON.stringify(rows)]);
      return result.rowCount;
    });
    return { count };
  }));

  app.post('/api/ea-forms/publish', authenticate, run(async req => {
    if (!fullAdmin(req)) reject(403, 'Full payroll administrator access required.');
    const { tax_year: year, draft_ids: ids } = req.body ?? {};
    if (!validYear(year) || !Array.isArray(ids) || !ids.length || ids.length > 2000 ||
        ids.some(id => typeof id !== 'string' || !uuid.test(id)) || new Set(ids).size !== ids.length)
      reject(400, 'Select valid EA drafts to publish.');
    const employeeIds = await transaction(pool, year, async client => {
      const result = await client.query(
        `WITH selected AS (
           DELETE FROM app_private.employee_ea_form_drafts
           WHERE tax_year=$1 AND id=ANY($2::uuid[])
           RETURNING employee_id,tax_year,form_data,generated_by,generated_at
         ), published AS (
           INSERT INTO public.employee_ea_forms
             (employee_id,tax_year,form_data,generated_by,generated_at,updated_at)
           SELECT employee_id,tax_year,form_data,generated_by,generated_at,now() FROM selected
           ON CONFLICT (employee_id,tax_year) DO UPDATE SET
             form_data=EXCLUDED.form_data,generated_by=EXCLUDED.generated_by,
             generated_at=EXCLUDED.generated_at,updated_at=now()
           RETURNING employee_id
         ) SELECT employee_id FROM published ORDER BY employee_id`, [year, ids]);
      if (result.rowCount !== ids.length)
        reject(409, 'Drafts changed since review. Refresh and review before publishing.');
      return result.rows.map(row => row.employee_id);
    });
    return { count: employeeIds.length, employee_ids: employeeIds };
  }));
}
