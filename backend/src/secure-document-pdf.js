import PDFDocument from 'pdfkit';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const eaTemplate = fileURLToPath(new URL('../../assets/ea_form_template/page_4.png', import.meta.url));
const logo = fileURLToPath(new URL('../../assets/hasani_books_payslip_logo.jpeg', import.meta.url));
const clean = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
const identity = value => clean(value).replace(/[\s-]/g, '').toUpperCase();
const icPattern = /^\d{12}$/;
const passportPattern = /^[A-Z0-9]{5,20}$/;

// Use existing HR identity, not a password supplied by a client or a PDF draft.
// Legacy foreign staff often have a passport in new_ic_no. Reject ambiguity.
export function documentPassword(employee) {
  const ic = identity(employee?.new_ic_no ?? employee?.newIcNo);
  const passport = identity(employee?.passport_no ?? employee?.passportNo);
  const nationality = clean(employee?.nationality).toUpperCase();
  const address = clean(employee?.address).toUpperCase();
  const foreign = /(^|\W)(FRN|FOREIGN|FORGNER)(\W|$)/.test(address) ||
    ['FOREIGN', 'FRN', 'NON-MALAYSIAN'].includes(nationality);
  if (foreign) {
    const value = passport || ic;
    return passportPattern.test(value) ? { value, type: 'passport' } : null;
  }
  if (icPattern.test(ic)) return { value: ic, type: 'ic' };
  if (['MALAYSIAN','MALAYSIA','MY'].includes(nationality)) return null;
  if (passport && ic && passport !== ic) return null;
  const value = passport || ic;
  return passportPattern.test(value) ? { value, type: 'passport' } : null;
}

function optional(row, ...keys) {
  for (const key of keys) {
    const raw = row[key];
    if (raw == null || String(raw).trim() === '') continue;
    if (typeof raw !== 'number' && typeof raw !== 'string') throw new Error('INVALID_AMOUNT');
    const number = Number(String(raw).trim().replace(/,/g, '').replace(/^RM\s*/i, ''));
    if (!Number.isFinite(number)) throw new Error('INVALID_AMOUNT');
    return number;
  }
  return null;
}
const amount = (row, ...keys) => optional(row, ...keys) ?? 0;
const roundSen = value => Math.sign(value) * Math.round(Math.abs(value) * 100);
const roundFiveSen = value => {
  const cents = roundSen(value);
  return Math.sign(cents) * Math.floor((Math.abs(cents) + 2) / 5) * 5 / 100;
};
const money = value => value.toFixed(2);
const blankZero = value => value === 0 ? '' : money(value);

// Mirrors the existing SavedPayrollAmounts rules. Never writes/recalculates
// the database; stored monetary snapshots take precedence over components.
export function payslipAmounts(p) {
  const a = (...keys) => amount(p, ...keys);
  const unpaid = a('unpaid_deduction', 'unpaidDeduction', 'unpaid_leave', 'unpaidLeave', 'cuti_tanpa_gaji', 'cuti_tanpa_gaji_deduction');
  const recurring = Math.max(0, Math.min(Math.max(0, unpaid),
    Number(/Recurring salary deduction: (\d+\.\d{2})\./.exec(p.remarks ?? '')?.[1] ?? 0)));
  const income = [
    ['BASIC PAY', a('fw_salary', 'fwSalary') || a('basic_salary', 'basicSalary')],
    ['ELAUN KEDATANGAN', a('elaun_kedatangan', 'elaunKedatangan')],
    ['ELAUN PERKHIDMATAN', a('elaun_perkhidmatan', 'elaunPerkhidmatan', 'other_allowance', 'otherAllowance')],
    ['ELAUN KERAJINAN', a('elaun_kerajinan', 'elaunKerajinan')],
    ['ELAUN MAKANAN', a('elaun_makanan', 'elaunMakanan', 'food_allowance', 'foodAllowance')],
    ['OVERTIME', a('overtime')], ['CUTI UMUM', a('cuti_umum', 'cutiUmum')], ['BONUS', a('bonus')],
  ];
  const other = a('commission') + a('other_earnings', 'otherEarnings') +
    a('housing_allowance', 'housingAllowance') + a('travel_allowance', 'travelAllowance');
  if (other !== 0) income.push(['OTHER EARNINGS', other]);
  const deductions = [
    ['ADVANCE', a('advance', 'advance_deduction', 'advanceDeduction')],
    ['LOAN', a('loan_deduction', 'loanDeduction', 'loan')],
    ['UNPAID LEAVE / LATE', unpaid - recurring + a('late_deduction', 'lateDeduction')],
  ];
  if (recurring > 0) deductions.push(['MONTHLY SALARY DEDUCTION', recurring]);
  deductions.push(['EPF', a('epf_employee', 'epfEmployee')], ['SOCSO', a('socso_employee', 'socsoEmployee')],
    ['EIS', a('eis_employee', 'eisEmployee')], ['PCB', a('pcb')], ['ZAKAT', a('zakat')]);
  const miscellaneous = a('other_deduction', 'other_deductions', 'other_deduction_amount', 'otherDeductionAmount', 'otherDeduction');
  if (miscellaneous !== 0) deductions.push(['OTHER DEDUCTIONS', miscellaneous]);
  const sum = entries => entries.reduce((total, [, value]) => total + value, 0);
  const gross = optional(p, 'gross_salary', 'gross_pay', 'total_gross', 'grossSalary', 'grossPay', 'jumlah', 'total_earnings', 'totalEarnings') ?? sum(income);
  const totalDeductions = optional(p, 'total_deductions', 'totalDeductions') ?? sum(deductions);
  const unrounded = optional(p, 'net_pay', 'net_salary', 'total_net', 'netPay', 'netSalary', 'net') ?? gross - totalDeductions;
  const net = roundFiveSen(unrounded);
  return { income, deductions, gross, totalDeductions, net, rounding: roundSen(net - unrounded) / 100 };
}

