export const categoryTemplates = Object.freeze({
  payslip: ['Monthly payslip available', 'Your released salary statement is available in the employee portal.'],
  salary_payment: ['Salary payment notification', 'Payroll management has confirmed a salary payment. Please review your payroll record in the portal.'],
  late_attendance: ['Attendance review notice', 'Please review your attendance record in the employee portal.'],
  missing_punch: ['Attendance record requires review', 'Please review your attendance punches and contact your branch administrator if a correction is needed.'],
  excess_break: ['Break record review', 'Please review your break entitlement and attendance record in the employee portal.'],
  leave_approved: ['Leave application approved', 'An approved leave application is available for review in the employee portal.'],
  leave_rejected: ['Leave application update', 'A decision on your leave application is available in the employee portal.'],
  overtime_approved: ['Overtime application approved', 'An approved overtime application is available for review in the employee portal.'],
  employee_registration: ['Welcome to Hasani Group', 'Your employee account has been activated. Please sign in to the employee portal.'],
  password_reset: ['Hasani Payroll verification code', 'Use the verification code from your requested password recovery.'],
  payroll_amendment: ['Payroll notification', 'Please sign in to the employee portal to review a payroll update.'],
  management_report: ['Management report available', 'Please sign in to the authorized payroll workspace to review the report.'],
  device_offline: ['Attendance device alert', 'Please review the attendance device status in the authorized workspace.'],
  announcement: ['Hasani Group announcement', 'An official company announcement is available in the employee portal.'],
});
export const employeeCategories = Object.freeze(Object.keys(categoryTemplates).filter(
  key => !['password_reset','management_report','device_offline'].includes(key),
));
export const manualCategories = Object.freeze(employeeCategories.filter(key => key !== 'payslip'));
export const staffCategories = Object.freeze(['management_report','device_offline']);
const portal = 'https://www.hasanione.com/payroll/';
const escapeHtml = value => String(value).replace(/[&<>"']/g,
  char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function layout(title, body, extra = '') {
  return '<!doctype html><html lang="en"><body style="margin:0;background:#f0f3f7;font-family:Arial,sans-serif;color:#172b42">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px">' +
    '<table role="presentation" width="100%" style="max-width:600px;background:#ffffff;border:1px solid #dce3eb" cellspacing="0" cellpadding="0">' +
    '<tr><td style="background:#14283f;padding:28px;color:#ffffff"><div style="font-size:22px;font-weight:bold">HASANI GROUP</div>' +
    '<div style="font-size:12px;color:#e0c28b;margin-top:7px">PAYROLL &amp; WORKFORCE MANAGEMENT</div></td></tr>' +
    '<tr><td style="padding:28px;line-height:1.65"><h1 style="font-size:21px;margin:0 0 18px">'+escapeHtml(title)+'</h1>' +
    '<p>Dear recipient,</p><p>'+escapeHtml(body)+'</p>'+extra+
    '<p>Regards,<br><strong>Hasani Payroll Management</strong></p></td></tr>' +
    '<tr><td style="background:#eaf0f5;padding:18px;font-size:12px;color:#52657a">Private &amp; confidential. This is an automated notification. Please do not reply.</td></tr>' +
    '</table></td></tr></table></body></html>';
}
export function renderCorporateEmail(category) {
  const tuple = category === 'test'
    ? ['Hasani Payroll email connectivity test','This is a test notification. No employee or payroll data is included.']
    : categoryTemplates[category];
  if (!tuple || category === 'password_reset') throw new Error('Unsupported queued email category');
  const [subject, body] = tuple;
  const extra = category === 'test' ? '' :
    '<p><a href="'+portal+'" style="display:inline-block;padding:12px 20px;background:#14283f;color:#ffffff;text-decoration:none">Open Hasani Payroll</a></p>';
  return { subject, text: body+(category === 'test'?'':'\n\n'+portal)+'\n\nHasani Payroll Management\nThis is an automated notification. Please do not reply.',
    html: layout(subject,body,extra) };
}
export function renderCorporateOtp(otp, expiresMinutes) {
  if (!/^\d{6}$/.test(String(otp)) || !Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 60) throw new Error('Invalid verification code');
  const subject = categoryTemplates.password_reset[0];
  const body = 'Your requested verification code expires in '+expiresMinutes+' minutes. If you did not request it, ignore this message.';
  return { subject, text: 'Verification code: '+otp+'\n'+body,
    html: layout(subject,body,'<p style="font-size:28px;letter-spacing:6px;font-weight:bold">'+escapeHtml(otp)+'</p>') };
}
