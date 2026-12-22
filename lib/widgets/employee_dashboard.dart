import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/employee_attendance_summary.dart';
import '../models/payroll.dart';
import 'employee_attendance_overview.dart';
import 'employee_photo.dart';
import 'ramadan_countdown.dart';

class EmployeeDashboard extends StatelessWidget {
  const EmployeeDashboard({
    super.key,
    required this.employee,
    required this.localTime,
    required this.attendance,
    required this.attendanceSummary,
    required this.attendanceSummaryMonth,
    required this.onPreviousAttendanceMonth,
    required this.onNextAttendanceMonth,
    required this.attendanceSummaryFailed,
    required this.onRetryAttendance,
    required this.payrollPeriod,
    required this.netPay,
    required this.overtimeRequestsEnabled,
    required this.menu,
    required this.notifications,
    required this.salaryVisibility,
    required this.onAttendance,
    required this.onLeave,
    required this.onOvertime,
    required this.onPayslips,
    required this.onProfile,
    required this.onBank,
    required this.onDocuments,
    required this.onMore,
    required this.onRefresh,
    this.onLatestPayslip,
    this.webReload,
  });

  final Employee employee;
  final EmployeeAttendanceSummary? attendanceSummary;
  final DateTime attendanceSummaryMonth;
  final VoidCallback? onPreviousAttendanceMonth, onNextAttendanceMonth;
  final bool attendanceSummaryFailed;
  final VoidCallback onRetryAttendance;
  final DateTime localTime;
  final String attendance, payrollPeriod, netPay;
  final bool overtimeRequestsEnabled;
  final Widget menu, notifications, salaryVisibility;
  final Widget? webReload;
  final VoidCallback onAttendance,
      onOvertime,
      onPayslips,
      onProfile,
      onBank,
      onDocuments,
      onMore;
  final Future<void> Function() onRefresh;
  final VoidCallback? onLeave, onLatestPayslip;

  static const _navy = Color(0xFF082750);
  static const _blue = Color(0xFF075AB5);

  Widget _watermark({required bool header}) => Positioned.fill(
        child: IgnorePointer(
          child: CustomPaint(
            painter: _DashboardWave(header: header),
          ),
        ),
      );

