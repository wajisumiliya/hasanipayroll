import {firebaseConfigurationStatus} from './notification-status.js';
import { pushNotifications } from './push-sender.js';
export { pushNotifications } from './push-sender.js';
import { DataApiError } from './data-api.js';
function admin(req) {
  if (String(req.user.role).toLowerCase() !== 'admin' || req.auth?.app_metadata?.is_reviewer || ['attendance','requests'].includes(req.auth?.app_metadata?.staff_scope)) throw new DataApiError('Administrator access required',403);
}
function fail(res,error) {
  res.status(error.status || 503).json({ok:false,message:error instanceof DataApiError ? error.message : 'Unable to send notification.'});
}
export function installNotificationApi(app,{pool,authenticate,env=process.env,sendTestPush=pushNotifications}) {
  app.get('/api/notifications/status',authenticate,async(req,res)=>{
    try {
      admin(req);
      const employeeId=String(req.query.employee_id||'').trim();
      if (!employeeId || employeeId.length>100) throw new DataApiError('Select an employee',400);
      const employee=await pool.query('SELECT employee_id FROM public.employees WHERE employee_id=$1',[employeeId]);
      if (!employee.rows.length) throw new DataApiError('Employee not found',404);
      const [devices,recent,payroll,trigger]=await Promise.all([
        pool.query('SELECT platform,count(*)::int AS count FROM public.notification_devices WHERE employee_id=$1 GROUP BY platform',[employeeId]),
        pool.query(`SELECT to_char(payroll_month,'YYYY-MM') AS payroll_month,attempts,last_status,last_error_codes,
          available_at,completed_at FROM app_private.payslip_notice_delivery
          WHERE employee_id=$1 AND notice_kind='payslip' ORDER BY payroll_month DESC LIMIT 6`,[employeeId]),
        pool.query(`SELECT to_char(p.period,'YYYY-MM') AS payroll_month,p.is_published,p.release_at,
          (p.is_published AND (p.release_at IS NULL OR p.release_at<=now())) AS available,
          EXISTS(SELECT 1 FROM public.app_notifications n WHERE n.employee_id=p.employee_id
            AND n.audience='employee' AND n.notification_type='payslip'
            AND (n.body=format('Your %s payslip is ready to view.',to_char(p.period,'FMMonth YYYY'))
              OR EXISTS (SELECT 1 FROM app_private.payslip_notice_delivery d
                WHERE d.notification_id=n.id
                  AND d.payroll_month=date_trunc('month',p.period::timestamp)::date))) AS inbox_saved,
          EXISTS(SELECT 1 FROM app_private.payslip_notice_delivery d WHERE d.employee_id=p.employee_id AND d.notice_kind='payslip'
            AND d.payroll_month=date_trunc('month',p.period::timestamp)::date) AS push_queued
          FROM public.payroll p WHERE p.employee_id=$1 ORDER BY p.period DESC LIMIT 6`,[employeeId]),
        pool.query(`SELECT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.payroll'::regclass
          AND tgname='payslip_published_notice' AND tgenabled IN ('O','A') AND NOT tgisinternal) AS ready`),
      ]);
      const counts={total:0,android:0,web:0};
      for (const row of devices.rows) {
        counts.total+=Number(row.count);
        if (row.platform==='android' || row.platform==='web') counts[row.platform]+=Number(row.count);
      }
      res.json({ok:true,employee_id:employeeId,firebase:firebaseConfigurationStatus(env),
        publication_notifications_ready:trigger.rows[0]?.ready===true,
        devices:counts,recent:recent.rows,payroll:payroll.rows});
    } catch(error) { fail(res,error); }
  });
  app.get('/api/notifications/celebration-delivery', authenticate, async (req, res) => {
    try {
      admin(req);
      const month = String(req.query.month || '');
      if (!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new DataApiError('Choose a valid celebration month', 400);
      }
      const result = await pool.query(`
        SELECT d.employee_id, e.name, d.occasion,
          to_char(d.celebration_date,'YYYY-MM-DD') AS celebration_date,
          d.status, d.accepted_devices, d.attempted_devices, d.attempted_at,
          r.read_at
        FROM app_private.celebration_delivery d
        LEFT JOIN public.employees e ON e.employee_id = d.employee_id
        LEFT JOIN public.notification_reads r ON r.notification_id::text = d.notification_id
          AND r.employee_id = d.employee_id
        WHERE d.celebration_date >= $1::date
          AND d.celebration_date < $1::date + interval '1 month'
        ORDER BY d.celebration_date DESC, e.name, d.employee_id, d.occasion
      `, [`${month}-01`]);
      res.set('Cache-Control', 'no-store');
      res.json({ok: true, rows: result.rows});
    } catch (error) {
      res.status(error.status || 503).json({ok: false, message: error instanceof DataApiError
        ? error.message : 'Unable to load celebration delivery report.'});
    }
  });
  app.get('/api/notifications/payslip-delivery', authenticate, async (req, res) => {
    try {
      admin(req);
      const month = String(req.query.month || '');
      const branchId = String(req.query.branch_id || '').trim().toUpperCase();
      if (!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month) || branchId.length > 100) {
        throw new DataApiError('Choose a valid payroll month and branch', 400);
      }
      const result = await pool.query(`
        WITH released AS (
          SELECT DISTINCT p.employee_id, e.name,
            upper(coalesce(nullif(trim(e.payroll_branch_id::text), ''),
              trim(e.branch_id::text), '')) AS branch_id
          FROM public.payroll p
          JOIN public.employees e ON e.employee_id = p.employee_id
          WHERE p.period >= $1::date AND p.period < $1::date + interval '1 month'
            AND p.is_published AND (p.release_at IS NULL OR p.release_at <= now())
        ), delivery AS (
          SELECT r.*, coalesce(b.name, r.branch_id) AS branch_name, notice.kind AS notice_kind,
            coalesce(d.attempts, 0) AS attempts,
            coalesce(d.last_error_codes, ARRAY[]::text[]) AS error_codes,
            device.mobile_devices,
            CASE
              WHEN d.last_status = 'partial' THEN 'partial'
              WHEN device.mobile_devices = 0 THEN 'no_mobile_device'
              WHEN d.last_status = 'sent' THEN 'accepted'
              WHEN d.notification_id IS NULL THEN 'not_queued'
              ELSE coalesce(d.last_status, 'queued')
            END AS status
          FROM released r
          LEFT JOIN public.branches b ON upper(trim(b.id::text)) = r.branch_id
          CROSS JOIN (VALUES ('payslip'), ('increment')) AS notice(kind)
          LEFT JOIN app_private.payslip_notice_delivery d
            ON d.employee_id = r.employee_id AND d.payroll_month = $1::date
            AND d.notice_kind = notice.kind
          CROSS JOIN LATERAL (
            SELECT count(*)::int AS mobile_devices FROM public.notification_devices n
              WHERE n.employee_id = r.employee_id AND n.platform IN ('android', 'ios')
          ) device
          WHERE ($2 = '' OR r.branch_id = $2)
            AND (notice.kind = 'payslip' OR d.notification_id IS NOT NULL)
        )
        SELECT * FROM delivery WHERE status <> 'accepted'
        ORDER BY branch_name, employee_id, notice_kind DESC
      `, [`${month}-01`, branchId]);
      res.set?.('Cache-Control', 'no-store');
      res.json({ok: true, month, rows: result.rows});
    } catch (error) { fail(res, error); }
  });
  app.post('/api/notifications/payslip-test', authenticate, async (req, res) => {
    try {
      admin(req);
      const input = req.body || {};
      const title = typeof input.title === 'string' ? input.title.trim() : '';
      const body = typeof input.body === 'string' ? input.body.trim() : '';
      if (!title || title.length > 80 || !body || body.length > 240 ||
          !['payslip', 'increment', 'vacation'].includes(input.type)) {
        throw new DataApiError('Invalid test notification', 400);
      }
      const recipient = 'HED2073';
      const result = await sendTestPush(pool, {
        title: `[TEST] ${title}`,
        body,
        type: input.type,
        audience: 'employee',
        branchId: null,
        employeeIds: [recipient],
      });
      res.json({ok: true, employee_id: recipient, ...result});
    } catch (error) { fail(res, error); }
  });

  app.post('/api/notifications/send',authenticate,async(req,res)=>{
    try {
      admin(req);
      const input=req.body||{},title=String(input.title||'').trim(),body=String(input.body||'').trim();
      const audience=String(input.audience||'all'),type=String(input.type||'information').slice(0,64);
      const employeeIds=[...new Set((Array.isArray(input.employee_ids)?input.employee_ids:[input.employee_id]).map(v=>String(v||'').trim()).filter(Boolean))];
      const branchId=String(input.branch_id||'').trim()||null;
      if (!title||title.length>160||!body||body.length>2000||!['all','branch','employee'].includes(audience)||employeeIds.length>500||(audience==='employee'&&!employeeIds.length)||(audience==='branch'&&!branchId)) throw new DataApiError('Invalid notification');
      const notifications=(audience==='employee'?employeeIds:[null]).map(employee_id=>({title,body,notification_type:type,audience,branch_id:branchId,employee_id}));
      let newNotifications = notifications;
      if (type === 'payslip' && audience === 'employee') {
        // Older web builds still send a second request after publishing. The DB
        // already saved and queued that notice atomically; do not duplicate it.
        const inserted = await pool.query(`INSERT INTO public.app_notifications(title,body,notification_type,audience,branch_id,employee_id)
          SELECT title,body,notification_type,audience,branch_id,employee_id
          FROM jsonb_to_recordset($1::jsonb) AS n(title text,body text,notification_type text,audience text,branch_id text,employee_id text)
          WHERE NOT EXISTS (SELECT 1 FROM public.app_notifications prior
            WHERE prior.notification_type='payslip' AND prior.audience='employee'
              AND prior.employee_id=n.employee_id AND prior.body=n.body)
          RETURNING employee_id`,[JSON.stringify(notifications)]);
        newNotifications = inserted.rows;
        if (!newNotifications.length) {
          return res.json({ok:true,inbox:0,sent:0,pushStatus:'already_saved',pushErrors:[]});
        }
      } else {
        await pool.query(`INSERT INTO public.app_notifications(title,body,notification_type,audience,branch_id,employee_id)
          SELECT title,body,notification_type,audience,branch_id,employee_id FROM jsonb_to_recordset($1::jsonb) AS n(title text,body text,notification_type text,audience text,branch_id text,employee_id text)`,[JSON.stringify(notifications)]);
      }
      let push={sent:0,pushConfigured:false,pushStatus:'unavailable',pushErrors:[]};
      try { push=await pushNotifications(pool,{title,body,audience,type,branchId,employeeIds:audience==='employee'?newNotifications.map(n=>n.employee_id):employeeIds,taxYear:String(input.tax_year||'')}); }
      catch { console.error('Push delivery unavailable; notification saved to inbox.'); }
      if (push.pushStatus !== 'sent') console.warn('Notification push status:', push.pushStatus, push.pushErrors?.join(',') || '');
      res.json({ok:true,inbox:newNotifications.length,...push});
    } catch(error) {fail(res,error);}
  });
}
