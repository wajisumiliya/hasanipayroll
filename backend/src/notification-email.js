import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createMailTransporter } from './mail-transport.js';

const privateTypes = new Set(['payslip', 'increment', 'ea_form', 'tax']);
const emailAddress = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/u;

export function notificationEmailConfig(env = process.env, createTransport = createMailTransporter) {
  const transport = createTransport(env);
  const mailbox = transport.options.auth.user;
  const from = (env.NOTIFICATION_EMAIL_FROM || env.SMTP_FROM || '').trim()
    || {name: 'Hb Payroll', address: mailbox};
  return {transport, from, mailbox};
}

export async function sendNotificationEmail(config, row) {
  const address = row.email?.trim();
  if (!address || !emailAddress.test(address)) return 'no_email';
  const payrollNotice = privateTypes.has(row.notification_type?.toLowerCase());
  // Keep payroll details inside the authenticated portal.
  const subject = payrollNotice ? 'New notification from Hb Payroll' :
    String(row.title).replace(/[\r\n]+/g, ' ');
  const text = payrollNotice ? 'Sign in to Hb Payroll to view your new notification.' : row.body;
  const id = createHash('sha256')
    .update(JSON.stringify([row.notification_id, row.employee_id])).digest('hex');
  const domain = config.mailbox.split('@').at(-1);
  try {
    const result = await config.transport.sendMail({
      from: config.from,
      to: address,
      subject,
      text,
      messageId: `<hb-notice-${id}@${domain}>`,
    });
    return result.accepted?.length ? 'accepted' : 'rejected';
  } catch (error) {
    // A permanent rejection for this recipient should not delay the queue.
    if (error.command === 'RCPT TO' && error.responseCode >= 500) return 'rejected';
    return 'retry';
  }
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
    // Cap retries for temporary SMTP errors.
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
  let config;
  try { config = notificationEmailConfig(); }
  catch {
    console.warn('Notification email requires SMTP mailbox credentials.');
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