  Widget _header() {
    final branch = attendanceSummary?.branch.trim();
    final hour = localTime.hour;
    final greeting = hour < 12
        ? 'Good morning'
        : hour < 18
            ? 'Good afternoon'
            : 'Good evening';
    return DecoratedBox(
      decoration: const BoxDecoration(color: _navy),
      child: Stack(
        children: [
          Positioned.fill(
            child: Image.asset('assets/login_office_background.png',
                fit: BoxFit.cover,
                alignment: Alignment.centerRight,
                excludeFromSemantics: true),
          ),
          const Positioned.fill(
            child: DecoratedBox(
                decoration: BoxDecoration(
              gradient: LinearGradient(colors: [
                Color(0xFA06234A),
                Color(0xBF06234A),
                Color(0x4806234A)
              ]),
            )),
          ),
          _watermark(header: true),
          SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 7, 12, 31),
              child: Column(children: [
                Row(children: [
                  menu,
                  if (webReload != null) const SizedBox(width: 48),
                  Expanded(
                    child: Column(children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(5),
                        child: Image.asset('assets/hasani_books_logo_card.jpg',
                            width: 172, semanticLabel: 'Hasani Books'),
                      ),
                      const Text('PAYROLL',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 3.5,
                          )),
                    ]),
                  ),
                  if (webReload != null) webReload!,
                  notifications,
                ]),
                const SizedBox(height: 15),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Row(children: [
                    DecoratedBox(
                      decoration: const BoxDecoration(
                          color: Colors.white, shape: BoxShape.circle),
                      child: Padding(
                        padding: const EdgeInsets.all(2),
                        child: EmployeePhoto(
                          name: employee.name,
                          photoUrl: employee.photoUrl,
                          radius: 30,
                          backgroundColor: const Color(0xFFE0F0FF),
                          foregroundColor: _navy,
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                        child: DefaultTextStyle(
                      style: const TextStyle(color: Colors.white),
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(greeting),
                            const SizedBox(height: 3),
                            Text(employee.name,
                                style: const TextStyle(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w800,
                                )),
                            const SizedBox(height: 3),
                            Text('Employee ID • ${employee.employeeId}'),
                            if (branch != null && branch.isNotEmpty) ...[
                              const SizedBox(height: 3),
                              Text('Branch • $branch'),
                            ],
                          ]),
                    )),
                  ]),
                ),
              ]),
            ),
          ),
        ],
      ),
    );
  }

  Widget _payroll() => ClipRRect(
        borderRadius: BorderRadius.circular(22),
        child: DecoratedBox(
          decoration: const BoxDecoration(
            gradient: LinearGradient(colors: [_blue, _navy]),
          ),
          child: Stack(children: [
            _watermark(header: false),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
              child: Row(children: [
                const Icon(Icons.account_balance_wallet_outlined,
                    size: 33, color: Colors.white),
                const SizedBox(width: 13),
                Expanded(
                  child: DefaultTextStyle(
                    style: const TextStyle(color: Colors.white),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Payroll Overview',
                              style: TextStyle(
                                  fontWeight: FontWeight.w700, fontSize: 16)),
                          const SizedBox(height: 3),
                          Text(payrollPeriod),
                          if (netPay.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Semantics(
                              label: 'Net pay',
                              child: Text(netPay,
                                  style: const TextStyle(
                                      fontSize: 25,
                                      fontWeight: FontWeight.w800)),
                            ),
                          ],
                        ]),
                  ),
                ),
                if (netPay.isNotEmpty) salaryVisibility,
              ]),
            ),
          ]),
        ),
      );

  Widget _tile(String label, IconData icon, Color color, VoidCallback? onTap,
          {String? detail}) =>
      Material(
        color: const Color(0xFFF7FBFF),
        elevation: 2,
        shadowColor: const Color(0x557699BE),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFFD6E6F7)),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: EdgeInsets.symmetric(
                vertical: detail == null ? 10 : 13, horizontal: 4),
            child: Column(children: [
              Icon(icon, color: color, size: detail == null ? 23 : 29),
              const SizedBox(height: 6),
              Text(label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: _navy,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  )),
              if (detail != null) ...[
                const SizedBox(height: 4),
                Text(detail,
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: _navy, fontSize: 11)),
              ],
            ]),
          ),
        ),
      );

  Widget _tileRow(List<Widget> tiles) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (var i = 0; i < tiles.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(child: tiles[i]),
          ],
        ],
      );

  Widget _overview() => LayoutBuilder(builder: (context, constraints) {
        final attendancePanel = EmployeeAttendanceOverview(
          summary: attendanceSummary,
          selectedMonth: attendanceSummaryMonth,
          onPreviousMonth: onPreviousAttendanceMonth,
          onNextMonth: onNextAttendanceMonth,
          localTime: localTime,
          refreshFailed: attendanceSummaryFailed,
          onRetry: onRetryAttendance,
        );
        final payAndCountdown = Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _payroll(),
            const SizedBox(height: 12),
            const RamadanCountdown(),
          ],
        );

        if (constraints.maxWidth >= 820) {
          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(flex: 3, child: attendancePanel),
              const SizedBox(width: 14),
              Expanded(flex: 2, child: payAndCountdown),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            attendancePanel,
            const SizedBox(height: 12),
            payAndCountdown,
          ],
        );
      });

  @override
  Widget build(BuildContext context) {
    final leave = employee.annualLeaveBalance;
    return RefreshIndicator(
      onRefresh: onRefresh,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        child: Column(children: [
          _header(),
          Transform.translate(
            offset: const Offset(0, -15),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 0, 14, 2),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _overview(),
                    const SizedBox(height: 12),
                    _tileRow([
                      _tile('Attendance', Icons.event_available_outlined, _blue,
                          onAttendance,
                          detail: attendance),
                      _tile(
                        'Annual Leave Balance',
                        Icons.beach_access_outlined,
                        const Color(0xFF147B4A),
                        onLeave,
                        detail: leave == null
                            ? 'Balance unavailable'
                            : '${NumberFormat('0.##').format(leave)} days left',
                      ),
                      if (overtimeRequestsEnabled)
                        _tile('OT Request', Icons.timer_outlined,
                            const Color(0xFFAA4D09), onOvertime,
                            detail: 'Submit request'),
                    ]),
                    const SizedBox(height: 4),
                    Column(children: [
                      Row(children: [
                        const Icon(Icons.bolt_outlined, size: 21, color: _navy),
                        const SizedBox(width: 4),
                        const Expanded(
                            child: Text('Quick Access',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                  color: _navy,
                                ))),
                        TextButton(
                            onPressed: onMore, child: const Text('View all ›')),
                      ]),
                      _tileRow([
                        _tile('Payslip', Icons.description_outlined,
                            const Color(0xFF6243BF), onPayslips),
                        _tile(
                            'Profile', Icons.person_outline, _blue, onProfile),
                        _tile('Bank Info', Icons.account_balance_outlined,
                            const Color(0xFF087783), onBank),
                        _tile('Documents', Icons.folder_outlined,
                            const Color(0xFFAA4D09), onDocuments),
                      ]),
                    ]),
                    if (onLatestPayslip != null) ...[
                      const SizedBox(height: 12),
                      Material(
                        color: const Color(0xFFDCE9FF),
                        borderRadius: BorderRadius.circular(16),
                        clipBehavior: Clip.antiAlias,
                        child: ListTile(
                          leading: const Icon(Icons.receipt_long_outlined,
                              color: _blue),
                          title: const Text('Latest published payslip',
                              style: TextStyle(fontWeight: FontWeight.w800)),
                          subtitle: Text(payrollPeriod),
                          trailing:
                              const Icon(Icons.chevron_right, color: _blue),
                          onTap: onLatestPayslip,
                        ),
                      ),
                    ],
                  ]),
            ),
          ),
        ]),
      ),
    );
  }
}

class _DashboardWave extends CustomPainter {
  const _DashboardWave({required this.header});
  final bool header;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final wave = Path()
      ..moveTo(0, h * (header ? .82 : .94))
      ..cubicTo(w * .43, h, w * .62, h * .94, w, h * .6)
      ..lineTo(w, h)
      ..lineTo(0, h)
      ..close();
    canvas.drawPath(
        wave,
        Paint()
          ..shader = const LinearGradient(colors: [
            Color(0x604CBFFF),
            Color(0x181B66C5),
            Color(0x8048BDFF),
          ]).createShader(Offset.zero & size));
  }

  @override
  bool shouldRepaint(_DashboardWave oldDelegate) =>
      oldDelegate.header != header;
}
