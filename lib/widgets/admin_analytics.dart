import '../services/saved_payroll_amounts.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'modern_admin_overview.dart';
import 'executive_dashboard_depth.dart';

/// Analytics use saved payroll only; missing months are never interpolated.
class AdminAnalytics extends StatelessWidget {
  const AdminAnalytics(
      {super.key,
      required this.month,
      required this.branch,
      required this.branches,
      required this.employees,
      required this.payroll,
      required this.activity,
      required this.grossOf,
      required this.baseOf});
  final DateTime month;
  final String? branch;
  final Map<String, String> branches;
  final List<Map<String, dynamic>> employees, payroll;
  final Future<Map<String, dynamic>> activity;
  final double Function(Map<String, dynamic>) grossOf, baseOf;
  static String canonical(dynamic v) => '${v ?? ''}'.trim().toUpperCase();
  static String id(Map r) => canonical(r['employee_id'] ?? r['id']);
  static double number(dynamic v) =>
      double.tryParse('$v'.replaceAll(',', '')) ?? 0;
  static double deductionsOf(Map r) =>
      SavedPayrollAmounts.fromRow(Map<String, dynamic>.from(r)).deductions;
  String money(double n) =>
      NumberFormat.currency(locale: 'en_MY', symbol: 'RM ', decimalDigits: 2)
          .format(n);
  String branchOf(Map r) {
    final own = canonical(r['branch_id']);
    if (own.isNotEmpty) return own;
    for (final e in employees) {
      if (id(e) == id(r)) return canonical(e['branch_id']);
    }
    return '';
  }

