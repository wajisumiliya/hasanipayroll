import 'dart:math' as math;
import 'attendance_status_report_button.dart';
import 'increment_report_button.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:printing/printing.dart';
import '../services/app_service.dart';
import '../services/increment_eligibility_service.dart';
import 'modern_admin_overview.dart';
import 'executive_dashboard_depth.dart';

class AdminActivityCards extends StatelessWidget {
  const AdminActivityCards(
      {super.key,
      required this.month,
      required this.branch,
      required this.employees,
      required this.payroll,
      required this.activity,
      required this.onMonth,
      required this.onLate,
      required this.onPayroll,
      this.referenceDate,
      this.lateOnly = false,
      this.showCelebrations = true,
      this.branchLabels = const {}});
  final DateTime month;
  final String? branch;
  final List<Map<String, dynamic>> employees, payroll;
  final Future<Map<String, dynamic>> activity;
  final ValueChanged<DateTime> onMonth;
  final VoidCallback onLate, onPayroll;
  final DateTime? referenceDate;
  final bool lateOnly;
  final bool showCelebrations;
  final Map<String, String> branchLabels;
  static const ink = Color(0xFF0B1A3C), muted = Color(0xFF3C587F);
  static const pink = Color(0xFFFF214B),
      green = Color(0xFF00A96F),
      gold = Color(0xFFF3A000),
      blue = Color(0xFF0876FF);
  static String canonical(dynamic v) => '${v ?? ''}'.trim().toUpperCase();
  static String employeeId(Map r) => canonical(r['employee_id'] ?? r['id']);
  static double number(dynamic v) =>
      double.tryParse('$v'.replaceAll(',', '')) ?? 0;
  bool matches(Map r) =>
      branch == null || canonical(r['branch_id']) == canonical(branch);
  bool active(Map r) => canonical(r['is_active']) == 'TRUE';
  DateTime get today {
    final now =
        referenceDate ?? DateTime.now().toUtc().add(const Duration(hours: 8));
    return DateTime(now.year, now.month, now.day);
  }

  List<Map<String, dynamic>> get people =>
      employees.where((r) => matches(r) && active(r)).toList();
  DateTime? date(Map r, List<String> keys) {
    for (final key in keys) {
      final value = DateTime.tryParse('${r[key] ?? ''}');
      if (value != null) return value;
    }
    return null;
  }

  // Today through the fifth following day, including cross-month/year events.
  List<Map<String, dynamic>> occasions(bool anniversary) {
    final result = <Map<String, dynamic>>[];
    final start = today;
    for (final e in people) {
      final original = date(
          e,
          anniversary
              ? ['joining_date', 'joiningDate']
              : ['birthday', 'date_of_birth']);
      if (original == null || original.isAfter(start)) continue;
      DateTime occurrence(int year) {
        final last = DateTime(year, original.month + 1, 0).day;
        return DateTime(year, original.month, math.min(original.day, last));
      }

      var event = occurrence(start.year);
      if (event.isBefore(start)) event = occurrence(start.year + 1);
      final days = event.difference(start).inDays;
      final years = event.year - original.year;
      if (days > 5 || (anniversary && years < 1)) continue;
      result.add({
        ...e,
        'event': event,
        'original': original,
        'days': days,
        'years': years
      });
    }
    result.sort(
        (a, b) => (a['event'] as DateTime).compareTo(b['event'] as DateTime));
    return result;
  }

