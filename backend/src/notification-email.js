import { setTimeout as delay } from 'node:timers/promises';

const privateTypes = new Set(['payslip', 'increment', 'ea_form', 'tax']);
const emailAddress = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/u;

export function notificationEmailConfig(env = process.env) {
  const key = (env.RESEND_API_KEY || '').trim();
  const from = (env.NOTIFICATION_EMAIL_FROM || env.RESEND_FROM || '').trim();
  return key && from ? {key, from} : null;
}

export async function sendNotificationEmail(config, row, request = fetch) {
  const address = row.email?.trim();
  if (!address || !emailAddress.test(address)) return 'no_email';
  const payrollNotice = privateTypes.has(row.notification_type?.toLowerCase());
  // Keep payroll details inside the authenticated portal.
  const subject = payrollNotice ? 'New notification from Hb Payroll' :
    String(row.title).replace(/[\r\n]+/g, ' ');
  const text = payrollNotice ? 'Sign in to Hb Payroll to view your new notification.' : row.body;
  const response = await request('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `hb-notice/${row.notification_id}/${row.employee_id}`,
    },
    body: JSON.stringify({from: config.from, to: [address], subject, text}),
    signal: AbortSignal.timeout(10000),
  });
  if (response.ok) return 'accepted';
  if ([400, 422].includes(response.status)) return 'rejected';
  return 'retry';
}

export async function drainNotificationEmails(pool, config, {
  limit = 100, send = sendNotificationEmail,
} = {}) {
  if (!config) return 0;
  let handled = 0;
  while (handled < limit) {
    const claimed = await pool.query(`
      WITH candidate AS (
        SELECT notification_id, employee_id
        FROM app_private.notification_email_delivery
        WHERE completed_at IS NULL AND available_at <= now()
          AND (claimed_until IS NULL OR claimed_until <= now())
        ORDER BY available_at, notification_id, employee_id
        FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE app_private.notification_email_delivery d
      SET claim_token = gen_random_uuid(), claimed_until = now() + interval '5 minutes',
          attempts = d.attempts + 1
      FROM candidate c
      JOIN public.app_notifications n ON n.id = c.notification_id
      LEFT JOIN public.employees e ON e.employee_id = c.employee_id
        AND (n.audience = 'employee' OR (e.is_active
          AND (n.audience = 'all' OR e.branch_id::text = n.branch_id)))
      WHERE d.notification_id = c.notification_id AND d.employee_id = c.employee_id
      RETURNING d.notification_id, d.employee_id, d.claim_token, d.attempts,
                e.email, n.title, n.body, n.notification_type
    `);
    const row = claimed.rows[0];
    if (!row) break;
    let status;
    try { status = await send(config, row); }
    catch { status = 'retry'; }
    // Finish retries well within Resend's 24-hour idempotency window.
    if (status === 'retry' && row.attempts >= 8) status = 'failed';
    await pool.query(`
      UPDATE app_private.notification_email_delivery
      SET status = $4, completed_at = CASE WHEN $4 = 'retry' THEN NULL ELSE now() END,
          available_at = now() + make_interval(secs => LEAST(3600, 60 * power(2, attempts))::int),
          claim_token = NULL, claimed_until = NULL
      WHERE notification_id = $1 AND employee_id = $2 AND claim_token = $3
    `, [row.notification_id, row.employee_id, row.claim_token, status]);
    handled++;
  }
  return handled;
}

export function startNotificationEmailWorker(pool) {
  const config = notificationEmailConfig();
  if (!config) {
    console.warn('Notification email requires RESEND_API_KEY and a verified sender address.');
    return;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await drainNotificationEmails(pool, config, {
        send: async (settings, row) => {
          try { return await sendNotificationEmail(settings, row); }
          finally { await delay(550); }
        },
      });
    }
    catch { console.error('Notification email queue processing failed.'); }
    finally { running = false; }
  };
  void tick();
  setInterval(tick, 60000).unref();
}
