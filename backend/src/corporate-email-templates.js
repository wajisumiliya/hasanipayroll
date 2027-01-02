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
// Reuse the exact existing Hasani Books artwork, optimized for the web login.
const logo = 'https://hasanihub.onrender.com/payroll/assets/assets/hasani_books_logo_card.jpg';
const signature = 'Hasani Payroll Management';
const disclaimer = 'This is an automated notification. Please do not reply.';

// Keep externally delivered fields limited to the verified recipient's identity
// and the validated payroll event period. Never render arbitrary event bodies.
const cleanField = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,160) : '';
function monthLabel(value) {
  const match=typeof value==='string'&&/^(\d{4})-(0[1-9]|1[0-2])-01$/.exec(value);
  if(!match) return '';
  return new Intl.DateTimeFormat('en-MY',{month:'long',year:'numeric',timeZone:'UTC'})
    .format(new Date(value+'T00:00:00Z'));
}
function identityDetails(category, employee, sourceMonth) {
  const isEmployee=employeeCategories.includes(category);
  if(!isEmployee) return {greeting:'Dear Payroll Administrator,',details:[]};
  const name=cleanField(employee?.name);
  const details=[];
  const id=cleanField(employee?.employee_id);
  const branch=cleanField(employee?.branch_name)||cleanField(employee?.branch_id);
  const period=['payslip','payroll_amendment'].includes(category)?monthLabel(sourceMonth):'';
  if(id) details.push({label:'Employee ID',value:id});
  if(branch) details.push({label:'Branch',value:branch});
  if(period) details.push({label:'Payroll period',value:period});
  return {greeting:'Dear '+(name||'employee')+',',details};
}
function detailTable(details) {
  if(!details.length) return '';
  return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f5f7fb" style="border:1px solid #e3e8f0;border-radius:6px;margin:0 0 20px">' +
    details.map(({label,value})=>'<tr><td style="padding:10px 14px;font-size:12px;color:#66758a;width:40%">'+escapeHtml(label)+'</td><td style="padding:10px 14px;font-size:14px;font-weight:bold;color:#14283f">'+escapeHtml(value)+'</td></tr>').join('')+'</table>';
}
function layout(title, body, extra = '', greeting = 'Hello,', details = []) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#eef2f7;font-family:Arial,Helvetica,sans-serif;color:#182b46">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eef2f7"><tr><td align="center" style="padding:28px 12px">' +
    '<!--[if mso]><table role="presentation" width="600" cellspacing="0" cellpadding="0"><tr><td><![endif]-->' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:600px;border:1px solid #dce3ed;border-radius:12px">' +
    '<tr><td style="height:5px;background:#29358b;font-size:0;line-height:0">&nbsp;</td></tr>' +
    '<tr><td style="padding:26px 28px 22px;border-bottom:1px solid #e3e8f0">' +
    '<img src="'+logo+'" alt="Hasani Books" width="220" style="display:block;width:220px;max-width:100%;height:auto;border:0">' +
    '<div style="color:#29358b;font-size:12px;font-weight:bold;letter-spacing:0.6px;margin-top:16px">HASANI GROUP</div>' +
    '<div style="color:#66758a;font-size:13px;margin-top:5px">Payroll &amp; Workforce Management</div></td></tr>' +
    '<tr><td style="padding:28px 28px 30px;line-height:1.6">' +
    '<h1 style="font-size:25px;line-height:1.25;margin:0 0 20px;color:#14283f">'+escapeHtml(title)+'</h1>' +
    '<p style="margin:0 0 10px;font-size:15px">'+escapeHtml(greeting)+'</p>' +
    '<p style="margin:0 0 20px;color:#42536b;font-size:15px">'+escapeHtml(body)+'</p>'+detailTable(details)+extra+
    '<p style="margin:26px 0 0;font-size:14px;color:#42536b">Regards,<br><strong style="color:#14283f">'+signature+'</strong></p></td></tr>' +
    '<tr><td bgcolor="#f5f7fb" style="border-top:1px solid #e3e8f0;padding:19px 28px;font-size:12px;line-height:1.5;color:#5d6e85">' +
    '<strong style="color:#29358b">Private &amp; confidential</strong><br>'+disclaimer+'</td></tr>' +
    '</table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';
}
export function renderCorporateEmail(category,{employee=null,sourceMonth=null}={}) {
  const tuple = category === 'test'
    ? ['Hasani Payroll email connectivity test','This is a test notification. No employee or payroll data is included.']
    : categoryTemplates[category];
  if (!tuple || category === 'password_reset') throw new Error('Unsupported queued email category');
  const [subject, body] = tuple;
  const {greeting,details}=identityDetails(category,employee,sourceMonth);
  const showPortal = category !== 'test';
  const extra = showPortal ?
    '<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#29358b" style="border-radius:6px">' +
      '<a href="'+portal+'" style="display:inline-block;border:1px solid #29358b;border-radius:6px;padding:13px 22px;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold">Open payroll portal &#8594;</a></td></tr></table>' +
      '<p style="margin:12px 0 0;font-size:12px;color:#66758a">Sign in securely to review your information.</p>' : '';
  return { subject, text: greeting+'\n\n'+body+(details.length?'\n\n'+details.map(d=>d.label+': '+d.value).join('\n'):'')+(showPortal?'\n\n'+portal:'')+'\n\n'+signature+'\n'+disclaimer,
    html: layout(subject,body,extra,greeting,details), preview:{body,showPortal,greeting,details} };
}
export function renderCorporateOtp(otp, expiresMinutes) {
  if (!/^\d{6}$/.test(String(otp)) || !Number.isInteger(expiresMinutes) || expiresMinutes < 1 || expiresMinutes > 60) throw new Error('Invalid verification code');
  const subject = categoryTemplates.password_reset[0];
  const body = 'Your requested verification code expires in '+expiresMinutes+' minutes. If you did not request it, ignore this message.';
  return { subject, text: 'Verification code: '+otp+'\n'+body,
    html: layout(subject,body,'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eef2f7"><tr><td align="center" style="padding:20px;color:#29358b;font-size:30px;letter-spacing:5px;font-weight:bold">'+escapeHtml(otp)+'</td></tr></table>') };
}

export function renderSecureDocumentEmail(kind,{employee,period,passwordType}) {
  if(!['payslip','ea'].includes(kind)||!['ic','passport'].includes(passwordType)) throw new Error('Invalid secure document type');
  const label=kind==='payslip'?monthLabel(period+'-01'):/^\d{4}$/.test(period)?period:'';
  if(!label) throw new Error('Invalid secure document period');
  const subject=kind==='payslip'?'Your '+label+' Payslip':'Your '+label+' EA Form';
  const greeting='Dear '+(cleanField(employee?.name)||'employee')+',';
  const body='Your '+(kind==='payslip'?'monthly payslip':'annual EA form')+' has been published. Your confidential password-protected PDF is attached.';
  const instruction=passwordType==='ic'
    ?'Open the PDF using your registered IC number (12 digits, without spaces or hyphens).'
    :'Open the PDF using your registered passport number, in uppercase, without spaces or hyphens.';
  const extra='<p style="background:#eef2f7;padding:16px;border-radius:6px"><strong>How to open your document</strong><br>'+escapeHtml(instruction)+'</p>';
  return {subject,text:greeting+'\n\n'+body+'\n\n'+instruction+'\n\n'+signature+'\n'+disclaimer,
    html:layout(subject,body,extra,greeting)};
}