  List<Map<String, dynamic>> rows(DateTime date, {String? atBranch}) =>
      payroll.where((r) {
        final d = DateTime.tryParse('${r['period']}');
        return d != null &&
            d.year == date.year &&
            d.month == date.month &&
            ((atBranch ?? branch) == null ||
                branchOf(r) == canonical(atBranch ?? branch));
      }).toList();
  double total(List<Map<String, dynamic>> rs,
          double Function(Map<String, dynamic>) value) =>
      rs.fold(0, (a, r) => a + value(r));
  Widget card(String title, String subtitle, Widget body) => Container(
      padding: const EdgeInsets.all(22),
      decoration: executiveSurface(),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          ExecutiveMedallion(
              icon: title == 'Payroll Summary'
                  ? Icons.account_balance_wallet_outlined
                  : Icons.bar_chart_rounded,
              size: 42),
          const SizedBox(width: 12),
          Expanded(
              child: Text(title,
                  style: const TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.w800,
                      color: executiveNavy))),
        ]),
        const SizedBox(height: 5),
        Text(subtitle, style: const TextStyle(fontSize: 12, color: adminMuted)),
        const SizedBox(height: 20),
        body
      ]));
  Widget empty(String text) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 20),
      child: Text(text, style: const TextStyle(color: adminMuted)));
  Widget table(List<String> headers, List<List<String>> data,
          {void Function(int)? onRow}) =>
      LayoutBuilder(
          builder: (context, c) => SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: ConstrainedBox(
                  constraints: BoxConstraints(minWidth: c.maxWidth),
                  child: DataTable(
                      showCheckboxColumn: false,
                      headingRowColor:
                          const WidgetStatePropertyAll(Color(0xFFF8F5EF)),
                      headingTextStyle: const TextStyle(
                          color: adminMuted,
                          fontWeight: FontWeight.w600,
                          fontSize: 12),
                      dataTextStyle:
                          const TextStyle(color: adminInk, fontSize: 12),
                      columnSpacing: 24,
                      horizontalMargin: 12,
                      columns: headers
                          .map((h) => DataColumn(label: Text(h)))
                          .toList(),
                      rows: List.generate(
                          data.length,
                          (index) => DataRow(
                              onSelectChanged:
                                  onRow == null ? null : (_) => onRow(index),
                              cells: data[index]
                                  .map((v) => DataCell(Text(v)))
                                  .toList()))))));
  void details(BuildContext context, String title, List<String> headers,
      List<List<String>> data) {
    showDialog<void>(
        context: context,
        builder: (context) => Dialog(
            child: ConstrainedBox(
                constraints:
                    const BoxConstraints(maxWidth: 1100, maxHeight: 650),
                child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(children: [
                            Expanded(
                                child: Text(title,
                                    style: const TextStyle(
                                        fontSize: 20,
                                        fontWeight: FontWeight.bold))),
                            IconButton(
                                tooltip: 'Close',
                                onPressed: () => Navigator.pop(context),
                                icon: const Icon(Icons.close))
                          ]),
                          const SizedBox(height: 12),
                          Expanded(
                              child: SingleChildScrollView(
                                  child: data.isEmpty
                                      ? empty(
                                          'No saved records for this selection.')
                                      : table(headers, data)))
                        ])))));
  }

  String name(Map row) {
    for (final e in employees) {
      if (id(e) == id(row)) return '${e['name'] ?? id(row)}';
    }
    return id(row);
  }

  Widget _summaryAmount(String label, double value, {Color? background}) {
    final content = Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(color: adminMuted, fontSize: 12)),
        const SizedBox(height: 5),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: Alignment.centerLeft,
          child: Text(
            money(value),
            style: TextStyle(
              color: adminInk,
              fontSize: background == null ? 29 : 20,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ],
    );
    if (background == null) return content;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(12),
      ),
      child: content,
    );
  }

  Widget _payrollSplit(double net, double deductions) {
    final combined = net + deductions;
    if (!combined.isFinite || net < 0 || deductions < 0 || combined <= 0) {
      return const Text(
        'Payroll split unavailable for these totals.',
        style: TextStyle(color: adminMuted, fontSize: 12),
      );
    }
    final netShare = net / combined;
    final netPercent = '${(netShare * 100).toStringAsFixed(1)}%';
    final deductionPercent =
        '${(deductions / combined * 100).toStringAsFixed(1)}%';
    const blue = executiveNavy;
    const amber = executiveGold;

    Widget legend(String label, Color color) => Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(width: 9, height: 9, color: color),
            const SizedBox(width: 6),
            Text(label, style: const TextStyle(color: adminInk, fontSize: 12)),
          ],
        );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Center(child: ExecutivePayrollRing(netShare: netShare)),
        const SizedBox(height: 12),
        Wrap(
          spacing: 14,
          runSpacing: 6,
          children: [
            legend('Net pay · $netPercent', blue),
            legend('Deductions · $deductionPercent', amber),
          ],
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final history =
        List.generate(8, (i) => DateTime(month.year, month.month - 7 + i));
    final savedByMonth = history.map((date) => rows(date)).toList();
    final latestSaved =
        savedByMonth.lastIndexWhere((records) => records.isNotEmpty);
    final summaryIndex = latestSaved < 0 ? history.length - 1 : latestSaved;
    final current = savedByMonth[summaryIndex];
    final gross = total(current, grossOf);
    final deduction = total(current, (r) => deductionsOf(r));
    final net = total(current, SavedPayrollAmounts.finalNetPay);
    final period = DateFormat('MMMM yyyy').format(history[summaryIndex]);
    final selectedPeriod = DateFormat('MMMM yyyy').format(month);
    final showingPriorMonth =
        latestSaved >= 0 && summaryIndex != history.length - 1;
    final trend = card(
        'Monthly Gross Payroll Amount',
        'Eight months ending $selectedPeriod',
        MonthlyGrossPayrollCards(
          months: history,
          values: savedByMonth
              .map((saved) => saved.isEmpty ? null : total(saved, grossOf))
              .toList(),
          highlightedIndex: latestSaved,
          onMonth: (index) {
            final d = history[index];
            details(
                context,
                '${DateFormat('MMM yy').format(d)} · saved payroll',
                ['Employee', 'Gross', 'Deductions', 'Net'],
                savedByMonth[index]
                    .map((r) => [
                          name(r),
                          money(grossOf(r)),
                          money(deductionsOf(r)),
                          money(SavedPayrollAmounts.finalNetPay(r))
                        ])
                    .toList());
          },
        ));
    final split = card(
        'Payroll Summary',
        '$period · ${current.length} saved payroll records',
        current.isEmpty
            ? empty('No saved payroll for this month.')
            : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                if (showingPriorMonth) ...[
                  Text(
                    'No saved payroll for $selectedPeriod. Showing $period.',
                    style: const TextStyle(color: adminMuted, fontSize: 12),
                  ),
                  const SizedBox(height: 12),
                ],
                _summaryAmount('Gross earnings', gross),
                const SizedBox(height: 14),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final netCard = _summaryAmount(
                      'Net pay',
                      net,
                      background: const Color(0xFFEAF3FC),
                    );
                    final deductionCard = _summaryAmount(
                      'Employee deductions',
                      deduction,
                      background: const Color(0xFFFAF1DF),
                    );
                    if (constraints.maxWidth < 285) {
                      return Column(
                        children: [
                          netCard,
                          const SizedBox(height: 10),
                          deductionCard
                        ],
                      );
                    }
                    return Row(
                      children: [
                        Expanded(child: netCard),
                        const SizedBox(width: 10),
                        Expanded(child: deductionCard),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 15),
                _payrollSplit(net, deduction),
                const Divider(height: 24),
                for (final category in <String, String>{
                  'EPF (employee)': 'epf_employee',
                  'SOCSO (employee)': 'socso_employee',
                  'EIS (employee)': 'eis_employee',
                  'PCB': 'pcb',
                  'Late deductions': 'late_deduction',
                  'Unpaid leave': 'unpaid_deduction',
                  'Zakat': 'zakat',
                  'Advance': 'advance'
                }.entries)
                  Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Row(children: [
                        Expanded(
                            child: Text(category.key,
                                style: const TextStyle(
                                    color: adminMuted, fontSize: 12))),
                        Text(
                            money(total(
                                current, (r) => number(r[category.value]))),
                            style:
                                const TextStyle(color: adminInk, fontSize: 12))
                      ])),
                const SizedBox(height: 12),
                Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                        onPressed: () => details(
                            context,
                            'Payroll detail · $period',
                            ['Employee', 'Gross', 'Deductions', 'Net'],
                            current
                                .map((r) => [
                                      name(r),
                                      money(grossOf(r)),
                                      money(deductionsOf(r)),
                                      money(SavedPayrollAmounts.finalNetPay(r))
                                    ])
                                .toList()),
                        icon: const Icon(Icons.open_in_new, size: 16),
                        label: const Text('View employee breakdown')))
              ]));
    return LayoutBuilder(
        builder: (_, c) => c.maxWidth < 1000
            ? Column(children: [trend, const SizedBox(height: 18), split])
            : Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Expanded(flex: 3, child: trend),
                const SizedBox(width: 18),
                Expanded(flex: 2, child: split)
              ]));
  }
}

