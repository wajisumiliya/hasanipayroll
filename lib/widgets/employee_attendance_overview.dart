import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/employee_attendance_summary.dart';

class EmployeeAttendanceOverview extends StatelessWidget {
  const EmployeeAttendanceOverview({
    super.key,
    required this.summary,
    required this.selectedMonth,
    required this.onPreviousMonth,
    required this.onNextMonth,
    required this.localTime,
    required this.refreshFailed,
    required this.onRetry,
  });

  final EmployeeAttendanceSummary? summary;
  final DateTime selectedMonth;
  final VoidCallback? onPreviousMonth, onNextMonth;
  final DateTime localTime;
  final bool refreshFailed;
  final VoidCallback onRetry;

  static const _navy = Color(0xFF082750);
  static const _blue = Color(0xFF075AB5);
  static const _green = Color(0xFF137344);

  String _hours(int minutes) => '${(minutes / 60).toStringAsFixed(2)} hrs';

  Widget _card(Widget child) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: const Color(0xFFF6FAFF),
          border: Border.all(color: const Color(0xFFD5E5F5)),
          borderRadius: BorderRadius.circular(18),
        ),
        child: child,
      );

  Widget _heading(String title) => Text(
        title,
        style: const TextStyle(
          color: _navy,
          fontSize: 16,
          fontWeight: FontWeight.w800,
        ),
      );

  Widget _metric(String title, IconData icon, Color color, String value) =>
      Container(
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 9),
        decoration: BoxDecoration(
          color: const Color(0xFFF0F7FF),
          border: Border.all(color: Colors.white),
          borderRadius: BorderRadius.circular(13),
          boxShadow: const [
            BoxShadow(
              color: Color(0x1F577DA6),
              blurRadius: 5,
              offset: Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          children: [
            Icon(icon, color: color, size: 23),
            const SizedBox(height: 4),
            Text(title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                    color: _navy, fontWeight: FontWeight.w600, fontSize: 12)),
            const SizedBox(height: 3),
            Text(value,
                textAlign: TextAlign.center,
                style: const TextStyle(
                    color: _navy, fontWeight: FontWeight.w800, fontSize: 15)),
          ],
        ),
      );

  Widget _submissionBanner(EmployeeAttendanceSummary data) {
    final next = data.nextCheckpoint;
    final today = DateTime(localTime.year, localTime.month, localTime.day);
    final dueLabel = next == null
        ? 'Month complete'
        : next.end.isBefore(today)
            ? 'Submission overdue'
            : 'Next submission';
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        gradient: const LinearGradient(colors: [_blue, _navy]),
        borderRadius: BorderRadius.circular(17),
      ),
      child: Row(children: [
        const Icon(Icons.event_available_outlined,
            color: Colors.white, size: 29),
        const SizedBox(width: 9),
        const Expanded(
            child: Text('Branch attendance update\nEvery 10 days',
                style: TextStyle(
                    color: Colors.white, fontWeight: FontWeight.w700))),
        const SizedBox(width: 8),
        Flexible(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            decoration: BoxDecoration(
              border: Border.all(color: const Color(0xFF9BC7F1)),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Column(children: [
              Text(dueLabel,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Colors.white, fontSize: 11)),
              if (next != null)
                Text(DateFormat('d MMM yyyy').format(next.end),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 12)),
            ]),
          ),
        ),
      ]),
    );
  }

  Widget _timeline(EmployeeAttendanceSummary data) => _card(
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          _heading('10-day submission status'),
          const SizedBox(height: 11),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final checkpoint in data.checkpoints)
              Expanded(child: _checkpoint(checkpoint)),
          ]),
        ]),
      );

  Widget _checkpoint(AttendanceSubmissionCheckpoint checkpoint) {
    final complete = checkpoint.isSubmitted;
    final partial = !complete && checkpoint.submittedDays > 0;
    final color = complete
        ? _green
        : partial
            ? const Color(0xFF8A530E)
            : const Color(0xFF526985);
    final status = complete
        ? 'Submitted'
        : partial
            ? '${checkpoint.submittedDays}/${checkpoint.totalDays} submitted'
            : 'Pending';
    return Column(children: [
      Icon(
          complete
              ? Icons.check_circle
              : partial
                  ? Icons.timelapse
                  : Icons.radio_button_unchecked,
          color: color,
          size: 23),
      const SizedBox(height: 4),
      Text(
          '${checkpoint.start.day}–${DateFormat('d MMM').format(checkpoint.end)}',
          textAlign: TextAlign.center,
          style: const TextStyle(color: _navy, fontSize: 12)),
      Text(status,
          textAlign: TextAlign.center,
          style: TextStyle(
              color: color, fontSize: 11, fontWeight: FontWeight.w700)),
    ]);
  }

  Widget _monthSelector() => _card(Row(children: [
        IconButton(
          tooltip: 'Previous attendance month',
          onPressed: onPreviousMonth,
          icon: const Icon(Icons.chevron_left),
        ),
        Expanded(
          child: Text(
            DateFormat('MMMM yyyy').format(selectedMonth),
            textAlign: TextAlign.center,
            style: const TextStyle(color: _navy, fontWeight: FontWeight.w800),
          ),
        ),
        IconButton(
          tooltip: 'Next attendance month',
          onPressed: onNextMonth,
          icon: const Icon(Icons.chevron_right),
        ),
      ]));

  @override
  Widget build(BuildContext context) {
    final data = summary;
    if (data == null) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _monthSelector(),
        const SizedBox(height: 10),
        _card(Row(children: [
          Expanded(
              child: Text(refreshFailed
                  ? 'Attendance summary temporarily unavailable.'
                  : 'Loading attendance summary…')),
          if (refreshFailed)
            TextButton(onPressed: onRetry, child: const Text('Retry')),
        ])),
      ]);
    }
    final through = data.through;
    final isCurrentMonth = data.monthStart.year == localTime.year &&
        data.monthStart.month == localTime.month;
    final coverage = through == null
        ? (isCurrentMonth
            ? 'Awaiting attendance from the start of the month'
            : 'No continuous submitted attendance from the start of this month')
        : '${DateFormat('dd').format(data.monthStart)}–${DateFormat('dd MMM yyyy').format(through)}';
    final available = through != null;
    final offLabel = data.offDays == 1 ? '1 day' : '${data.offDays} days';

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (isCurrentMonth) ...[
        _submissionBanner(data),
        const SizedBox(height: 10),
      ],
      _monthSelector(),
      const SizedBox(height: 10),
      _card(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _heading('Attendance Summary'),
        Text(coverage, style: const TextStyle(color: Color(0xFF425875))),
        const SizedBox(height: 10),
        LayoutBuilder(builder: (context, constraints) {
          final columns = constraints.maxWidth >= 280 &&
                  MediaQuery.textScalerOf(context).scale(12) < 17
              ? 3
              : 2;
          final width = (constraints.maxWidth - (columns - 1) * 6) / columns;
          final tiles = [
            _metric('Working Hours', Icons.schedule, _green,
                available ? _hours(data.workingMinutes) : '—'),
            _metric(
                'Break Hours',
                Icons.coffee_outlined,
                const Color(0xFF6039BC),
                available ? _hours(data.breakMinutes) : '—'),
            _metric('Late', Icons.access_time_filled, const Color(0xFFB12231),
                available ? '${data.lateMinutes} min' : '—'),
            _metric('OT (Approved)', Icons.more_time, const Color(0xFF9C4809),
                available ? _hours(data.approvedOtMinutes) : '—'),
            _metric(
                'Excess Break',
                Icons.timer_outlined,
                const Color(0xFF9C4809),
                available ? '${data.excessBreakMinutes} min' : '—'),
            _metric('OFF Days', Icons.free_breakfast_outlined, _blue,
                available ? offLabel : '—'),
          ];
          return Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final tile in tiles) SizedBox(width: width, child: tile)
            ],
          );
        }),
        if (data.hasIncompleteTiming)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text(
                'Some shift or break times are missing. Late and excess-break totals may be incomplete.',
                style: TextStyle(color: Color(0xFF614716), fontSize: 12)),
          ),
        if (refreshFailed)
          Row(children: [
            const Expanded(child: Text('Showing the last loaded summary.')),
            TextButton(onPressed: onRetry, child: const Text('Retry')),
          ]),
      ])),
      const SizedBox(height: 10),
      _timeline(data),
    ]);
  }
}
