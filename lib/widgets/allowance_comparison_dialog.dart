import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

import '../services/neon_api.dart';

class AllowanceComparisonDialog extends StatefulWidget {
  const AllowanceComparisonDialog({super.key, required this.initialMonth});
  final DateTime initialMonth;

  @override
  State<AllowanceComparisonDialog> createState() => _AllowanceComparisonDialogState();
}

class _AllowanceComparisonDialogState extends State<AllowanceComparisonDialog> {
  late DateTime _earlier = DateTime(widget.initialMonth.year, widget.initialMonth.month - 1);
  late DateTime _later = DateTime(widget.initialMonth.year, widget.initialMonth.month);
  Future<Map<String, dynamic>>? _comparison;
  bool _printing = false;

  static const _labels = {
    'elaun_kedatangan': 'Elaun Kedatangan',
    'elaun_perkhidmatan': 'Elaun Perkhidmatan',
    'elaun_kerajinan': 'Elaun Kerajinan',
    'elaun_makanan': 'Elaun Makanan',
  };

  String _month(DateTime date) => DateFormat('MMMM yyyy').format(date);
  String _rm(Object? value) => 'RM ${((value as num?) ?? 0).toStringAsFixed(2)}';

  String _shortMonth(DateTime date) => DateFormat('MMM yyyy').format(date);

  String _restoration(Object? status) => switch (status) {
    'confirmed' => 'Attendance allowance restored',
    'possible' => 'Possible restoration. Review before treating it as an increment.',
    _ => '',
  };

  String _employeeName(Map<String, dynamic> employee) {
    final id = employee['employee_id'] as String;
    final name = employee['name']?.toString().trim();
    return name == null || name.isEmpty ? id : '$name ($id)';
  }

  String _reportSummary(int employees, int unmatched) =>
      '$employees employees with an increase in at least one allowance. '
      '$unmatched excluded because a month had missing or duplicate payroll.';

