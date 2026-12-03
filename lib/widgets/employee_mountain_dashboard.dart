import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/payroll.dart';
import '../services/login_habitat_scene.dart';
import 'animated_waterfall_scene.dart';
import 'employee_identity_card.dart';
import 'ramadan_countdown.dart';

/// Employee dashboard presentation. All payroll, privacy and navigation values
/// are supplied by the portal so this layout never recalculates payroll.
class EmployeeMountainDashboard extends StatelessWidget {
  const EmployeeMountainDashboard(
      {super.key,
      required this.employee,
      required this.now,
      required this.period,
      required this.gross,
      required this.deductions,
      required this.net,
      required this.status,
      required this.statusColor,
      required this.checkIn,
      required this.checkOut,
      required this.unread,
      required this.onNavigate,
      required this.isLocal,
      this.leaveRequestsEnabled = true,
      this.overtimeRequestsEnabled = true,
      this.onPayslip});
  final Employee employee;
  final DateTime now;
  final String period, gross, deductions, net, status, checkIn, checkOut;
  final Color statusColor;
  final int unread;
  final bool isLocal, leaveRequestsEnabled, overtimeRequestsEnabled;
  bool get _showLeave => isLocal && leaveRequestsEnabled;
  final ValueChanged<int> onNavigate;
  final VoidCallback? onPayslip;
  static const ink = Color(0xFF102B50), blue = Color(0xFF1764D5);

