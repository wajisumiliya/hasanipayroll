import 'dart:io';
import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:excel_plus/excel_plus.dart' as xls;
import 'package:hasani_payroll_portal/models/payroll.dart';
import 'package:hasani_payroll_portal/services/annual_payslip_summary.dart';
import 'package:hasani_payroll_portal/services/annual_payslip_export.dart';
import 'attendance_pdf_summary_test.dart' show pdfContents;

PayrollRecord saved(String employee, String period, double salary,
        {double allowance = 0, double bonus = 0, double fw = 0}) =>
    PayrollRecord.fromJson({
      'employeeId': employee,
      'period': period,
      'basicSalary': salary,
      'fwSalary': fw,
      'elaunKedatangan': allowance,
      'bonus': bonus,
    });
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('report gross and net use the specified components', () {
    final record = PayrollRecord.fromJson({
      ...saved('E1', '2026-11-01', 2000).toJson(),
      'elaunKedatangan': 100,
      'elaunPerkhidmatan': 50,
      'elaunKerajinan': 25,
      'elaunMakanan': 30,
      'overtime': 80,
      'cutiUmum': 70,
      'epfEmployer': 260,
      'socsoEmployer': 40,
      'eisEmployer': 5,
      'bonus': 500,
      'epfEmployee': 220,
    });
    final summary =
        AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [record]);
    final month = AnnualPayslipExport.salaryRows(summary)[10];
    expect(month[4], '75.00');
    expect(month[8], '2,355.00');
    expect(month[13], '2,660.00');
  });

  test('report edits recalculate a saved month and fill an unsaved month', () {
    final record = saved('E1', '2026-11-01', 2000);
    final summary = AnnualPayslipSummary(
      employeeId: 'E1',
      year: 2026,
      records: [record],
      monthEdits: {
        11: {2: 125, 7: 40},
        12: {0: 150, 8: 15},
      },
    );
    final rows = AnnualPayslipExport.salaryRows(summary, missingAmount: '');
    expect(rows[10][8], '2,125.00');
    expect(rows[10][13], '2,165.00');
    expect(rows[11][13], '165.00');
    expect(rows[12][13], '2,330.00');
    expect(rows[0][13], '');
    expect(record.totalAllowance, 0);
  });

  test('branch PDF prints one page per employee and keeps unsaved months blank',
      () async {
    final first = AnnualPayslipSummary(
      employeeId: 'E1',
      year: 2026,
      records: [saved('E1', '2026-11-01', 2100)],
    );
    final second = AnnualPayslipSummary(
      employeeId: 'E2',
      year: 2026,
      records: [saved('E2', '2026-11-01', 2400)],
    );
    final december =
        AnnualPayslipExport.salaryRows(first, missingAmount: '')[11];
    expect(december.take(2), ['12', 'DECEMBER']);
    expect(december.skip(2), everyElement(isEmpty));
    final pdf = await AnnualPayslipExport.bulkPdf(
      [
        (summary: first, name: 'First Employee'),
        (summary: second, name: 'Second Employee')
      ],
      branch: 'Sungai Petani',
    );
    expect(RegExp(r'/Type\s*/Page\b').allMatches(latin1.decode(pdf)),
        hasLength(2));
    final contents = pdfContents(pdf);
    expect(contents, contains('First Employee'));
    expect(contents, contains('Second Employee'));
    expect(contents, contains('Sungai Petani'));
    expect(latin1.decode(pdf), matches(RegExp(r'/Duplex\s*/Simplex')));
    expect(contents, isNot(contains('All amounts in RM')));
  });
  test(
      'annual values filter employee and year, compare previous year and avoid double increment',
      () {
    final result = AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [
      saved('E1', '2025-12-01', 2000, allowance: 100),
      saved('E1', '2026-01-01', 2100, allowance: 100, bonus: 50),
      saved('E1', '2026-03-01', 0),
      saved('E2', '2026-01-01', 9999),
      saved('E1', '2027-01-01', 9000),
    ]);
    expect(result.months, hasLength(12));
    expect(result.months.first.salary, 2100);
    expect(result.months.first.allowance, 100);
    expect(result.months.first.increment, 100);
    expect(result.months.first.total, 2200);
    expect(result.months[1].total, isNull);
    expect(result.months[2].total, 0);
    expect(result.bonuses.single.bonus, 50);
  });
  test('foreign pay replaces basic and duplicate saved months fail closed', () {
    expect(
        AnnualPayslipSummary(
                employeeId: 'E1',
                year: 2026,
                records: [saved('E1', '2026-01-01', 1000, fw: 2500)])
            .months
            .first
            .total,
        2500);
    expect(
        () => AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [
              saved('E1', '2026-01-01', 1),
              saved('E1', '2026-01-02', 2)
            ]),
        throwsStateError);
  });
  test(
      'PDF and numeric Excel contain twelve months and only selected-year bonuses',
      () async {
    final summary =
        AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [
      saved('E1', '2025-01-01', 400, bonus: 999),
      saved('E1', '2026-01-01', 2100, allowance: 100, bonus: 50)
    ]);
    final bytes = await AnnualPayslipExport.pdf(summary, 'Sample Employee');
    expect(RegExp(r'/Type\s*/Page\b').allMatches(latin1.decode(bytes)),
        hasLength(1));
    final text = pdfContents(bytes);
    expect(text, contains('ANNUAL SALARY YEAR 2026'));
    expect(text, contains('WELFARE/GIFT/BONUS YEAR 2026'));
    expect(text, contains('DECEMBER'));
    expect(text, contains('50.00'));
    expect(text, isNot(contains('999.00')));
    final book = xls.Excel.decodeBytes(
        AnnualPayslipExport.excel(summary, 'Sample Employee'));
    final sheet = book['Annual Summary'];
    expect(sheet.cell(xls.CellIndex.indexByString('C6')).value,
        anyOf(xls.IntCellValue(2100), xls.DoubleCellValue(2100)));
    expect(sheet.cell(xls.CellIndex.indexByString('D6')).value,
        anyOf(xls.IntCellValue(100), xls.DoubleCellValue(100)));
    expect(sheet.cell(xls.CellIndex.indexByString('C7')).value,
        anyOf(isNull, xls.TextCellValue('')));
    expect(sheet.cell(xls.CellIndex.indexByString('F23')).value,
        anyOf(xls.IntCellValue(50), xls.DoubleCellValue(50)));
    final output = Platform.environment['ANNUAL_SUMMARY_PDF'];
    if (output != null) {
      await File(output).writeAsBytes(bytes);
    }
  });
  test(
      'welfare keeps full dates, employee and year; PDF and Excel include gifts with bonuses',
      () async {
    final summary =
        AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [
      saved('E1', '2026-03-01', 2000, bonus: 50)
    ], welfare: [
      {
        'employee_id': 'E1',
        'payment_date': '2026-03-15',
        'particulars': 'Wedding gift',
        'amount': 1234.55
      },
      {
        'employee_id': 'E1',
        'payment_date': '2025-03-15',
        'particulars': 'Prior-year welfare',
        'amount': 999
      },
      {
        'employee_id': 'E2',
        'payment_date': '2026-03-15',
        'particulars': 'Other employee',
        'amount': 888
      },
    ]);
    final rows = AnnualPayslipExport.bonusRows(summary);
    expect(summary.benefits, hasLength(2));
    expect(rows[1], ['2', '15/03/2026', 'Wedding gift', '1,234.55']);
    final bytes = await AnnualPayslipExport.pdf(summary, 'Sample Employee');
    final contents = pdfContents(bytes);
    expect(contents, contains('15/03/2026'));
    expect(contents, contains('Wedding gift'));
    expect(contents, isNot(contains('Prior-year welfare')));
    expect(contents, isNot(contains('Other employee')));
    final book = xls.Excel.decodeBytes(
        AnnualPayslipExport.excel(summary, 'Sample Employee'));
    final sheet = book['Annual Summary'];
    expect(sheet.cell(xls.CellIndex.indexByString('B24')).value,
        xls.TextCellValue('15/03/2026'));
    expect(sheet.cell(xls.CellIndex.indexByString('F24')).value,
        xls.DoubleCellValue(1234.55));
  });
  test('increment displays only exact RM50 steps between RM50 and RM1000', () {
    for (var amount = 50; amount <= 1000; amount += 50) {
      expect(
          AnnualPayslipSummary.qualifyingIncrement(amount.toDouble()), amount);
    }
    for (final amount in [
      -100.0,
      0.0,
      40.0,
      49.99,
      50.01,
      75.0,
      99.99,
      100.01,
      999.99,
      1000.01,
      1050.0,
      2700.0,
      double.nan,
      double.infinity
    ]) {
      expect(AnnualPayslipSummary.qualifyingIncrement(amount), isNull,
          reason: '$amount must remain blank');
    }
    expect(AnnualPayslipSummary.qualifyingIncrement(100.00000000001), 100);
  });
  test(
      'irregular increment is blank in preview PDF rows and Excel without changing totals',
      () {
    final summary =
        AnnualPayslipSummary(employeeId: 'E1', year: 2026, records: [
      saved('E1', '2025-12-01', 1900, allowance: 800),
      saved('E1', '2026-01-01', 1900, allowance: 840),
      saved('E1', '2026-02-01', 1900, allowance: 940),
      saved('E1', '2026-03-01', 1900, allowance: 940),
    ]);
    expect(summary.months[0].increment, isNull);
    expect(summary.months[1].increment, 100);
    expect(summary.months[2].increment, isNull);
    expect(summary.months[0].total, 2740);
    expect(AnnualPayslipExport.salaryRows(summary)[0][12], '');
    final sheet = xls.Excel.decodeBytes(
        AnnualPayslipExport.excel(summary, 'Sample'))['Annual Summary'];
    expect(sheet.cell(xls.CellIndex.indexByString('M6')).value,
        anyOf(isNull, xls.TextCellValue('')));
    expect(sheet.cell(xls.CellIndex.indexByString('M7')).value,
        anyOf(xls.IntCellValue(100), xls.DoubleCellValue(100)));
  });
}
