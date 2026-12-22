import 'package:flutter/material.dart';
import '../services/annual_payslip_summary.dart';
import '../services/annual_payslip_export.dart';

/// A paper-shaped preview of the supplied annual salary form, scaled as a whole
/// on narrow screens so all twelve months and the welfare section stay together.
class AnnualPayslipForm extends StatelessWidget {
  const AnnualPayslipForm(
      {super.key, required this.summary, required this.name, this.branch = ''});
  final AnnualPayslipSummary summary;
  final String name;
  final String branch;

  Widget table(
      List<String> headers, List<List<String>> rows, List<double> widths) {
    final salary = headers.length == AnnualPayslipSummary.salaryHeaders.length;
    Widget cell(String text,
            {bool header = false, bool total = false, int column = 0}) =>
        Container(
          constraints: BoxConstraints(minHeight: header ? 44 : 33),
          alignment: header
              ? Alignment.center
              : salary && column >= 2
                  ? Alignment.centerRight
                  : Alignment.centerLeft,
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
          child: Text(text,
              textAlign: header ? TextAlign.center : null,
              style: TextStyle(
                  color: header ? Colors.white : const Color(0xFF102D50),
                  fontSize: 14,
                  fontWeight: header ||
                          total ||
                          (salary &&
                              AnnualPayslipSummary.boldSalaryColumns
                                  .contains(column))
                      ? FontWeight.bold
                      : FontWeight.normal)),
        );
    return Table(
      border: const TableBorder(
          horizontalInside: BorderSide(color: Color(0xFFD7E1EC))),
      defaultVerticalAlignment: TableCellVerticalAlignment.middle,
      columnWidths: {
        for (var i = 0; i < widths.length; i++) i: FlexColumnWidth(widths[i])
      },
      children: [
        TableRow(
            decoration: const BoxDecoration(color: Color(0xFF102D50)),
            children: [
              for (var i = 0; i < headers.length; i++)
                cell(headers[i], header: true, column: i)
            ]),
        for (var r = 0; r < rows.length; r++)
          TableRow(
            decoration: BoxDecoration(
              color: salary && r == rows.length - 1
                  ? const Color(0xFFDCEAFA)
                  : r.isOdd
                      ? const Color(0xFFF2F6FB)
                      : Colors.white,
            ),
            children: [
              for (var i = 0; i < rows[r].length; i++)
                cell(rows[r][i],
                    column: i, total: salary && r == rows.length - 1),
            ],
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) => Align(
        alignment: Alignment.topLeft,
        child: FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.topLeft,
          child: SizedBox(
              width: 1300,
              child: ColoredBox(
                color: Colors.white,
                child: Padding(
                    padding: const EdgeInsets.all(28),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Center(
                            child: Image.asset('assets/hasani_books_logo.jpg',
                                width: 320, height: 65, fit: BoxFit.contain)),
                        Center(
                            child: Text(
                                'Annual Salary Report · ${summary.year}',
                                style: const TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF102D50)))),
                        const SizedBox(height: 12),
                        Container(
                          padding: const EdgeInsets.all(14),
                          color: const Color(0xFFEFF5FB),
                          child: Text.rich(
                            TextSpan(children: [
                              TextSpan(
                                text:
                                    'Employee  $name   |   ID  ${summary.employeeId}',
                                style: const TextStyle(
                                    fontWeight: FontWeight.bold),
                              ),
                              TextSpan(
                                text:
                                    '${branch.isEmpty ? '' : '   |   Branch  $branch'}   |   All amounts in RM',
                              ),
                            ]),
                            style: const TextStyle(
                                fontSize: 16, color: Color(0xFF102D50)),
                          ),
                        ),
                        const SizedBox(height: 14),
                        table(AnnualPayslipSummary.salaryHeaders,
                            AnnualPayslipExport.salaryRows(summary), [
                          .85,
                          1.35,
                          .95,
                          1.18,
                          .9,
                          1.02,
                          1,
                          1.05,
                          1.12,
                          1,
                          1,
                          1,
                          1.04,
                          1.15
                        ]),
                        const SizedBox(height: 30),
                        Center(
                            child: Text(
                                'WELFARE/GIFT/BONUS YEAR ${summary.year}',
                                style: const TextStyle(
                                    fontSize: 24,
                                    fontWeight: FontWeight.bold,
                                    color: Color(0xFF102D50)))),
                        const SizedBox(height: 18),
                        table(
                            AnnualPayslipSummary.bonusHeaders,
                            AnnualPayslipExport.bonusRows(summary),
                            [.25, 1.2, 3.7, 1.45]),
                      ],
                    )),
              )),
        ),
      );
}