  Widget panel(Widget child) => Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
          gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Colors.white, Color(0xFFEAF4FF)]),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xFFD6E5F5)),
          boxShadow: const [
            BoxShadow(
                color: Color(0x0B123D70), blurRadius: 14, offset: Offset(0, 4))
          ]),
      child: child);
  Widget heading(String title) => Text(title,
      style: const TextStyle(
          color: ink, fontSize: 18, fontWeight: FontWeight.w800));
  Widget salary() =>
      panel(Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        heading(period),
        const SizedBox(height: 18),
        for (final entry in [
          ('Gross Earnings', gross, ink),
          ('Deductions', deductions, ink),
          ('Net Pay', net, const Color(0xFF16814C))
        ])
          Padding(
              padding: const EdgeInsets.symmetric(vertical: 7),
              child: Row(children: [
                Expanded(
                    child: Text(entry.$1,
                        style: const TextStyle(
                            color: Color(0xFF52647B), fontSize: 13))),
                Flexible(
                    child: FittedBox(
                        fit: BoxFit.scaleDown,
                        alignment: Alignment.centerRight,
                        child: Text(entry.$2,
                            maxLines: 1,
                            style: TextStyle(
                                color: entry.$3,
                                fontSize: 16,
                                fontWeight: FontWeight.w800))))
              ])),
        const SizedBox(height: 14),
        FilledButton.icon(
            onPressed: onPayslip,
            style: FilledButton.styleFrom(
                backgroundColor: blue,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10))),
            icon: const Icon(Icons.receipt_long_outlined, size: 18),
            label: Text(
                onPayslip == null ? 'No payslip available' : 'View Payslip')),
      ]));
  Widget leave() =>
      panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        heading('Annual Leave'),
        const SizedBox(height: 18),
        const Icon(Icons.event_available_outlined, color: blue, size: 28),
        const SizedBox(height: 12),
        Text(
            employee.annualLeaveBalance == null
                ? 'Not set'
                : '${NumberFormat('0.##').format(employee.annualLeaveBalance)} days',
            style: const TextStyle(
                fontSize: 20, color: ink, fontWeight: FontWeight.w800)),
      ]));
  Widget workday() =>
      panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: heading('Daily Workday')),
          const SizedBox(width: 12),
          OutlinedButton.icon(
              onPressed: () => onNavigate(2),
              icon: const Icon(Icons.calendar_month_outlined, size: 16),
              label: const Text('Attendance')),
        ]),
        const SizedBox(height: 14),
        LayoutBuilder(builder: (context, box) {
          final columns = box.maxWidth >= 650 ? 4 : 2;
          final metricWidth = (box.maxWidth - 24 * (columns - 1)) / columns;
          return Wrap(spacing: 24, runSpacing: 16, children: [
            for (final entry in [
              ('Status', status, statusColor),
              ('Check in', checkIn, ink),
              ('Check out', checkOut, ink),
              ('Notifications', '$unread unread', blue)
            ])
              SizedBox(
                  width: metricWidth,
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(entry.$1,
                            style: const TextStyle(
                                fontSize: 12, color: Color(0xFF65758B))),
                        const SizedBox(height: 8),
                        Text(entry.$2,
                            style: TextStyle(
                                fontSize: 13,
                                color: entry.$3,
                                fontWeight: FontWeight.w700))
                      ])),
          ]);
        }),
      ]));
  Widget quick() =>
      panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        heading('Quick Access'),
        const SizedBox(height: 14),
        LayoutBuilder(builder: (context, box) {
          final entries = [
            ('Payslips', Icons.description_outlined, 1),
            ('Attendance', Icons.calendar_month_outlined, 2),
            if (overtimeRequestsEnabled) ('OT Request', Icons.more_time_outlined, 6),
            if (_showLeave) ('Leave', Icons.flight_takeoff_outlined, 3),
            ('Bank Info', Icons.account_balance_outlined, 4),
            ('Password', Icons.lock_outline, 5)
          ];
          final columns = box.maxWidth >= 900
              ? entries.length
              : box.maxWidth >= 580
                  ? 3
                  : 2;
          final width = (box.maxWidth - 12 * (columns - 1)) / columns;
          return Wrap(spacing: 12, runSpacing: 12, children: [
            for (final entry in entries)
              SizedBox(
                  width: width,
                  child: OutlinedButton(
                      onPressed: () => onNavigate(entry.$3),
                      style: OutlinedButton.styleFrom(
                          backgroundColor: Colors.white.withValues(alpha: .7),
                          foregroundColor: blue,
                          padding: const EdgeInsets.symmetric(
                              vertical: 18, horizontal: 6),
                          side: const BorderSide(color: Color(0xFFD3E3F5)),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12))),
                      child: Column(children: [
                        Icon(entry.$2, size: 25),
                        const SizedBox(height: 8),
                        Text(entry.$1,
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                                color: ink,
                                fontSize: 12,
                                fontWeight: FontWeight.w600))
                      ])))
          ]);
        }),
      ]));
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
        final compact = box.maxWidth < 760;
        return ColoredBox(
            color: const Color(0xFFF3F8FE),
            child: SingleChildScrollView(
                padding: EdgeInsets.all(compact ? 14 : 24),
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Container(
                          clipBehavior: Clip.antiAlias,
                          decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(18)),
                          child: Stack(children: [
                            Positioned.fill(
                                child: AnimatedWaterfallScene(
                                    scene: loginHabitatScene(instant: now),
                                    alignment: const Alignment(0, -.25))),
                            Positioned.fill(
                                child: DecoratedBox(
                                    decoration: BoxDecoration(
                                        gradient: LinearGradient(colors: [
                              Colors.white.withValues(alpha: .94),
                              Colors.white.withValues(alpha: .20)
                            ])))),
                            Padding(
                                padding: EdgeInsets.all(compact ? 22 : 28),
                                child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text('Your workday, at a glance.',
                                          style: TextStyle(
                                              fontSize: compact ? 24 : 28,
                                              fontWeight: FontWeight.w800,
                                              color: ink)),
                                      const SizedBox(height: 12),
                                      Row(children: [
                                        const Icon(
                                            Icons.calendar_today_outlined,
                                            size: 17,
                                            color: ink),
                                        const SizedBox(width: 9),
                                        Expanded(
                                            child: Text(
                                                DateFormat('EEEE, d MMMM yyyy')
                                                    .format(malaysiaTime(now)),
                                                style: const TextStyle(
                                                    color: ink, fontSize: 13)))
                                      ]),
                                    ])),
                          ])),
                      const SizedBox(height: 20),
                      if (compact) ...[
                        EmployeeIdentityCard(
                            employee: employee, mountainStyle: true),
                        const SizedBox(height: 16),
                        salary(),
                        const SizedBox(height: 16),
                        workday(),
                        const SizedBox(height: 16),
                        const RamadanCountdown(),
                        if (_showLeave) ...[
                          const SizedBox(height: 16),
                          leave(),
                        ],
                      ] else ...[
                        Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                  flex: 6,
                                  child: EmployeeIdentityCard(
                                      employee: employee, mountainStyle: true)),
                              const SizedBox(width: 18),
                              Expanded(flex: 5, child: salary())
                            ]),
                        const SizedBox(height: 18),
                        Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(flex: 4, child: workday()),
                              const SizedBox(width: 18),
                              const Expanded(flex: 3, child: RamadanCountdown()),
                            ]),
                        if (_showLeave) ...[
                          const SizedBox(height: 16),
                          leave(),
                        ],
                      ],
                      const SizedBox(height: 18),
                      quick(),
                    ])));
      });
}