  // Active staff only; vacation and departed staff are excluded.
  List<Map<String, dynamic>> increments() {
    final result = <Map<String, dynamic>>[];
    for (final e in people) {
      final status = canonical(e['employment_status']);
      if (status.isNotEmpty && status != 'ACTIVE') continue;
      final snapshot = e['_increment_eligibility'] is Map
          ? e['_increment_eligibility'] as Map
          : null;
      final current = e['inc_details'];
      final recorded = IncrementEligibilityService.recordedMonth(current);
      final selected = DateTime(month.year, month.month);
      if (IncrementEligibilityService.recordedMonth(
              snapshot?['applied_inc_details']) ==
          selected) continue;
      final useSnapshot =
          snapshot != null && recorded != null && recorded.isAfter(selected);
      final previousBasis = snapshot?['inc_details_before'];
      final previousJoining = snapshot?['joining_date_before'];
      final basis = useSnapshot ? previousBasis : current;
      final joining = useSnapshot ? previousJoining : e['joining_date'];
      final schedule = IncrementEligibilityService.dueForMonth(basis, month,
          joiningDate: joining);
      if (schedule == null) continue;
      final salary = e['_salary_defaults'] is Map
          ? Map<String, dynamic>.from(e['_salary_defaults'] as Map)
          : e;
      double? salaryValue(String key) {
        final value = double.tryParse('${salary[key] ?? ''}');
        return value != null && value.isFinite && value >= 0 ? value : null;
      }

      const allowanceFields = [
        'elaun_kedatangan',
        'elaun_perkhidmatan',
        'elaun_kerajinan',
        'elaun_makanan'
      ];
      final totalAllowances = allowanceFields.any(salary.containsKey)
          ? allowanceFields.fold<double>(
              0, (sum, key) => sum + (salaryValue(key) ?? 0))
          : null;
      result.add({
        ...e,
        'basic_salary': salaryValue('basic_salary'),
        'total_allowances': totalAllowances,
        'event': schedule.dueMonth,
        'last_event': schedule.lastMonth,
        'eligibility_joining_date': joining,
        'eligibility_basis': basis ?? '',
      });
    }
    result.sort((a, b) => canonical(a['name']).compareTo(canonical(b['name'])));
    return result;
  }

  static List<Map<String, dynamic>> arrivals(Map r) =>
      (r['events'] as List? ?? [])
          .whereType<Map>()
          .where((e) => e['type'] == 'arrival')
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
  static int issueCount(Map row, String type) {
    final field = type == 'arrival' ? 'arrival_count' : 'break_count';
    if (row[field] != null) return number(row[field]).toInt();
    return (row['events'] as List? ?? [])
        .whereType<Map>()
        .where((e) => e['type'] == type)
        .length;
  }

  static int combinedCount(Map row) =>
      issueCount(row, 'arrival') + issueCount(row, 'break');
  static double? issueMinutes(Map row, String type) {
    final events = (row['events'] as List? ?? [])
        .whereType<Map>()
        .where((e) => e['type'] == type)
        .toList();
    if (events.isEmpty && issueCount(row, type) > 0) return null;
    if (events.any((e) => e['minutes'] == null)) return null;
    return events.fold<double>(0, (sum, e) => sum + number(e['minutes']));
  }

  static String recordedMinutesLabel(Map row, String type) {
    final events = (row['events'] as List? ?? [])
        .whereType<Map>()
        .where((e) => e['type'] == type)
        .toList();
    final known = events.where((e) => e['minutes'] != null).toList();
    if (known.isEmpty && issueCount(row, type) > 0) return 'Not recorded';
    final total = known.fold<double>(0, (sum, e) => sum + number(e['minutes']));
    final partial =
        known.length < issueCount(row, type) || known.length < events.length;
    return '${total.toStringAsFixed(0)} min${partial ? ' (partial)' : ''}';
  }

  static double? lateMinutes(Map row) => issueMinutes(row, 'arrival');
  static String minutesLabel(double? value) =>
      value == null ? '—' : '${value.toStringAsFixed(0)} min';
  static String hours(double? minutes) =>
      minutes == null ? '—' : '${(minutes / 60).toStringAsFixed(2)} h';
  String name(Map r) => '${r['name'] ?? r['employee_name'] ?? employeeId(r)}';
  String position(Map r) =>
      '${r['position'] ?? r['designation'] ?? r['job_title'] ?? '—'}';
  String initials(Map r) => name(r)
      .trim()
      .split(RegExp(r'\s+'))
      .where((s) => s.isNotEmpty)
      .take(2)
      .map((s) => s[0])
      .join()
      .toUpperCase();
  Future<void> chooseMonth(BuildContext context) async {
    final selected = await showDatePicker(
        context: context,
        initialDate: DateTime(month.year, month.month),
        firstDate: DateTime(2000),
        lastDate: DateTime(2100, 12, 31),
        helpText: 'Select payroll month');
    if (selected != null) onMonth(DateTime(selected.year, selected.month));
  }

  Widget avatar(Map row, Color color) {
    final url = '${row['photo_url'] ?? row['profile_photo_url'] ?? ''}';
    final uri = Uri.tryParse(url);
    return CircleAvatar(
        radius: 18,
        backgroundColor: color.withValues(alpha: .13),
        child: uri != null && uri.scheme == 'https'
            ? ClipOval(
                child: Image.network(url,
                    width: 36,
                    height: 36,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => Text(initials(row),
                        style: const TextStyle(
                            fontSize: 12, fontWeight: FontWeight.bold))))
            : Text(initials(row),
                style: const TextStyle(
                    fontSize: 12, fontWeight: FontWeight.w800, color: ink)));
  }

