// One parameterised data query instead of schema introspection + separate reads.
export function installEmployeeEditorApi(app,{authenticate,pool}) {
  app.get('/api/admin/employees/:employeeId/edit-data',authenticate,async(req,res)=>{
    const scope=req.auth?.app_metadata?.staff_scope;
    if(String(req.user?.role??'').toUpperCase()!=='ADMIN'||req.auth?.app_metadata?.is_reviewer||['attendance','requests'].includes(scope))
      return res.status(403).json({ok:false,message:'Administrator access required.'});
    const id=String(req.params.employeeId??'').trim().toUpperCase();
    if(!/^[A-Z0-9._-]{1,100}$/.test(id))return res.status(400).json({ok:false,message:'Invalid employee ID.'});
    try {
      const result=await pool.query(`SELECT to_jsonb(e) AS employee, to_jsonb(d) AS salary_defaults,
          app_private.closed_month_leave_balances(e.employee_id) AS leave_balances
        FROM public.employees e LEFT JOIN public.employee_salary_defaults d ON d.employee_id=e.employee_id
        WHERE UPPER(TRIM(e.employee_id))=$1 LIMIT 1`,[id]);
      const row=result.rows[0];
      if(!row)return res.status(404).json({ok:false,message:'Employee not found.'});
      const foreign=String(row.employee.address??'').toUpperCase().includes('FRN');
      if((scope==='local'&&foreign)||(scope==='foreign'&&!foreign))return res.status(403).json({ok:false,message:'Employee outside your staff scope.'});
      const suggestedBirthday = foreign || row.employee.birthday
        ? null
        : suggestBirthdayFromIc(row.employee.new_ic_no, row.employee.joining_date);
      return res.json({ok:true,employee:row.employee,salary_defaults:row.salary_defaults??{},
        leave_balances:row.leave_balances??{},suggested_birthday:suggestedBirthday});
    } catch(error) {
      console.error('EMPLOYEE EDIT DATA ERROR:',error.message);
      return res.status(503).json({ok:false,message:'Unable to load employee edit data. Please retry.'});
    }
  });
}

function branchDateScope(req) {
  if (String(req.user?.role ?? '').toLowerCase() !== 'branch' ||
      req.auth?.app_metadata?.is_reviewer) return null;
  const branch = String(req.user.branch_id ?? req.user.branchId ?? '').trim();
  if (!branch) return null;
  const foreign = req.auth?.app_metadata?.is_frn === true ||
    [branch, req.user.username].some(value => String(value ?? '').trim().toUpperCase().endsWith('FRN'));
  return [branch, foreign];
}

const branchDateFilter = `
  public.normalized_branch_key(e.branch_id) = public.normalized_branch_key($1)
  AND public.normalized_branch_key($1) <> ''
  AND (coalesce(e.address, '') ILIKE '%FRN%') = $2::boolean
`;

function malaysiaDate() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function validEmployeeDate(value, latest = malaysiaDate()) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= latest;
}

export function suggestBirthdayFromIc(ic, joiningDate, today = malaysiaDate()) {
  const digits = String(ic ?? '').trim().replace(/[\s-]/g, '');
  if (!/^\d{12}$/.test(digits)) return null;
  const latest = validEmployeeDate(joiningDate, today) ? joiningDate : today;
  const year = Number(digits.slice(0, 2));
  const month = digits.slice(2, 4);
  const day = digits.slice(4, 6);
  const century = Math.floor(Number(latest.slice(0, 4)) / 100) * 100;
  for (const fullYear of [century + year, century + year - 100]) {
    if (fullYear >= 1900) {
      const candidate = `${fullYear}-${month}-${day}`;
      if (validEmployeeDate(candidate, latest)) return candidate;
    }
  }
  return null;
}

export function installBranchEmployeeDatesApi(app, {authenticate, pool}) {
  app.get('/api/branch/employee-dates', authenticate, async (req, res) => {
    const scope = branchDateScope(req);
    if (!scope) return res.status(403).json({ok:false,message:'Branch access required.'});
    try {
      const result = await pool.query(`
        SELECT e.employee_id,e.name,e.joining_date::text,e.birthday::text,
          CASE WHEN NOT $2::boolean AND e.birthday IS NULL THEN e.new_ic_no END AS ic
        FROM public.employees e WHERE ${branchDateFilter}
          AND (e.joining_date IS NULL OR e.birthday IS NULL)
        ORDER BY e.employee_id
      `, scope);
      res.set('Cache-Control', 'no-store');
      const employees = result.rows.map(({ic, ...employee}) => ({
        ...employee,
        suggested_birthday: suggestBirthdayFromIc(ic, employee.joining_date),
      }));
      return res.json({ok:true,employees});
    } catch (error) {
      console.error('BRANCH EMPLOYEE DATES READ ERROR:', error.code || 'query_error');
      return res.status(503).json({ok:false,message:'Unable to load missing dates.'});
    }
  });

  app.patch('/api/branch/employee-dates/:employeeId', authenticate, async (req, res) => {
    const scope = branchDateScope(req);
    if (!scope) return res.status(403).json({ok:false,message:'Branch access required.'});
    const id = String(req.params.employeeId ?? '').trim();
    const input = req.body;
    const keys = input && typeof input === 'object' ? Object.keys(input) : [];
    if (!/^[a-z0-9._-]{1,100}$/i.test(id) || !keys.length ||
        keys.some(key => !['joining_date','birthday'].includes(key) || !validEmployeeDate(input[key]))) {
      return res.status(400).json({ok:false,message:'Enter a valid joining date or birthday.'});
    }
    try {
      const result = await pool.query(`
        UPDATE public.employees e
        SET joining_date = coalesce(e.joining_date, $4::date),
            birthday = coalesce(e.birthday, $5::date)
        WHERE ${branchDateFilter} AND e.employee_id = $3
          AND ($4::date IS NULL OR e.joining_date IS NULL)
          AND ($5::date IS NULL OR e.birthday IS NULL)
        RETURNING e.employee_id,e.name,e.joining_date,e.birthday
      `, [...scope,id,input.joining_date ?? null,input.birthday ?? null]);
      if (!result.rowCount) {
        return res.status(409).json({ok:false,message:'The employee is unavailable or the dates were already filled. Reopen Missing employee dates.'});
      }
      return res.json({ok:true,employee:result.rows[0]});
    } catch (error) {
      console.error('BRANCH EMPLOYEE DATES UPDATE ERROR:', error.code || 'query_error');
      return res.status(503).json({ok:false,message:'Unable to save employee dates.'});
    }
  });
}
