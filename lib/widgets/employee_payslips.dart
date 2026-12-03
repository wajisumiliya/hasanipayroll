import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/payroll.dart';
import 'employee_photo.dart';

class EmployeePayslips extends StatefulWidget {
  const EmployeePayslips({
    super.key,
    required this.employee,
    required this.branch,
    required this.records,
    required this.loading,
    required this.money,
    required this.onRefresh,
    required this.onView,
    required this.onDownload,
    required this.onPrint,
  });

  final Employee employee;
  final String branch;
  final List<PayrollRecord> records;
  final bool loading;
  final String Function(double) money;
  final VoidCallback onRefresh;
  final ValueChanged<PayrollRecord> onView, onDownload, onPrint;

  @override
  State<EmployeePayslips> createState() => _EmployeePayslipsState();
}

class _EmployeePayslipsState extends State<EmployeePayslips> {
  static const _navy = Color(0xFF082750);
  static const _blue = Color(0xFF085BB8);
  static const _border = Color(0xFFD2E4F7);

  bool? _history;
  int? _year, _month;
  int _from = 1, _to = 12;

  String _monthName(int month) => DateFormat.MMMM().format(DateTime(2020, month));
  String _period(PayrollRecord record) => DateFormat('MMMM yyyy').format(record.period);
  double _gross(PayrollRecord record) => record.storedGrossSalary ?? record.totalEarnings;
  double _deductions(PayrollRecord record) => record.storedTotalDeductions ?? record.totalDeductions;