  Widget badge(String value, Color color) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
      decoration: BoxDecoration(
          color: color.withValues(alpha: .10),
          borderRadius: BorderRadius.circular(18)),
      child: Text(value,
          style: TextStyle(
              color: color, fontSize: 12, fontWeight: FontWeight.w700)));
  void lateDetails(BuildContext context, Map<String, dynamic> row) {
    final events = (row['events'] as List? ?? [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList()
      ..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
    showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
                title: Text('${name(row)} · ${combinedCount(row)} occurrences'),
                content: SizedBox(
                    width: 680,
                    child: SingleChildScrollView(
                        child: SingleChildScrollView(
                            scrollDirection: Axis.horizontal,
                            child: DataTable(
                                columns: ['Date', 'Issue', 'Excess minutes']
                                    .map((v) => DataColumn(label: Text(v)))
                                    .toList(),
                                rows: events
                                    .map((e) => DataRow(
                                            cells: [
                                          '${e['date']}',
                                          e['type'] == 'arrival'
                                              ? 'Main late'
                                              : 'Excess break',
                                          '${e['minutes'] ?? 'Not recorded'}'
                                        ].map((v) => DataCell(Text(v))).toList()))
                                    .toList())))),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Close'))
                ]));
  }

  Widget recordsTable(
          BuildContext context,
          List<Map<String, dynamic>> rows,
          List<String> headers,
          List<String> Function(Map<String, dynamic>) values,
          Color color,
          {bool late = false,
          bool increments = false}) =>
      LayoutBuilder(
          builder: (_, c) => SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: SizedBox(
                  width: math.max(c.maxWidth, 620),
                  child: Column(children: [
                    Container(
                        height: 32,
                        decoration: BoxDecoration(
                            color: const Color(0xFFF2F5FA),
                            borderRadius: BorderRadius.circular(9)),
                        child: Row(children: [
                          const SizedBox(
                              width: 34,
                              child: Text('#',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: ink))),
                          for (final title in [
                            'Employee',
                            'Position',
                            ...headers
                          ])
                            Expanded(
                                flex: title == 'Employee' ? 3 : 2,
                                child: Text(title,
                                    style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                        color: ink)))
                        ])),
                    for (var i = 0; i < rows.length; i++)
                      Padding(
                          padding: EdgeInsets.only(top: late ? 4 : 0),
                          child: Material(
                              color: Colors.white
                                  .withValues(alpha: late ? .85 : .2),
                              shape: RoundedRectangleBorder(
                                  borderRadius:
                                      BorderRadius.circular(late ? 10 : 0),
                                  side: BorderSide(
                                      color: late
                                          ? color.withValues(alpha: .09)
                                          : const Color(0xFFF1F4F8))),
                              child: InkWell(
                                  onTap: late
                                      ? () => lateDetails(context, rows[i])
                                      : null,
                                  borderRadius: BorderRadius.circular(10),
                                  child: SizedBox(
                                      height: late ? 49 : 47,
                                      child: Row(children: [
                                        SizedBox(
                                            width: 34,
                                            child: Text('${i + 1}',
                                                textAlign: TextAlign.center,
                                                style: const TextStyle(
                                                    color: ink, fontSize: 12))),
                                        Expanded(
                                            flex: 3,
                                            child: Row(children: [
                                              avatar(rows[i], color),
                                              const SizedBox(width: 9),
                                              Expanded(
                                                  child: Column(
                                                      mainAxisAlignment:
                                                          MainAxisAlignment
                                                              .center,
                                                      crossAxisAlignment:
                                                          CrossAxisAlignment
                                                              .start,
                                                      children: [
                                                    Text(employeeId(rows[i]),
                                                        maxLines: 1,
                                                        overflow: TextOverflow
                                                            .ellipsis,
                                                        style: const TextStyle(
                                                            fontWeight:
                                                                FontWeight.w800,
                                                            color: ink,
                                                            fontSize: 12)),
                                                    Text(name(rows[i]),
                                                        maxLines: 1,
                                                        overflow: TextOverflow
                                                            .ellipsis,
                                                        style: const TextStyle(
                                                            color: muted,
                                                            fontSize: 12))
                                                  ]))
                                            ])),
                                        Expanded(
                                            flex: 2,
                                            child: Text(
                                                late
                                                    ? '${position(rows[i])}\n${branchLabels[canonical(rows[i]["branch_id"])] ?? rows[i]["branch_id"] ?? "—"}'
                                                    : position(rows[i]),
                                                maxLines: 2,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                    color: muted,
                                                    fontSize: 11))),
                                        for (var cell = 0;
                                            cell < values(rows[i]).length;
                                            cell++)
                                          Expanded(
                                              flex: 2,
                                              child: Align(
                                                  alignment:
                                                      Alignment.centerLeft,
                                                  child: (late && cell == 0) ||
                                                          (!increments &&
                                                              cell == 1 &&
                                                              !late)
                                                      ? badge(
                                                          values(rows[i])[cell],
                                                          color)
                                                      : Text(
                                                          values(rows[i])[cell],
                                                          style: TextStyle(
                                                              color:
                                                                  increments &&
                                                                          cell ==
                                                                              0
                                                                      ? green
                                                                      : muted,
                                                              fontSize: 12,
                                                              fontWeight: increments &&
                                                                      cell == 0
                                                                  ? FontWeight
                                                                      .w700
                                                                  : FontWeight
                                                                      .w400))))
                                      ])))))
                  ]))));
  void showAll(
      BuildContext context,
      String title,
      List<Map<String, dynamic>> rows,
      List<String> headers,
      List<String> Function(Map<String, dynamic>) values,
      Color color,
      {bool late = false,
      bool increments = false}) {
    showDialog<void>(
        context: context,
        builder: (context) => Dialog(
            child: ConstrainedBox(
                constraints:
                    const BoxConstraints(maxWidth: 1100, maxHeight: 650),
                child: Padding(
                    padding: const EdgeInsets.all(20),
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
                                onPressed: () => Navigator.pop(context),
                                icon: const Icon(Icons.close))
                          ]),
                          Expanded(
                              child: SingleChildScrollView(
                                  child: recordsTable(
                                      context, rows, headers, values, color,
                                      late: late, increments: increments)))
                        ])))));
  }

  Widget stats(List<(IconData, String, String, Color)> entries) =>
      LayoutBuilder(builder: (_, c) {
        final columns = c.maxWidth < 450 ? 2 : 4;
        final width = (c.maxWidth - (columns - 1) * 10) / columns;
        return Wrap(
            spacing: 10,
            runSpacing: 8,
            children: entries
                .map((e) => Container(
                    width: width,
                    height: 64,
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: .65),
                        borderRadius: BorderRadius.circular(11),
                        border: Border.all(color: e.$4.withValues(alpha: .08))),
                    child: Row(children: [
                      Container(
                          padding: const EdgeInsets.all(6),
                          decoration: BoxDecoration(
                              color: e.$4.withValues(alpha: .05),
                              shape: BoxShape.circle),
                          child: Icon(e.$1, color: e.$4, size: 24)),
                      const SizedBox(width: 7),
                      Expanded(
                          child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                            SizedBox(
                                height: 24,
                                child: FittedBox(
                                    fit: BoxFit.scaleDown,
                                    alignment: Alignment.centerLeft,
                                    child: Text(e.$2,
                                        style: const TextStyle(
                                            fontSize: 20,
                                            height: 1,
                                            fontWeight: FontWeight.w800,
                                            color: ink)))),
                            const SizedBox(height: 3),
                            Flexible(
                                child: Tooltip(
                                    message: e.$3,
                                    child: Text(e.$3,
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                            fontSize: 9,
                                            height: 1.1,
                                            color: muted))))
                          ]))
                    ])))
                .toList());
      });
  Widget _employeeFlashCards(
    BuildContext context,
    List<Map<String, dynamic>> rows,
    List<String> headers,
    List<String> Function(Map<String, dynamic>) values,
    Color color, {
    required bool late,
  }) {
    const gap = 10.0;
    return LayoutBuilder(
      builder: (context, constraints) {
        final columns =
            ((constraints.maxWidth + gap) / 255).floor().clamp(1, 4);
        final width = (constraints.maxWidth - gap * (columns - 1)) / columns;
        return Wrap(
          spacing: gap,
          runSpacing: gap,
          children: [
            for (final row in rows)
              SizedBox(
                width: width,
                child: Material(
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(color: color.withValues(alpha: .2)),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: late ? () => lateDetails(context, row) : null,
                    child: Container(
                      decoration: BoxDecoration(
                        border:
                            Border(left: BorderSide(color: color, width: 3)),
                      ),
                      padding: const EdgeInsets.all(11),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              avatar(row, color),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(employeeId(row),
                                        style: const TextStyle(
                                          color: ink,
                                          fontWeight: FontWeight.w800,
                                          fontSize: 14,
                                        )),
                                    Text(name(row),
                                        style: const TextStyle(
                                          color: ink,
                                          fontSize: 13,
                                        )),
                                  ],
                                ),
                              ),
                              if (late)
                                Icon(Icons.chevron_right,
                                    color: color, size: 18),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            late
                                ? '${position(row)} · ${branchLabels[canonical(row['branch_id'])] ?? row['branch_id'] ?? '—'}'
                                : position(row),
                            style: const TextStyle(color: muted, fontSize: 11),
                          ),
                          const Divider(height: 16),
                          Wrap(
                            spacing: 12,
                            runSpacing: 8,
                            children: [
                              if (late) ...[
                                _flashMetric(
                                  'Occurrences',
                                  '${combinedCount(row)} (M${issueCount(row, 'arrival')}/B${issueCount(row, 'break')})',
                                  color,
                                ),
                                _flashMetric(
                                    'Late minutes',
                                    recordedMinutesLabel(row, 'arrival'),
                                    color),
                                _flashMetric('Excess break',
                                    recordedMinutesLabel(row, 'break'), color),
                              ] else
                                for (final entry in values(row).asMap().entries)
                                  _flashMetric(
                                      headers[entry.key], entry.value, color),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _flashMetric(String label, String value, Color color) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(value,
              style: TextStyle(
                color: color,
                fontSize: 15,
                fontWeight: FontWeight.w800,
              )),
          Text(label, style: const TextStyle(color: muted, fontSize: 11)),
        ],
      );

  Widget card(BuildContext context,
      {required String title,
      required String subtitle,
      required Color color,
      required IconData icon,
      required List<(IconData, String, String, Color)> totals,
      required List<Map<String, dynamic>>? rows,
      required List<String> headers,
      required List<String> Function(Map<String, dynamic>) values,
      required String note,
      bool late = false,
      bool increments = false,
      bool upcoming = false}) {
    final flashCards = late || increments;
    final compactEmpty =
        !showCelebrations && !lateOnly && late && rows != null && rows.isEmpty;
    final preview = Padding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: upcoming ? 260 : 0),
            child: rows == null
                ? const Center(
                    child: Text('Report data unavailable. Refresh to retry.'))
                : rows.isEmpty
                    ? Container(
                        padding:
                            EdgeInsets.symmetric(vertical: upcoming ? 0 : 22),
                        decoration: BoxDecoration(
                          color: color.withValues(alpha: .05),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Center(
                          child: Text(
                            upcoming
                                ? 'No events in the next 5 days.'
                                : increments
                                    ? 'No eligible employees for ${DateFormat('MMMM yyyy').format(month)}.'
                                    : compactEmpty
                                        ? 'No employees reached 3 occurrences this month.'
                                        : 'No matching records for this month.',
                            style: const TextStyle(color: muted, fontSize: 12),
                          ),
                        ),
                      )
                    : flashCards
                        ? _employeeFlashCards(
                            context,
                            rows.take(5).toList(),
                            headers,
                            values,
                            color,
                            late: late,
                          )
                        : recordsTable(context, rows.take(5).toList(), headers,
                            values, color)));
    final chip = OutlinedButton.icon(
        onPressed: upcoming ? null : () => chooseMonth(context),
        style: OutlinedButton.styleFrom(
            foregroundColor: color,
            disabledForegroundColor: color,
            backgroundColor: color.withValues(alpha: .035),
            side: BorderSide(color: color.withValues(alpha: .15)),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14)),
        icon: Icon(Icons.calendar_month, size: 17, color: color),
        label: Row(mainAxisSize: MainAxisSize.min, children: [
          Text(DateFormat('MMMM yyyy').format(upcoming ? today : month),
              style:
                  const TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
          const SizedBox(width: 8),
          Icon(Icons.keyboard_arrow_down, size: 17, color: color)
        ]));
    final heading = Row(children: [
      if (!showCelebrations && !lateOnly)
        ExecutiveMedallion(icon: icon, color: color, size: 52)
      else
        Container(
            width: 66,
            height: 66,
            decoration: BoxDecoration(
                shape: BoxShape.circle, color: color.withValues(alpha: .09)),
            child: Icon(icon, color: color, size: 35)),
      const SizedBox(width: 12),
      Expanded(
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title,
            key: ValueKey('activity-heading-$title'),
            style: const TextStyle(
                fontSize: 21, fontWeight: FontWeight.w800, color: ink)),
        const SizedBox(height: 3),
        Text(subtitle, style: const TextStyle(fontSize: 12, color: muted))
      ]))
    ]);
    return Container(
        decoration: !showCelebrations && !lateOnly
            ? executiveSurface(accent: color)
            : BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: color.withValues(alpha: .15)),
                color: flashCards ? Colors.white : null,
                gradient: flashCards
                    ? null
                    : LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [Colors.white, color.withValues(alpha: .025)],
                      )),
        child: Material(
            type: MaterialType.transparency,
            child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 20, vertical: 8),
                      child: LayoutBuilder(
                          builder: (_, c) => c.maxWidth >= 630
                              ? Row(children: [
                                  Expanded(child: heading),
                                  const SizedBox(width: 10),
                                  chip
                                ])
                              : Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                      heading,
                                      Align(
                                          alignment: Alignment.centerRight,
                                          child: chip)
                                    ]))),
                  Divider(height: 1, color: color.withValues(alpha: .08)),
                  if (!compactEmpty)
                    Padding(
                        padding: const EdgeInsets.fromLTRB(20, 12, 20, 10),
                        child: stats(totals)),
                  if (compactEmpty) const SizedBox(height: 10),
                  if (increments &&
                      !showCelebrations &&
                      rows != null &&
                      rows.isNotEmpty)
                    ExpansionTile(
                      title:
                          Text('Preview eligible employees (${rows.length})'),
                      tilePadding: const EdgeInsets.symmetric(horizontal: 20),
                      shape: const Border(),
                      collapsedShape: const Border(),
                      expansionAnimationStyle:
                          MediaQuery.disableAnimationsOf(context)
                              ? AnimationStyle.noAnimation
                              : const AnimationStyle(
                                  duration: Duration(milliseconds: 280),
                                  curve: Curves.easeOutCubic,
                                ),
                      children: [preview],
                    )
                  else
                    preview,
                  if (compactEmpty) const SizedBox(height: 12),
                  if (!compactEmpty)
                    Padding(
                        padding: const EdgeInsets.fromLTRB(20, 10, 16, 14),
                        child: Row(children: [
                          Expanded(
                              child: increments
                                  ? ExpansionTile(
                                      tilePadding: EdgeInsets.zero,
                                      title: const Text('Eligibility rules'),
                                      children: [
                                        Text(note,
                                            style: const TextStyle(
                                                color: muted, fontSize: 11)),
                                      ],
                                    )
                                  : Container(
                                      padding: const EdgeInsets.all(11),
                                      decoration: BoxDecoration(
                                          borderRadius:
                                              BorderRadius.circular(11),
                                          color: color.withValues(alpha: .065)),
                                      child: Row(children: [
                                        Icon(Icons.info,
                                            color: color, size: 21),
                                        const SizedBox(width: 9),
                                        Expanded(
                                            child: Text(note,
                                                style: TextStyle(
                                                    fontSize: 11,
                                                    color: color)))
                                      ]))),
                          const SizedBox(width: 8),
                          TextButton(
                              onPressed: rows == null
                                  ? null
                                  : () => showAll(context, title, rows, headers,
                                      values, color,
                                      late: late, increments: increments),
                              style:
                                  TextButton.styleFrom(foregroundColor: color),
                              child: Row(children: [
                                const Text('View All',
                                    style: TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 13)),
                                const SizedBox(width: 5),
                                const Icon(Icons.arrow_forward, size: 18)
                              ]))
                        ])),
                  if (increments)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                      child: Wrap(spacing: 10, runSpacing: 8, children: [
                        IncrementReportButton(
                            month: month, branch: branch, comparison: false),
                        IncrementReportButton(
                            month: month, branch: branch, comparison: true),
                      ]),
                    ),
                  if (late)
                    Padding(
                        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                        child: Wrap(spacing: 10, runSpacing: 8, children: [
                          LateAttendancePrintButton(
                              month: month,
                              branch: branch,
                              employeeIds:
                                  rows?.map(employeeId).toSet().toList()),
                          for (final status in ['MC', 'UNPAID', 'OT'])
                            AttendanceStatusReportButton(
                                month: month,
                                branch: branch,
                                status: status,
                                employeeIds:
                                    employees.map(employeeId).toSet().toList()),
                        ])),
                ])));
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
      future: activity,
      builder: (_, snapshot) {
        final metrics = AdminOverviewMetrics(
            employees: employees,
            activity: snapshot.data ?? {},
            branch: branch);
        final byId = {for (final e in employees) employeeId(e): e};
        final late = metrics.lateRows
            ?.where((r) => combinedCount(r) >= 3)
            .map((r) => {...?byId[employeeId(r)], ...r})
            .toList()
          ?..sort((a, b) => combinedCount(b).compareTo(combinedCount(a)));
        final inc = increments(),
            birthdays = occasions(false),
            anniversaries = occasions(true);
        final count = people.length;
        final totalDays =
            late?.fold<int>(0, (sum, r) => sum + combinedCount(r));
        final rate = late == null || count == 0
            ? '—'
            : '${(late.length / count * 100).toStringAsFixed(1)}%';
        final totalBasic =
            inc.fold<double>(0, (sum, r) => sum + number(r['basic_salary']));
        final totalAllowances = inc.fold<double>(
            0, (sum, r) => sum + number(r['total_allowances']));
        String money(double value) => NumberFormat.currency(
                locale: 'en_MY', symbol: 'RM ', decimalDigits: 2)
            .format(value);
        List<(IconData, String, String, Color)> eventStats(
            List<Map<String, dynamic>> rows, bool anniversary) {
          final start = today;
          final endOfWeek = start.add(Duration(days: 7 - start.weekday));
          return [
            (
              anniversary ? Icons.groups : Icons.cake,
              '${rows.length}',
              anniversary ? 'Upcoming Anniversaries' : 'Upcoming Birthdays',
              anniversary ? blue : gold
            ),
            (
              anniversary ? Icons.workspace_premium : Icons.card_giftcard,
              '${rows.where((r) => !(r['event'] as DateTime).isAfter(endOfWeek)).length}',
              'This Week',
              anniversary ? blue : gold
            ),
            (
              Icons.calendar_month,
              '${rows.where((r) => (r['event'] as DateTime).month == start.month).length}',
              'This Month',
              anniversary ? blue : gold
            ),
            (
              Icons.groups,
              '$count',
              'Total Employees',
              anniversary ? blue : gold
            )
          ];
        }

        final cards = [
          card(context,
              title: 'Attendance Late (3 and above)',
              subtitle: 'Main late + excess breaks: 3 or more occurrences',
              color: pink,
              icon: Icons.alarm,
              totals: [
                (
                  Icons.groups,
                  '${late?.length ?? '—'}',
                  'Total Late (≥3)',
                  pink
                ),
                (
                  Icons.warning,
                  '${totalDays ?? '—'}',
                  'Total Occurrences',
                  pink
                ),
                (
                  Icons.person,
                  '$count',
                  'Total Employees',
                  const Color(0xFF008CB5)
                ),
                (Icons.pie_chart, rate, 'Late Rate', gold)
              ],
              rows: late,
              headers: ['Main + Break', 'Late Minutes'],
              values: (r) => [
                    '${combinedCount(r)} (M${issueCount(r, 'arrival')}/B${issueCount(r, 'break')})',
                    'Main ${recordedMinutesLabel(r, 'arrival')}\nBreak ${recordedMinutesLabel(r, 'break')}'
                  ],
              note: late == null
                  ? 'Late attendance data unavailable.'
                  : 'Showing ${math.min(5, late.length)} of ${late.length} employees · ${late.map((r) => canonical(r["branch_id"])).toSet().length} branches · 3+ main + break occurrences.',
              late: true),
          card(context,
              title: 'Increment List',
              subtitle: 'Employees eligible for this payroll month',
              color: green,
              icon: Icons.trending_up,
              totals: [
                (Icons.groups, '${inc.length}', 'Employees Eligible', green),
                (
                  Icons.payments,
                  inc.any((r) => r['basic_salary'] == null)
                      ? 'Not set'
                      : money(totalBasic),
                  'Total Basic Salary',
                  green
                ),
                (
                  Icons.trending_up,
                  inc.any((r) => r['total_allowances'] == null)
                      ? 'Not set'
                      : money(totalAllowances),
                  'Total Allowances',
                  const Color(0xFF00BEAA)
                ),
                (
                  Icons.calendar_month,
                  inc.isEmpty
                      ? '—'
                      : DateFormat('MMM-yy').format(month).toUpperCase(),
                  'Report Month',
                  blue
                )
              ],
              rows: inc,
              headers: [
                'Eligibility Basis',
                'Eligible From',
                'Basic Salary',
                'Total Allowances'
              ],
              values: (r) => [
                    canonical(r['eligibility_basis']).isEmpty
                        ? 'Joined ${r['eligibility_joining_date']?.toString().split('T').first ?? '—'}'
                        : '${r['eligibility_basis']}',
                    DateFormat('MMM-yy')
                        .format(r['event'] as DateTime)
                        .toUpperCase(),
                    r['basic_salary'] == null
                        ? 'Not set'
                        : money(number(r['basic_salary'])),
                    r['total_allowances'] == null
                        ? 'Not set'
                        : money(number(r['total_allowances']))
                  ],
              note:
                  'Eligibility Basis uses the latest recorded increment for the selected month. Employees already awarded an increment are removed from the pending list. Eligible From is six months later. Overdue awards remain eligible through month ten after the last increment. Blank inc_details uses six or more months of service for employees who joined from 1 January 2026. Active employees only. Salary and allowances come from salary defaults.',
              increments: true),
          if (showCelebrations && !lateOnly)
            card(context,
                title: 'Upcoming Birthdays',
                subtitle: 'Employees celebrating their birthday',
                color: gold,
                icon: Icons.cake,
                totals: eventStats(birthdays, false),
                rows: birthdays,
                headers: ['Birthday', 'Days Left'],
                values: (r) => [
                      DateFormat('d MMM yyyy').format(r['event'] as DateTime),
                      r['days'] == 0 ? 'Today' : '${r['days']} days'
                    ],
                note: 'Shows upcoming birthdays within the next 5 days.',
                upcoming: true),
          if (showCelebrations && !lateOnly)
            card(context,
                title: 'Work Anniversary',
                subtitle: 'Employees celebrating their service anniversary',
                color: blue,
                icon: Icons.star,
                totals: eventStats(anniversaries, true),
                rows: anniversaries,
                headers: ['Joined Date', 'Years'],
                values: (r) => [
                      DateFormat('d MMM yyyy')
                          .format(r['original'] as DateTime),
                      '${r['years']} years'
                    ],
                note: 'Shows work anniversaries within the next 5 days.',
                upcoming: true)
        ];
        if (lateOnly) return cards.first;
        final useFullWidth =
            !showCelebrations && (late == null || late.isEmpty || inc.isEmpty);
        return LayoutBuilder(
            builder: (_, c) => Wrap(spacing: 16, runSpacing: 12, children: [
                  for (final item in cards)
                    SizedBox(
                        width: c.maxWidth >= 1100 && !useFullWidth
                            ? (c.maxWidth - 16) / 2
                            : c.maxWidth,
                        child: item)
                ]));
      });
}

