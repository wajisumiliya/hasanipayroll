import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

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

  static const _labels = {
    'elaun_kedatangan': 'Elaun Kedatangan',
    'elaun_perkhidmatan': 'Elaun Perkhidmatan',
    'elaun_kerajinan': 'Elaun Kerajinan',
    'elaun_makanan': 'Elaun Makanan',
  };

  String _month(DateTime date) => DateFormat('MMMM yyyy').format(date);
  String _rm(Object? value) => 'RM ${((value as num?) ?? 0).toStringAsFixed(2)}';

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
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(employees.isEmpty ? 'No allowance increases found.'
                        : '${employees.length} employee(s) with higher paid allowances.'),
                      if (unmatched > 0)
                        Text('$unmatched employee(s) skipped because a month had missing or duplicate payroll.'),
                      for (final employee in employees)
                        Card(child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text("${employee['name'] ?? employee['employee_id']} · ${employee['employee_id']}",
                              style: Theme.of(context).textTheme.titleSmall),
                            for (final change in employee['changes'] as List)
                              Padding(
                                padding: const EdgeInsets.only(top: 6),
                                child: Text(
                                  "${_labels[change['field']]}: ${_rm(change['previous'])} → ${_rm(change['current'])} (+${_rm(change['difference'])})"
                                  "${change['restoration'] == 'confirmed' ? ' · Attendance allowance restored' : change['restoration'] == 'possible' ? ' · Possible restoration' : ''}",
                                ),
                              ),
                          ]),
                        )),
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