  Widget _panel(Widget child, {Color color = const Color(0xFFF7FBFF)}) => Container(
    padding: const EdgeInsets.all(13),
    decoration: BoxDecoration(
      color: color,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: _border),
    ),
    child: child,
  );

  Widget _heading(String title, bool history) => Container(
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      gradient: const LinearGradient(colors: [_navy, _blue]),
      borderRadius: BorderRadius.circular(18),
    ),
    child: Row(children: [
      if (history)
        const Padding(
          padding: EdgeInsets.only(right: 10),
          child: Icon(Icons.receipt_long_outlined, color: Colors.white),
        )
      else
        IconButton(
          tooltip: 'Back to payslip history',
          onPressed: () => setState(() => _history = true),
          icon: const Icon(Icons.arrow_back, color: Colors.white),
        ),
      Expanded(child: Text(title, style: const TextStyle(
        fontSize: 22, fontWeight: FontWeight.w800, color: Colors.white,
      ))),
      IconButton(
        onPressed: widget.loading ? null : widget.onRefresh,
        tooltip: 'Refresh payslips',
        icon: const Icon(Icons.refresh, color: Colors.white),
      ),
    ]),
  );

  Widget _identity() => _panel(Row(
    children: [
      EmployeePhoto(name: widget.employee.name, photoUrl: widget.employee.photoUrl,
        radius: 31, backgroundColor: const Color(0xFFDBECFF)),
      const SizedBox(width: 13),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(widget.employee.name, style: const TextStyle(
          fontWeight: FontWeight.w800, fontSize: 16, color: _navy,
        )),
        Text('Employee ID • ${widget.employee.employeeId}'),
        if (widget.employee.designation.trim().isNotEmpty)
          Text('Designation • ${widget.employee.designation}'),
        if (widget.branch.trim().isNotEmpty) Text('Branch • ${widget.branch}'),
      ])),
    ],
  ));

  Widget _select(String label, int value, Iterable<int> options,
      String Function(int) display, ValueChanged<int> onChanged) =>
      DropdownButtonFormField<int>(
        key: ValueKey('$label-$value'),
        initialValue: value,
        isExpanded: true,
        decoration: InputDecoration(
          labelText: label,
          prefixIcon: const Icon(Icons.calendar_month_outlined, color: _blue),
        ),
        items: [for (final option in options)
          DropdownMenuItem(value: option, child: Text(display(option), overflow: TextOverflow.ellipsis))],
        onChanged: (next) {
          if (next != null) onChanged(next);
        },
      );

  Widget _grid(List<Widget> children, int columns) => LayoutBuilder(
    builder: (context, constraints) {
      final width = (constraints.maxWidth - (columns - 1) * 8) / columns;
      return Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [for (final child in children) SizedBox(width: width, child: child)],
      );
    },
  );

  Widget _status(PayrollRecord record) => Container(
    padding: const EdgeInsets.symmetric(vertical: 3, horizontal: 8),
    decoration: BoxDecoration(
      color: record.isPaid ? const Color(0xFFDDF5E5) : const Color(0xFFE5F0FF),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Text(record.isPaid ? 'Paid' : 'Published', style: TextStyle(
      color: record.isPaid ? const Color(0xFF17613A) : _navy,
      fontWeight: FontWeight.w700,
    )),
  );

  Widget _metric(String title, String value, IconData icon, Color color) => _panel(
    Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Icon(icon, color: _blue, size: 22),
      const SizedBox(height: 4),
      Text(title),
      Text(value, style: const TextStyle(color: _navy, fontSize: 16, fontWeight: FontWeight.w800)),
    ]),
    color: color,
  );

  Widget _historyRows(List<PayrollRecord> filtered, bool wide) {
    if (filtered.isEmpty) return _panel(const Text('No published payslips in this period.'));
    if (!wide) {
      return Column(children: [
        for (final record in filtered)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: _panel(ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(_period(record), style: const TextStyle(fontWeight: FontWeight.w700)),
              subtitle: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Net pay • ${widget.money(record.netPay)}'),
                  const SizedBox(height: 3),
                  _status(record),
                ],
              ),
              trailing: _rowActions(record),
            )),
          ),
      ]);
    }
    final scheme = Theme.of(context).colorScheme;
    return _panel(SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: DataTable(
        columnSpacing: 20,
        headingRowColor: const WidgetStatePropertyAll(_navy),
        headingTextStyle: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
        columns: const [
          DataColumn(label: Text('Month')),
          DataColumn(label: Text('Gross pay'), numeric: true),
          DataColumn(label: Text('Deductions'), numeric: true),
          DataColumn(label: Text('Net pay'), numeric: true),
          DataColumn(label: Text('Status')),
          DataColumn(label: Text('Actions')),
        ],
        rows: [
          for (var index = 0; index < filtered.length; index++)
            DataRow.byIndex(
              index: index,
              color: WidgetStatePropertyAll(index.isOdd ? scheme.primary.withValues(alpha: .04) : Colors.transparent),
              cells: [
                DataCell(Text(_period(filtered[index]))),
                DataCell(Text(widget.money(_gross(filtered[index])))),
                DataCell(Text(widget.money(_deductions(filtered[index])))),
                DataCell(Text(widget.money(filtered[index].netPay))),
                DataCell(_status(filtered[index])),
                DataCell(_rowActions(filtered[index])),
              ],
            ),
        ],
      ),
    ));
  }

  void _openMonth(PayrollRecord record) => setState(() {
    _year = record.period.year;
    _month = record.period.month;
    _history = false;
  });

  Widget _rowActions(PayrollRecord record) => Row(mainAxisSize: MainAxisSize.min, children: [
    IconButton(
      tooltip: 'View ${_period(record)} payslip',
      onPressed: () => _openMonth(record),
      icon: const Icon(Icons.visibility_outlined, color: _blue),
    ),
    IconButton(
      tooltip: 'Download ${_period(record)} PDF',
      onPressed: () => widget.onDownload(record),
      icon: const Icon(Icons.download_outlined, color: _blue),
    ),
  ]);

  Widget _amount(String label, double amount, {Color? highlight}) => Container(
    color: highlight,
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
    child: Row(children: [
      Expanded(child: Text(label, style: TextStyle(fontWeight: highlight == null ? null : FontWeight.w800))),
      const SizedBox(width: 8),
      Flexible(child: Text(widget.money(amount), textAlign: TextAlign.end,
        style: const TextStyle(color: _navy, fontWeight: FontWeight.w700))),
    ]),
  );

  Widget _details(PayrollRecord record, bool wide) {
    final allowances = record.totalAllowance + record.housingAllowance + record.travelAllowance;
    final otherEarnings = record.bonus + record.commission + record.otherEarnings + record.cutiUmum;
    final otherDeductions = record.zakat + record.advanceDeduction + record.loanDeduction +
        record.unpaidLeave + record.lateDeduction + record.otherDeductionAmount;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [_blue, _navy]),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Wrap(
          spacing: 16,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(_period(record), style: const TextStyle(
              color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800,
            )),
            _status(record),
            Text('Net pay • ${widget.money(record.netPay)}', style: const TextStyle(
              color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800,
            )),
          ],
        ),
      ),
      const SizedBox(height: 10),
      _grid([
        OutlinedButton.icon(onPressed: () => widget.onView(record), icon: const Icon(Icons.visibility_outlined), label: const Text('View Payslip')),
        OutlinedButton.icon(onPressed: () => widget.onDownload(record), icon: const Icon(Icons.download_outlined), label: const Text('Download PDF')),
        OutlinedButton.icon(onPressed: () => widget.onPrint(record), icon: const Icon(Icons.print_outlined), label: const Text('Print Payslip')),
        OutlinedButton.icon(onPressed: () => setState(() => _history = true), icon: const Icon(Icons.history), label: const Text('Payslip History')),
      ], wide ? 4 : 2),
      const SizedBox(height: 10),
      _panel(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Text('Payslip Details', style: TextStyle(
          fontSize: 17, color: _navy, fontWeight: FontWeight.w800,
        )),
        const Divider(),
        _amount('Base salary', record.salaryBase),
        _amount('Allowances', allowances),
        _amount('Overtime (OT)', record.overtime),
        if (otherEarnings != 0) _amount('Other earnings', otherEarnings),
        _amount('Gross pay', _gross(record), highlight: const Color(0xFFDCEEFF)),
        _amount('EPF (Employee)', record.epfEmployee),
        _amount('SOCSO', record.socsoEmployee),
        _amount('EIS', record.eisEmployee),
        _amount('PCB (Tax)', record.pcb),
        if (otherDeductions != 0) _amount('Other deductions', otherDeductions),
        _amount('Total deductions', _deductions(record), highlight: const Color(0xFFFCE9EC)),
        _amount('Net pay', record.netPay, highlight: const Color(0xFFDCEEFF)),
      ])),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final records = widget.records.where((record) => record.isPublished).toList()
      ..sort((a, b) => b.period.compareTo(a.period));
    final years = records.map((record) => record.period.year).toSet().toList();
    final year = years.contains(_year) ? _year : years.firstOrNull;
    final months = {for (final record in records.where((record) => record.period.year == year))
      record.period.month: record};
    final month = months.containsKey(_month) ? _month : months.keys.firstOrNull;
    final filtered = records.where((record) =>
      record.period.year == year && record.period.month >= _from && record.period.month <= _to).toList();

    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 780;
      final history = _history ?? wide;
      final selected = months[month];
      return SingleChildScrollView(
        padding: const EdgeInsets.all(13),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (!wide) ...[
            Center(
              child: Image.asset('assets/hasani_books_logo_card.jpg',
                width: 155, semanticLabel: 'Hasani Books Payroll'),
            ),
            const SizedBox(height: 8),
          ],
          _heading(history ? 'Payslip History' : 'My Payslip', history),
          const SizedBox(height: 9),
          _identity(),
          const SizedBox(height: 12),
          Align(alignment: Alignment.centerLeft, child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('My Payslip')),
              ButtonSegment(value: true, label: Text('Payslip History')),
            ],
            selected: {history},
            onSelectionChanged: (value) => setState(() => _history = value.first),
          )),
          const SizedBox(height: 12),
          if (year == null)
            _panel(Text(widget.loading ? 'Loading payslips…' : 'No payslips have been published.'))
          else ...[
            if (history) ...[
              _grid([
                _metric('Total payslips', '${filtered.length}', Icons.receipt_long_outlined, const Color(0xFFE5F1FF)),
                _metric('Total gross pay', widget.money(filtered.fold<double>(0, (sum, record) => sum + _gross(record))),
                  Icons.payments_outlined, const Color(0xFFE9F8ED)),
                _metric('Total deductions', widget.money(filtered.fold<double>(0, (sum, record) => sum + _deductions(record))),
                  Icons.remove_circle_outline, const Color(0xFFFCE9EC)),
                _metric('Total net pay', widget.money(filtered.fold<double>(0, (sum, record) => sum + record.netPay)),
                  Icons.account_balance_wallet_outlined, const Color(0xFFE5F1FF)),
              ], wide ? 4 : 2),
              const SizedBox(height: 11),
            ],
            _panel(_grid([
              _select('Year', year, years, (value) => '$value', (value) => setState(() {
                _year = value;
                _month = null;
              })),
              if (history) ...[
                _select('From month', _from, List.generate(_to, (index) => index + 1),
                  _monthName, (value) => setState(() => _from = value)),
                _select('To month', _to, List.generate(13 - _from, (index) => index + _from),
                  _monthName, (value) => setState(() => _to = value)),
              ] else if (month != null)
                _select('Month', month, months.keys, _monthName, (value) => setState(() => _month = value)),
            ], history ? (wide ? 3 : 1) : (constraints.maxWidth >= 390 ? 2 : 1))),
            const SizedBox(height: 12),
            if (history)
              _historyRows(filtered, wide)
            else if (selected != null)
              _details(selected, wide),
          ],
        ]),
      );
    });
  }
}