  Future<void> _printReport(List<Map<String, dynamic>> employees, int unmatched) async {
    if (_printing) return;
    final earlier = _shortMonth(_earlier);
    final later = _shortMonth(_later);
    final fileName = 'allowance_comparison_${DateFormat('yyyy_MM').format(_earlier)}_${DateFormat('yyyy_MM').format(_later)}.pdf';
    setState(() => _printing = true);
    try {
      final rows = [
        for (final employee in employees)
          for (final change in employee['changes'] as List)
            [
              _employeeName(employee),
              _labels[change['field']] ?? '${change['field']}',
              _rm(change['previous']),
              _rm(change['current']),
              '+${_rm(change['difference'])}',
              _restoration(change['restoration']),
            ],
      ];
      final document = pw.Document(title: 'Hasani Payroll - Allowance Comparison');
      document.addPage(pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        maxPages: rows.length + 2,
        header: (_) => pw.Padding(
          padding: const pw.EdgeInsets.only(bottom: 12),
          child: pw.Column(crossAxisAlignment: pw.CrossAxisAlignment.start, children: [
            pw.Text('Hasani Payroll', style: const pw.TextStyle(fontSize: 10)),
            pw.Text('Allowance Comparison', style: pw.TextStyle(
              fontSize: 19, fontWeight: pw.FontWeight.bold)),
            pw.Text('$earlier to $later', style: const pw.TextStyle(fontSize: 11)),
          ]),
        ),
        footer: (context) => pw.Align(
          alignment: pw.Alignment.centerRight,
          child: pw.Text('Page ${context.pageNumber} of ${context.pagesCount}', style: const pw.TextStyle(fontSize: 8)),
        ),
        build: (_) => [
          pw.Text(_reportSummary(employees.length, unmatched), style: const pw.TextStyle(fontSize: 9)),
          pw.SizedBox(height: 5),
          pw.Text('An increase in paid allowance can be a restoration after a deduction. Review flagged entries before recording an increment.',
            style: const pw.TextStyle(fontSize: 9)),
          pw.SizedBox(height: 10),
          if (rows.isEmpty) pw.Text('No allowance increases found.')
          else pw.TableHelper.fromTextArray(
            headers: ['Employee', 'Allowance', earlier, later, 'Increase', 'Review note'],
            data: rows,
            headerStyle: pw.TextStyle(fontSize: 8, fontWeight: pw.FontWeight.bold),
            headerDecoration: const pw.BoxDecoration(color: PdfColors.grey200),
            cellStyle: const pw.TextStyle(fontSize: 8),
            cellPadding: const pw.EdgeInsets.all(5),
            columnWidths: const {
              0: pw.FlexColumnWidth(2.2), 1: pw.FlexColumnWidth(1.5),
              2: pw.FlexColumnWidth(1.2), 3: pw.FlexColumnWidth(1.2),
              4: pw.FlexColumnWidth(1.2), 5: pw.FlexColumnWidth(1.7),
            },
          ),
        ],
      ));
      final bytes = await document.save();
      await Printing.layoutPdf(name: fileName, format: PdfPageFormat.a4, onLayout: (_) async => bytes);
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to print the comparison: $error')),
      );
    } finally {
      if (mounted) setState(() => _printing = false);
    }
  }

  Widget _moneyCell(String label, String value, {bool difference = false}) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(label, style: Theme.of(context).textTheme.labelSmall),
      Text(value, style: TextStyle(
        fontWeight: FontWeight.w700,
        color: difference ? Theme.of(context).colorScheme.primary : null,
      )),
    ],
  );

  Future<void> _pick(bool earlier) async {
    final date = await showDatePicker(
      context: context,
      initialDate: earlier ? _earlier : _later,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099, 12, 31),
      helpText: earlier ? 'Select the earlier payroll month' : 'Select the later payroll month',
    );
    if (date == null || !mounted) return;
    setState(() {
      final month = DateTime(date.year, date.month);
      if (earlier) {
        _earlier = month;
      } else {
        _later = month;
      }
      _comparison = null;
    });
  }

  void _compare() {
    final format = DateFormat('yyyy-MM');
    setState(() => _comparison = NeonApi.jsonRequest(
      Uri(path: '/api/payroll/allowance-comparison', queryParameters: {
        'baseline': format.format(_earlier),
        'comparison': format.format(_later),
      }).toString(),
      method: 'GET',
    ));
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Allowance Comparison'),
    content: SizedBox(
      width: 720,
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Wrap(spacing: 8, runSpacing: 8, children: [
              OutlinedButton.icon(
                onPressed: () => _pick(true), icon: const Icon(Icons.calendar_month_outlined),
                label: Text('Earlier · ${_month(_earlier)}'),
              ),
              OutlinedButton.icon(
                onPressed: () => _pick(false), icon: const Icon(Icons.calendar_month_outlined),
                label: Text('Later · ${_month(_later)}'),
              ),
              FilledButton(onPressed: _earlier.isBefore(_later) ? _compare : null,
                child: const Text('Compare')),
            ]),
            const SizedBox(height: 12),
            if (!_earlier.isBefore(_later))
              const Text('Choose an earlier and a later month in that order.')
            else if (_comparison == null)
              const Text('Compare paid allowances for employees with a saved payroll record in both months.')
            else
              FutureBuilder<Map<String, dynamic>>(
                future: _comparison,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const LinearProgressIndicator();
                  }
                  if (snapshot.hasError) {
                    final error = snapshot.error;
                    return Text(error is StateError ? error.message : '$error');
                  }
                  final results = snapshot.data!;
                  final employees = (results['employees'] as List).cast<Map<String, dynamic>>();
                  final unmatched = results['unmatched'] as int;
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        spacing: 12, runSpacing: 6,
                        children: [
                          Text('${_shortMonth(_earlier)} to ${_shortMonth(_later)}',
                            style: Theme.of(context).textTheme.titleMedium),
                          FilledButton.tonalIcon(
                            onPressed: _printing ? null : () => _printReport(employees, unmatched),
                            icon: const Icon(Icons.print_outlined),
                            label: Text(_printing ? 'Preparing…' : 'Print A4'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(_reportSummary(employees.length, unmatched)),
                      const SizedBox(height: 5),
                      const Text('An allowance restored after a deduction can look like an increase. Review flagged entries before recording an increment.'),
                      const SizedBox(height: 12),
                      if (employees.isEmpty) const Text('No allowance increases found.'),
                      for (final employee in employees)
                        Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: Padding(
                            padding: const EdgeInsets.all(14),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                              Text(_employeeName(employee), style: Theme.of(context).textTheme.titleSmall),
                              for (final change in employee['changes'] as List) ...[
                                const SizedBox(height: 8),
                                const Divider(height: 1),
                                const SizedBox(height: 7),
                                Text(_labels[change['field']] ?? '${change['field']}',
                                  style: const TextStyle(fontWeight: FontWeight.w600)),
                                const SizedBox(height: 5),
                                Wrap(spacing: 22, runSpacing: 6, children: [
                                  _moneyCell(_shortMonth(_earlier), _rm(change['previous'])),
                                  _moneyCell(_shortMonth(_later), _rm(change['current'])),
                                  _moneyCell('Increase', '+${_rm(change['difference'])}', difference: true),
                                ]),
                                if (_restoration(change['restoration']).isNotEmpty)
                                  Padding(
                                    padding: const EdgeInsets.only(top: 5),
                                    child: Text(_restoration(change['restoration']),
                                      style: Theme.of(context).textTheme.bodySmall),
                                  ),
                              ],
                            ]),
                          ),
                        ),
                    ],
                  );
                },
              ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close')),
    ],
  );
}