function field(doc, x, y, width, value, { size = 7, bold = false, right = false, mono = false } = {}) {
  const text = clean(value);
  if (!text) return;
  doc.font(mono ? (bold ? 'Courier-Bold' : 'Courier') : (bold ? 'Helvetica-Bold' : 'Helvetica')).fontSize(size).fillColor('#000000');
  const actual = doc.widthOfString(text);
  if (actual > width) doc.fontSize(size * width / actual);
  doc.text(text, x, y, { width, align: right ? 'right' : 'left', lineBreak: false });
}

function encryptedPdf(password, size, draw, adminPreview = false) {
  if (!password || !passportPattern.test(password)) throw new Error('IDENTITY_REQUIRED');
  const doc = new PDFDocument({ size, margin: 0, pdfVersion: '1.7ext8',
    ...(adminPreview ? {} : { userPassword: password, ownerPassword: randomBytes(32).toString('hex'),
      permissions: { printing: 'highResolution', contentAccessibility: true } }),
    info: { Title: adminPreview ? 'Private administrator preview' : 'Confidential payroll document', Author: 'Hasani Edar Sdn Bhd' } });
  return new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    try { draw(doc); doc.end(); } catch (error) { doc.destroy(); reject(error); }
  });
}
function monthLabel(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(period)) throw new Error('INVALID_PERIOD');
  return new Intl.DateTimeFormat('en-MY', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(period+'T00:00:00Z'));
}
export function renderPayslipPdf(employee, payroll, period, password, {adminPreview=false}={}) {
  const totals = payslipAmounts(payroll);
  return encryptedPdf(password, [419.53, 269.29], doc => {
    const left = 14, right = 405;
    doc.lineWidth(.7).rect(left, 8, right-left, 253).stroke();
    doc.image(logo, 20, 15, { fit: [56, 39], align: 'center', valign: 'center' });
    field(doc, 82, 15, 145, 'HASANI EDAR SDN BHD (199801000949)', { size: 6, bold: true });
    ['41A-44A JALAN PENGKALAN,', 'TAMAN PEKAN BARU,', '08000 SUNGAI PETANI, KEDAH', 'TEL: 04-425 3699 / 04-425 3702'].forEach((v,i) => field(doc,82,25+i*7,145,v,{size:5.8}));
    field(doc, 232, 15, 166, employee.name, { size: 7, bold: true });
    field(doc, 232, 28, 166, 'EMPLOYEE ID: '+employee.employee_id);
    field(doc, 232, 39, 166, 'MONTH: '+monthLabel(period).toUpperCase());
    field(doc, 232, 50, 166, (documentPassword(employee)?.type==='ic'?'I/C NO: ':'PASSPORT NO: ')+password, {size:6});
    doc.moveTo(left,63).lineTo(right,63).stroke();
    const cols = [20, 142, 218, 337], widths = [120, 65, 117, 61];
    const row = (y, values, bold=false) => values.forEach((value,i)=>field(doc,cols[i],y,widths[i],value,{size:7,bold,right:i%2===1,mono:true}));
    row(67,['EARNINGS','RM','DEDUCTIONS','RM'],true);
    doc.moveTo(left,78).lineTo(right,78).stroke();
    const n = Math.max(totals.income.length,totals.deductions.length);
    for(let i=0;i<n;i++){
      const inc=totals.income[i],ded=totals.deductions[i];
      row(81+i*11,[inc?.[0],inc?blankZero(inc[1]):'',ded?.[0],ded?blankZero(ded[1]):'']);
    }
    const y = 82+n*11;
    doc.moveTo(left,y).lineTo(right,y).stroke();
    row(y+4,['TOTAL EARNINGS',money(totals.gross),'TOTAL DEDUCTIONS',money(totals.totalDeductions)],true);
    doc.moveTo(left,y+15).lineTo(right,y+15).stroke();
    const bank = clean(payroll.bank_name ?? payroll.bank_code ?? employee.bank_name ?? employee.bank_code);
    const account = clean(payroll.bank_account ?? employee.bank_account);
    field(doc,20,y+20,235,'BANK ACC: '+[bank,account].filter(Boolean).join(' '),{size:7});
    field(doc,257,y+19,141,'NET PAY  RM '+money(totals.net),{size:11,bold:true,right:true});
    if(totals.rounding!==0) field(doc,257,y+32,141,'Rounding RM '+money(totals.rounding),{size:6,right:true});
    field(doc,20,y+43,378,'EMPLOYER: EPF '+money(amount(payroll,'epf_employer','epfEmployer'))+
      '  |  SOCSO '+money(amount(payroll,'socso_employer','socsoEmployer'))+
      '  |  EIS '+money(amount(payroll,'eis_employer','eisEmployer')),{size:7});
    // Hours not present in the saved record must not be inferred as zero.
    const ot=/Approved OT hours: (\d+(?:\.\d+)?)\./.exec(payroll.remarks??'')?.[1];
    const unpaid=/Unpaid days: (\d+)\./.exec(payroll.remarks??'')?.[1];
    field(doc,20,y+55,378,[ot!=null?'APPROVED OT: '+ot+' HRS':'',unpaid!=null?'UNPAID DAYS: '+unpaid:''].filter(Boolean).join('  |  '),{size:6});
    field(doc,20,251,378,'COMPUTER-GENERATED PAYSLIP   |   Detailed attendance: employee portal',{size:6});
  }, adminPreview);
}
export function renderEaPdf(form, password, {adminPreview=false}={}) {
  const data = form.form_data;
  if (!data || String(data.employee_id)!==String(form.employee_id) || data.tax_year!==form.tax_year) throw new Error('EA_IDENTITY_MISMATCH');
  return encryptedPdf(password, 'A4', doc => {
    doc.image(eaTemplate,0,0,{width:doc.page.width,height:doc.page.height});
    const f=(x,y,w,v,o)=>field(doc,x,y,w,v,{size:6.7,...o});
    const a=(y,v)=>f(480,y,74,blankZero(v),{size:7.5,right:true,bold:true});
    const val=key=>amount(data,key);
    for (const [x,y,w,k] of [[99,63,86,'employer_tin'],[424,48,136,'income_tax_no'],[493,64,92,'lhdn_branch'],
      [260,109,320,'employee_name'],[145,123,166,'designation'],[432,123,153,'employee_id'],
      [145,137,166,'identification_no'],[432,137,153,'passport_no'],[145,151,166,'epf_no'],[432,151,153,'socso_no'],
      [188,178,120,'eligible_children'],[432,178,153,'employment_start'],[432,195,153,'employment_end'],
      [354,738,225,'officer_name'],[354,751,225,'officer_designation'],[354,765,225,'employer_name'],
      [354,778,225,'employer_address'],[354,791,225,'employer_phone'],[93,791,103,'generated_date']]) f(x,y,w,data[k]);
    f(375,64,38,form.tax_year);
    for(const [y,k] of [[244,'salary_wages'],[258,'commission_bonus'],[272,'allowances_overtime'],[287,'tax_paid_by_employer'],
      [301,'esos_benefit'],[315,'gratuity'],[372,'arrears'],[386,'benefits_in_kind'],[400,'living_accommodation'],
      [414,'pension_refund'],[429,'compensation'],[453,'pension'],[467,'other_income'],[522,'pcb'],[535,'cp38'],
      [548,'zakat'],[561,'approved_donations'],[666,'epf_employee'],[678,'socso_employee'],[708,'tax_exempt_allowances']]) a(y,val(k));
    a(484, val('salary_wages')+val('allowances_overtime'));
    f(480,614,74,data.eligible_children,{right:true});
    f(185,654,262,'KUMPULAN WANG SIMPANAN PEKERJA',{size:5.8});
    f(55,695,410,'Jumlah caruman pekerja (E1 + E2)',{size:6.5,bold:true});
    a(695,roundSen(val('epf_employee')+val('socso_employee'))/100);
  }, adminPreview);
}