/// Eight months of saved gross payroll, with month-to-month comparisons.
class MonthlyGrossPayrollCards extends StatefulWidget {
  const MonthlyGrossPayrollCards({
    super.key,
    required this.months,
    required this.values,
    required this.onMonth,
    required this.highlightedIndex,
  });

  final List<DateTime> months;
  final List<double?> values;
  final ValueChanged<int> onMonth;
  final int highlightedIndex;

  @override
  State<MonthlyGrossPayrollCards> createState() =>
      _MonthlyGrossPayrollCardsState();
}

class _MonthlyGrossPayrollCardsState extends State<MonthlyGrossPayrollCards> {
  DateTime? _selectedMonth;

  @override
  Widget build(BuildContext context) {
    final currency =
        NumberFormat.currency(locale: 'en_MY', symbol: 'RM ', decimalDigits: 2);
    final monthLabel = DateFormat('MMM yyyy');
    final comparisonMonth = DateFormat('MMM yy');
    const navy = Color(0xFF092653);
    const blue = Color(0xFF1458B8);
    const gap = 12.0;
    final months = widget.months;
    final values = widget.values;
    final selectedMonth = _selectedMonth;
    final selectedIndex =
        selectedMonth == null ? -1 : months.indexOf(selectedMonth);
    final activeIndex =
        selectedIndex >= 0 ? selectedIndex : widget.highlightedIndex;
    final activeValue = activeIndex < 0 ? null : values[activeIndex];
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth >= 620
            ? 4
            : constraints.maxWidth >= 280
                ? 2
                : 1;
        final width = (constraints.maxWidth - gap * (columns - 1)) / columns;

        Widget buildMonth(int index, double width) {
          final value = values[index];
          final previous = index > 0 ? values[index - 1] : null;
          final change = value != null && previous != null && previous > 0
              ? (value - previous) / previous * 100
              : null;
          final selected = index == activeIndex;
          final ink = selected ? Colors.white : adminInk;
          final muted = selected ? const Color(0xFFD7E6FF) : adminMuted;
          final accent = selected ? const Color(0xFFD7E6FF) : blue;
          const radius = BorderRadius.all(Radius.circular(14));

          return SizedBox(
            width: width,
            child: Material(
              color: selected
                  ? navy
                  : (value == null ? const Color(0xFFF4F6FA) : Colors.white),
              shape: RoundedRectangleBorder(
                borderRadius: radius,
                side: BorderSide(
                  color: selected ? navy : const Color(0xFFDBE4F1),
                ),
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => setState(() => _selectedMonth = months[index]),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(Icons.calendar_today_outlined,
                              size: 14, color: accent),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              monthLabel.format(months[index]),
                              style: TextStyle(
                                  color: ink, fontWeight: FontWeight.w700),
                            ),
                          ),
                          if (value != null)
                            Icon(Icons.chevron_right, size: 17, color: accent),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (value == null)
                        Text('No saved payroll', style: TextStyle(color: muted))
                      else
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          alignment: Alignment.centerLeft,
                          child: Text(
                            currency.format(value),
                            style: TextStyle(
                              color: ink,
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      const SizedBox(height: 8),
                      if (change != null)
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            DecoratedBox(
                              decoration: BoxDecoration(
                                color: const Color(0xFFE6F0FF),
                                borderRadius: BorderRadius.circular(5),
                              ),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 5, vertical: 3),
                                child: Text(
                                  '${change > 0 ? '+' : ''}${change.toStringAsFixed(1)}%',
                                  style: const TextStyle(
                                    color: blue,
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ),
                            Text(
                              'vs ${comparisonMonth.format(months[index - 1])}',
                              style: TextStyle(color: muted, fontSize: 11),
                            ),
                          ],
                        )
                      else
                        const SizedBox(height: 19),
                    ],
                  ),
                ),
              ),
            ),
          );
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF244D81), navy, Color(0xFF07182F)],
                ),
                boxShadow: const [
                  BoxShadow(
                      color: Color(0x3310294D),
                      blurRadius: 9,
                      offset: Offset(0, 4)),
                ],
                borderRadius: BorderRadius.circular(16),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (activeIndex >= 0)
                    Text(monthLabel.format(months[activeIndex]),
                        style: const TextStyle(color: Color(0xFFD7E6FF))),
                  const SizedBox(height: 4),
                  if (activeValue == null)
                    const Text('No saved payroll for this month.',
                        style: TextStyle(color: Colors.white))
                  else
                    TweenAnimationBuilder<double>(
                      tween: Tween(
                          begin: reduceMotion ? activeValue : 0.0,
                          end: activeValue),
                      duration: reduceMotion
                          ? Duration.zero
                          : const Duration(milliseconds: 520),
                      curve: Curves.easeOutCubic,
                      builder: (context, value, child) => Text(
                        currency.format(value),
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 32,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  if (activeValue != null)
                    TextButton(
                      onPressed: () => widget.onMonth(activeIndex),
                      style:
                          TextButton.styleFrom(foregroundColor: Colors.white),
                      child: const Text('View saved employee totals'),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            ExecutiveGrossChart(
              months: months,
              values: values,
              activeIndex: activeIndex,
              onSelect: (index) =>
                  setState(() => _selectedMonth = months[index]),
            ),
            const SizedBox(height: gap),
            Wrap(
              spacing: gap,
              runSpacing: gap,
              children: [
                for (var index = 0; index < months.length; index++)
                  buildMonth(index, width),
              ],
            ),
            const SizedBox(height: 12),
            const Text(
              'Select a month to compare gross payroll.',
              style: TextStyle(color: adminMuted, fontSize: 11),
            ),
          ],
        );
      },
    );
  }
}