class LateAttendancePrintButton extends StatefulWidget {
  const LateAttendancePrintButton(
      {super.key,
      required this.month,
      required this.branch,
      required this.employeeIds});
  final DateTime month;
  final String? branch;
  final List<String>? employeeIds;
  @override
  State<LateAttendancePrintButton> createState() =>
      _LateAttendancePrintButtonState();
}

class _LateAttendancePrintButtonState extends State<LateAttendancePrintButton> {
  bool busy = false;
  Future<void> printReport() async {
    final month = widget.month, branch = widget.branch;
    final employeeIds = widget.employeeIds;
    if (employeeIds == null) return;
    setState(() => busy = true);
    try {
      final bytes = await AppService.instance.loadLateReportExport(
          month: month,
          format: 'pdf',
          branchId: branch,
          attendanceSummary: true,
          employeeIds: employeeIds);
      if (!mounted) return;
      await Printing.layoutPdf(
          name: 'Late_Attendance_${DateFormat('yyyy_MM').format(month)}.pdf',
          dynamicLayout: false,
          onLayout: (_) async => bytes);
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text('Unable to print late attendance report: $error')));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
      onPressed: busy || widget.employeeIds == null ? null : printReport,
      icon: busy
          ? const SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(strokeWidth: 2))
          : const Icon(Icons.print, size: 18),
      label: Text(busy ? 'Preparing PDF…' : 'Print PDF'),
      style:
          OutlinedButton.styleFrom(foregroundColor: AdminActivityCards.pink));
}
