import '../widgets/employee_dashboard.dart';
import '../widgets/employee_mountain_dashboard.dart';
import '../widgets/employee_bank_information.dart';
import '../services/login_habitat_scene.dart';
import '../services/notification_service.dart';
import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:printing/printing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/employee_attendance_summary.dart';
import '../models/payroll.dart';
import '../services/app_service.dart';
import '../screens/attendance_dialog.dart';
import '../services/pdf_service.dart';
import '../services/payslip_download_service.dart';
import 'employee_ot_request_page.dart';
import 'employee_leave_request_page.dart';
import 'login_screen.dart';
import 'supabase_service.dart';
import 'ea_forms_page.dart';
import '../widgets/employee_photo.dart';
import '../widgets/employee_payslips.dart';
import '../widgets/app_reload_button.dart';
import '../widgets/premium_portal_sidebar.dart';
import '../utils/app_reload.dart';

class EmployeePortal extends StatefulWidget {
  const EmployeePortal({super.key});

  @override
  State<EmployeePortal> createState() => _EmployeePortalState();
}

class _EmployeePortalState extends State<EmployeePortal>
    with SingleTickerProviderStateMixin {
  final AppService service = AppService.instance;

  int tab = 0;
  VoidCallback? _unregisterAutoReload;
  bool _mobileShowsEaForms = false;
  bool _showFinancialDetails = false;
  late final AnimationController _birthdayController;
  Timer? _birthdayCelebrationTimer;
  Timer? _notificationRefreshTimer;
  Timer? _payrollRefreshTimer;
  bool _showBirthdayCelebration = false;
  List<Map<String, dynamic>> _notifications = const [];
  bool _notificationsLoading = false;
  bool _leaveRequestsEnabled = false;
  bool _overtimeRequestsEnabled = false;
  bool get _showLeaveRequests => _leaveRequestsEnabled && _isLocalEmployee;

  bool _payrollLoading = false;
  EmployeeAttendanceSummary? _attendanceSummary;
  Future<void>? _attendanceSummaryRequest;
  bool _attendanceSummaryFailed = false;
  DateTime? _selectedAttendanceSummaryMonth;
  int _attendanceSummaryGeneration = 0;

  DateTime get _currentSummaryMonth {
    final now = malaysiaTime(DateTime.now());
    return DateTime(now.year, now.month);
  }

  DateTime get _attendanceSummaryMonth =>
      _selectedAttendanceSummaryMonth ?? _currentSummaryMonth;

  bool get _usesAndroidLayout =>
      defaultTargetPlatform == TargetPlatform.android;
  bool get _isAndroid => !kIsWeb && _usesAndroidLayout;
  bool get _usesSharedDashboard => kIsWeb || _usesAndroidLayout;
  bool _checkingSalaryIncrease = false;

  @override
  void initState() {
    super.initState();
    if (kIsWeb) {
      _unregisterAutoReload = registerPayrollAutoReload(() =>
          mounted && tab == 0 && ModalRoute.of(context)?.isCurrent == true);
    }
    _birthdayController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 5200),
    );
    if (!_usesSharedDashboard && _isBirthdayToday) {
      _showBirthdayCelebration = true;
      _birthdayController.repeat();
      _birthdayCelebrationTimer = Timer(const Duration(seconds: 15), () {
        if (!mounted) return;
        _birthdayController.stop();
        setState(() => _showBirthdayCelebration = false);
      });
    }
    _loadEmployeeNotifications();
    unawaited(_loadEmployeeRequestFeatures());
    _subscribeToPayroll();
    unawaited(_refreshPayroll());
    if (_usesSharedDashboard) unawaited(_refreshAttendanceSummary());
    _notificationRefreshTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _loadEmployeeNotifications(),
    );
  }

  void _subscribeToPayroll() {
    if (employeeId.isEmpty) return;
    // Neon payroll changes are read through the authenticated Node API.
    // Until a Neon event stream is available, refresh while the portal is
    // open rather than subscribing to the old Supabase payroll table.
    _payrollRefreshTimer = Timer.periodic(const Duration(minutes: 2), (_) {
      if (mounted && !_payrollLoading) {
        unawaited(_refreshPayroll());
      }
      if (mounted && _usesSharedDashboard && tab == 0) {
        unawaited(_refreshAttendanceSummary());
      }
    });
  }

  void _shiftAttendanceSummaryMonth(int offset) {
    final selected = _attendanceSummaryMonth;
    final next = DateTime(selected.year, selected.month + offset);
    final current = _currentSummaryMonth;
    if (next.year < 2000 || next.isAfter(current)) return;
    setState(() {
      _selectedAttendanceSummaryMonth = next == current ? null : next;
      _attendanceSummary = null;
      _attendanceSummaryFailed = false;
      _attendanceSummaryRequest = null;
    });
    unawaited(_refreshAttendanceSummary());
  }

  Future<void> _refreshAttendanceSummary() {
    final active = _attendanceSummaryRequest;
    if (active != null) return active;
    final generation = ++_attendanceSummaryGeneration;
    return _attendanceSummaryRequest = _loadAttendanceSummary(
      _attendanceSummaryMonth,
      generation,
    ).whenComplete(() {
      if (generation == _attendanceSummaryGeneration) {
        _attendanceSummaryRequest = null;
      }
    });
  }

  Future<void> _loadAttendanceSummary(DateTime month, int generation) async {
    try {
      final summary = await service.loadEmployeeAttendanceSummary(month);
      if (!mounted || generation != _attendanceSummaryGeneration) return;
      setState(() {
        _attendanceSummary = summary;
        _attendanceSummaryFailed = false;
      });
    } catch (_) {
      if (mounted && generation == _attendanceSummaryGeneration) {
        setState(() => _attendanceSummaryFailed = true);
      }
    }
  }

  Future<void> _refreshPayroll() async {
    if (_payrollLoading || employeeId.isEmpty) return;
    if (mounted) setState(() => _payrollLoading = true);
    try {
      await service.loadCurrentEmployeePayrollFromSupabase(employeeId);
      await _maybeShowSalaryIncreaseCelebration();
    } catch (error) {
      debugPrint('Unable to refresh employee payroll: $error');
    } finally {
      if (mounted) setState(() => _payrollLoading = false);
    }
  }

  Future<void> _maybeShowSalaryIncreaseCelebration() async {
    if (_checkingSalaryIncrease || !mounted) return;
    _checkingSalaryIncrease = true;
    try {
      final history = records.where((record) => record.isPublished).toList()
        ..sort((a, b) => b.period.compareTo(a.period));
      if (history.length < 2) return;

      final current = history[0];
      final previous = history[1];
      final currentAllowances =
          current.elaunKedatangan + current.elaunPerkhidmatan;
      final previousAllowances =
          previous.elaunKedatangan + previous.elaunPerkhidmatan;
      final increase = currentAllowances - previousAllowances;
      if (increase <= 0.004) return;

      final preferenceKey =
          'salary_increase_seen_${employeeId}_${DateFormat('yyyy_MM').format(current.period)}';
      final preferences = await SharedPreferences.getInstance();
      if (preferences.getBool(preferenceKey) == true || !mounted) return;
      await preferences.setBool(preferenceKey, true);
      if (!mounted) return;

      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
          backgroundColor: const Color(0xFFF4F9FF),
          title: const Column(
            children: [
              Text('🎉', style: TextStyle(fontSize: 54)),
              SizedBox(height: 8),
              Text(
                'Congratulations!',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: Color(0xFF08255F),
                  fontWeight: FontWeight.w900,
                ),
              ),
            ],
          ),
          content: Text(
            'Your monthly allowance has increased by '
            'RM ${NumberFormat('#,##0.00').format(increase)} starting from '
            '${DateFormat('MMMM yyyy').format(current.period)}.',
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 16, height: 1.5),
          ),
          actionsAlignment: MainAxisAlignment.center,
          actions: [
            FilledButton.icon(
              onPressed: () => Navigator.pop(dialogContext),
              icon: const Icon(Icons.celebration_outlined),
              label: const Text('Thank you'),
            ),
          ],
        ),
      );
    } finally {
      _checkingSalaryIncrease = false;
    }
  }

  Future<void> _loadEmployeeRequestFeatures() async {
    try {
      final data = await service.loadEmployeeRequestFeatures();
      if (!mounted || data['ok'] != true) return;
      setState(() {
        _leaveRequestsEnabled = data['leave'] == true;
        _overtimeRequestsEnabled = data['overtime'] == true;
      });
    } catch (_) {
      // Requests remain disabled when the server configuration is unavailable.
    }
  }

  void _selectTab(int value) {
    if (value == 3 && !_showLeaveRequests ||
        value == 6 && !_overtimeRequestsEnabled) return;
    setState(() => tab = value);
    if (value == 1) unawaited(_refreshPayroll());
    if (value == 0 && _usesSharedDashboard)
      unawaited(_refreshAttendanceSummary());
  }

  Future<void> _loadEmployeeNotifications() async {
    if (employeeId.isEmpty || _notificationsLoading) return;
    _notificationsLoading = true;
    try {
      final rows = await SupabaseService.getEmployeeNotifications(employeeId);
      if (mounted) setState(() => _notifications = rows);
    } catch (_) {
      // Notification loading is best-effort; do not expose provider details.
    } finally {
      _notificationsLoading = false;
    }
  }

  int get _unreadNotificationCount =>
      _notifications.where((row) => row['is_read'] != true).length;

  Widget _notificationButton({Color color = const Color(0xFF08255F)}) {
    final count = _unreadNotificationCount;
    return IconButton(
      tooltip: 'Notifications',
      onPressed: _showNotifications,
      icon: count == 0
          ? Icon(Icons.notifications_outlined, color: color)
          : Badge(
              label: Text(count > 99 ? '99+' : '$count'),
              child: Icon(Icons.notifications_outlined, color: color),
            ),
    );
  }

  Future<void> _showNotifications() async {
    await _loadEmployeeNotifications();
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(sheetContext).height * .68,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 12, 12),
                child: Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Notifications',
                        style: TextStyle(
                          fontSize: 21,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed: () async {
                        await _loadEmployeeNotifications();
                        if (sheetContext.mounted) Navigator.pop(sheetContext);
                        if (mounted) _showNotifications();
                      },
                      icon: const Icon(Icons.refresh),
                    ),
                  ],
                ),
              ),
              Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: 20, vertical: 6),
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.notifications_active_outlined),
                  label: const Text('Enable notifications on this device'),
                  onPressed: () async {
                    final result =
                        await NotificationService.enableDeviceNotifications();
                    if (!mounted) return;
                    ScaffoldMessenger.of(this.context).showSnackBar(
                      SnackBar(content: Text(result)),
                    );
                  },
                ),
              ),
              const Divider(height: 1),
              Expanded(
                child: _notifications.isEmpty
                    ? const Center(child: Text('No notifications yet.'))
                    : ListView.separated(
                        itemCount: _notifications.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (_, index) {
                          final item = _notifications[index];
                          final read = item['is_read'] == true;
                          final title =
                              item['title']?.toString() ?? 'Notification';
                          final type =
                              item['notification_type']?.toString() ?? '';
                          return ListTile(
                            tileColor: read
                                ? null
                                : const Color(0xFF1976E9)
                                    .withValues(alpha: .06),
                            leading: CircleAvatar(
                              backgroundColor: const Color(0xFF1976E9)
                                  .withValues(alpha: .10),
                              child: Icon(
                                type == 'payslip' || type == 'payroll'
                                    ? Icons.receipt_long_outlined
                                    : type == 'increment'
                                        ? Icons.trending_up_outlined
                                        : title.toLowerCase().contains('leave')
                                            ? Icons.flight_takeoff_outlined
                                            : Icons.more_time_outlined,
                                color: const Color(0xFF08255F),
                              ),
                            ),
                            title: Text(
                              title,
                              style: TextStyle(
                                fontWeight:
                                    read ? FontWeight.w600 : FontWeight.w900,
                              ),
                            ),
                            subtitle: Text(item['body']?.toString() ?? ''),
                            trailing: read
                                ? null
                                : const Icon(
                                    Icons.circle,
                                    size: 9,
                                    color: Color(0xFF1976E9),
                                  ),
                            onTap: () async {
                              await SupabaseService
                                  .markEmployeeNotificationRead(
                                notificationId: item['id'].toString(),
                                employeeId: employeeId,
                              );
                              if (!mounted || !sheetContext.mounted) return;
                              Navigator.pop(sheetContext);
                              item['is_read'] = true;
                              final destination = type == 'payslip' ||
                                      type == 'payroll' ||
                                      type == 'increment'
                                  ? 1
                                  : title.toLowerCase().contains('leave')
                                      ? 3
                                      : 6;
                              _selectTab(destination);
                            },
                          );
                        },
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void dispose() {
    _unregisterAutoReload?.call();
    _birthdayCelebrationTimer?.cancel();
    _notificationRefreshTimer?.cancel();
    _payrollRefreshTimer?.cancel();
    _birthdayController.dispose();
    super.dispose();
  }

  void _toggleFinancialDetails() {
    setState(() => _showFinancialDetails = !_showFinancialDetails);
  }

  String _moneyText(double value) {
    if (!_showFinancialDetails) return 'RM ••••••';
    return 'RM ${NumberFormat('#,##0.00').format(value)}';
  }

  Widget _financialVisibilityButton({Color? color}) {
    return IconButton(
      onPressed: _toggleFinancialDetails,
      tooltip: _showFinancialDetails
          ? 'Hide salary and bank details'
          : 'Show salary and bank details',
      icon: Icon(
        _showFinancialDetails
            ? Icons.visibility_off_outlined
            : Icons.visibility_outlined,
        color: color,
      ),
    );
  }

  _EmployeeDailyTheme get _dailyTheme =>
      _EmployeeDailyTheme.forWeekday(DateTime.now().weekday);

  DateTime _attendanceMonth = DateTime(
    DateTime.now().year,
    DateTime.now().month,
  );

  /// =============================================================
  /// CURRENT EMPLOYEE
  /// =============================================================

  Employee? get employee => service.currentEmployee;

  bool get _isForeignEmployee =>
      employee?.address.toUpperCase().contains('FRN') == true;

  bool get _isLocalEmployee => !_isForeignEmployee;

  bool get _isBirthdayToday {
    final birthday = employee?.birthday;
    if (birthday == null) return false;
    final today = DateTime.now();
    return birthday.month == today.month && birthday.day == today.day;
  }

  String get employeeId => service.currentUser?.employeeId ?? '';

  List<PayrollRecord> get records {
    if (employeeId.isEmpty) {
      return [];
    }

    return service.employeePayroll(employeeId);
  }

  /// =============================================================
  /// LOGOUT
  /// =============================================================

  Future<void> logout() async {
    await service.logout();

    if (!mounted) return;

    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (route) => false,
    );
  }

  /// =============================================================
  /// BUILD
  /// =============================================================

  @override
  Widget build(BuildContext context) {
    if (employee == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Employee Portal')),
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.person_off_outlined,
                size: 60,
                color: Colors.grey,
              ),
              const SizedBox(height: 16),
              Text(
                'Employee information not found.',
                style: TextStyle(
                  color: tab == 0 ? Colors.white : Colors.black87,
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: logout,
                child: const Text('Back to Login'),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      body: LayoutBuilder(
        builder: (context, constraints) {
          final useMobileNavigation = _usesSharedDashboard &&
              constraints.maxWidth < (kIsWeb ? 1024 : 700);
          final portal = useMobileNavigation
              ? _dashboardMobile()
              : constraints.maxWidth >= 1024
                  ? _desktop()
                  : _mobile();
          return _showBirthdayCelebration && tab == 0
              ? _birthdayDashboardFrame(portal)
              : portal;
        },
      ),
    );
  }

  Widget _birthdayDashboardFrame(Widget portal) {
    return AnimatedBuilder(
      animation: _birthdayController,
      child: portal,
      builder: (context, child) {
        final progress = _birthdayController.value;
        final size = MediaQuery.sizeOf(context);
        return Stack(
          fit: StackFit.expand,
          children: [
            child!,
            IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      const Color(0xFFFFD166).withValues(alpha: .08),
                      const Color(0xFFED1C24).withValues(alpha: .06),
                      const Color(0xFF7C3AED).withValues(alpha: .08),
                    ],
                  ),
                ),
              ),
            ),
            IgnorePointer(
              child: Stack(
                children: [
                  for (var index = 0; index < 42; index++)
                    Positioned(
                      left: (index * 97.0) % size.width,
                      top: (((progress + index * .047) % 1) *
                              (size.height + 90)) -
                          60,
                      child: Transform.rotate(
                        angle: (progress * math.pi * 2) + index,
                        child: Text(
                          const ['🎉', '✨', '🎊', '⭐', '🎈', '🎁'][index % 6],
                          style: TextStyle(fontSize: 16.0 + (index % 5) * 4),
                        ),
                      ),
                    ),
                  Positioned(
                    top: size.width >= 1024 ? 88 : 74,
                    left: size.width >= 1024 ? 280 : 18,
                    right: 18,
                    child: Center(
                      child: Transform.scale(
                        scale: .97 +
                            ((math.sin(progress * math.pi * 2) + 1) / 2) * .03,
                        child: Container(
                          constraints: const BoxConstraints(maxWidth: 560),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 22,
                            vertical: 12,
                          ),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFED1C24), Color(0xFF7C3AED)],
                            ),
                            borderRadius: BorderRadius.circular(99),
                            border: Border.all(color: Colors.white, width: 2),
                            boxShadow: const [
                              BoxShadow(
                                color: Color(0x44000000),
                                blurRadius: 18,
                                offset: Offset(0, 8),
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const Text('🎂', style: TextStyle(fontSize: 26)),
                              const SizedBox(width: 10),
                              Flexible(
                                child: Text(
                                  'Happy Birthday, ${employee!.name}!',
                                  maxLines: size.width < 600 ? 3 : 2,
                                  overflow: TextOverflow.visible,
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: size.width < 600 ? 14 : 18,
                                    height: 1.15,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              const Text('🎈', style: TextStyle(fontSize: 26)),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  // =============================================================
  // DESKTOP
  // =============================================================

  Widget _desktop() {
    final dailyTheme = _dailyTheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: _isBirthdayToday
              ? const [Color(0xFFFFF3D6), Color(0xFFFFE4EA), Color(0xFFEDE4FF)]
              : dailyTheme.pageBackground,
        ),
      ),
      child: Row(
        children: [
          _desktopSidebar(),
          Expanded(
            child: Column(
              children: [
                if (!_usesSharedDashboard || tab != 0) _desktopTopBar(),
                Expanded(
                  child: DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: tab == 0
                            ? (_isBirthdayToday
                                ? const [
                                    Color(0xFFFFF3D6),
                                    Color(0xFFFFE4EA),
                                    Color(0xFFEDE4FF),
                                  ]
                                : const [
                                    Color(0xFFF3F8FF),
                                    Color(0xFFFFFFFF),
                                  ])
                            : [
                                dailyTheme.surfaceTint.withValues(alpha: .96),
                                const Color(0xFFF5F7FB),
                              ],
                      ),
                    ),
                    child: _page(),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // =============================================================
  // DESKTOP SIDEBAR
  // =============================================================

  Widget _desktopSidebar() {
    PremiumPortalSidebarItem item(String label, IconData icon, int index) =>
        PremiumPortalSidebarItem(
          label: label,
          icon: icon,
          selected: tab == index,
          onTap: () => _selectTab(index),
        );
    return PremiumPortalSidebar(
      portalLabel: 'Employee Portal',
      mountainStyle: true,
      profileName:
          employee?.name ?? service.currentUser?.displayName ?? 'Employee',
      profileDetail: employeeId.isEmpty ? 'Employee account' : employeeId,
      profileIcon: Icons.badge_outlined,
      items: [
        item('Dashboard', Icons.dashboard_outlined, 0),
        if (_showLeaveRequests) item('Leave', Icons.flight_takeoff_outlined, 3),
        item('Attendance', Icons.calendar_month_outlined, 2),
        if (_overtimeRequestsEnabled)
          item('OT Request', Icons.more_time_outlined, 6),
        item('Payslip', Icons.receipt_long_outlined, 1),
        item('EA Forms', Icons.description_outlined, 7),
        item('Bank Information', Icons.account_balance_outlined, 4),
        item('Change Password', Icons.lock_outline, 5),
      ],
      onLogout: logout,
    );

    // Legacy sidebar retained below temporarily for safe source comparison.
    return Container(
      width: 272,
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF123E70), Color(0xFF06294F)],
        ),
      ),
      child: Column(
        children: [
          Container(
            height: 90,
            width: double.infinity,
            color: Colors.white,
            alignment: Alignment.center,
            child: Image.asset(
              'assets/hasani_books_payslip_logo.jpeg',
              width: 210,
              fit: BoxFit.contain,
              errorBuilder: (_, __, ___) => const Text(
                'hasani BOOKS',
                style: TextStyle(
                  color: Color(0xFF08255F),
                  fontSize: 22,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ),
          const SizedBox(height: 18),
          _side('Dashboard', Icons.dashboard_outlined, 0),
          if (_showLeaveRequests)
            _side('Leave', Icons.flight_takeoff_outlined, 3),
          _side('Attendance', Icons.calendar_month_outlined, 2),
          if (_overtimeRequestsEnabled)
            _side('OT Request', Icons.more_time_outlined, 6),
          _side('Payslip', Icons.receipt_long_outlined, 1),
          _side('Bank Information', Icons.account_balance_outlined, 4),
          _side('Change Password', Icons.lock_outline, 5),
          const Spacer(),
          const Divider(color: Colors.white24),
          _side('Logout', Icons.logout, 7),
          const Padding(
            padding: EdgeInsets.all(18),
            child: Text(
              '© 2026 Hasani Books',
              style: TextStyle(color: Colors.white54, fontSize: 11),
            ),
          ),
        ],
      ),
    );
  }

  // =============================================================
  // DESKTOP MENU ITEM
  // =============================================================

  Widget _side(String title, IconData icon, int index) {
    final selected = tab == index;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
      child: ListTile(
        selected: selected,
        selectedTileColor: const Color(0xFF1976E9),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
        leading: Icon(
          icon,
          color: title == 'Logout' ? Colors.red.shade200 : Colors.white,
        ),
        title: Text(
          title,
          style: TextStyle(
            fontWeight: selected ? FontWeight.bold : FontWeight.normal,
            color: title == 'Logout'
                ? Colors.red
                : selected
                    ? Colors.white
                    : Colors.white.withValues(alpha: .86),
          ),
        ),
        onTap: () {
          if (index == 7) {
            logout();
            return;
          }

          _selectTab(index);
        },
      ),
    );
  }

  // =============================================================
  // DESKTOP TOP BAR
  // =============================================================

  Widget _desktopTopBar() {
    return Container(
      height: 74,
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: const Color(0xFF08255F).withValues(alpha: .08),
            blurRadius: 15,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 28),
      child: Row(
        children: [
          Expanded(
              child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                Text(
                    '${malaysiaTime(DateTime.now()).hour < 12 ? 'Good morning' : malaysiaTime(DateTime.now()).hour < 18 ? 'Good afternoon' : 'Good evening'}, ${employee!.name}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        color: Color(0xFF102B50),
                        fontSize: 15,
                        fontWeight: FontWeight.w700)),
                const SizedBox(height: 4),
                const Text('Employee Portal',
                    style: TextStyle(color: Color(0xFF65758B), fontSize: 11)),
              ])),
          const SizedBox(width: 22),
          _notificationButton(),
          if (tab != 4)
            _financialVisibilityButton(color: const Color(0xFF08255F)),
          const SizedBox(width: 8),
          const AppReloadButton(color: Color(0xFF08255F)),
          const SizedBox(width: 16),
          EmployeePhoto(
            name: employee!.name,
            photoUrl: employee!.photoUrl,
            radius: 20,
            backgroundColor: const Color(0xFFE8F1FF),
            foregroundColor: const Color(0xFF08255F),
          ),
          const SizedBox(width: 10),
          SizedBox(
              width: MediaQuery.sizeOf(context).width < 1250 ? 140 : 200,
              child: Tooltip(
                  message: employee!.name,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        employee!.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Color(0xFF08255F),
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        employee!.employeeId,
                        style: const TextStyle(
                            fontSize: 11, color: Color(0xFF60759B)),
                      ),
                    ],
                  ))),
          const SizedBox(width: 20),
          IconButton(
            onPressed: logout,
            tooltip: 'Logout',
            icon: const Icon(Icons.expand_more, color: Color(0xFF08255F)),
          ),
        ],
      ),
    );
  }

  // =============================================================
  // MOBILE
  // =============================================================

  void _openPayslips() {
    _mobileShowsEaForms = false;
    _selectTab(1);
  }

  Future<void> _showEmployeeActions() async {
    final actions = <int, MapEntry<IconData, String>>{
      2: const MapEntry(Icons.event_available_outlined, 'Attendance'),
      if (_showLeaveRequests)
        3: const MapEntry(Icons.beach_access_outlined, 'Leave'),
      if (_overtimeRequestsEnabled)
        6: const MapEntry(Icons.timer_outlined, 'OT Request'),
      1: const MapEntry(Icons.receipt_long_outlined, 'Payslips'),
      7: const MapEntry(Icons.folder_outlined, 'EA Forms'),
      8: const MapEntry(Icons.person_outline, 'Profile'),
      4: const MapEntry(Icons.account_balance_outlined, 'Bank Information'),
      5: const MapEntry(Icons.lock_outline, 'Change Password'),
      -1: const MapEntry(Icons.logout, 'Log out'),
    };
    final destination = await showModalBottomSheet<int>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        top: false,
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.only(bottom: 12),
          children: [
            for (final action in actions.entries)
              ListTile(
                leading: Icon(action.value.key),
                title: Text(action.value.value),
                onTap: () => Navigator.pop(sheetContext, action.key),
              ),
          ],
        ),
      ),
    );
    if (!mounted || destination == null) return;
    if (destination == -1) {
      await logout();
    } else if (destination == 1) {
      _openPayslips();
    } else {
      _selectTab(destination);
    }
  }

  Widget _sharedDashboard() {
    final localTime = malaysiaTime(DateTime.now());
    final today = service
        .employeeAttendance(employeeId)
        .where((row) =>
            row.date.year == localTime.year &&
            row.date.month == localTime.month &&
            row.date.day == localTime.day)
        .firstOrNull;
    final latestPayslip =
        records.where((record) => record.isPublished).firstOrNull;
    final attendanceStatus = today?.status.trim() ?? '';
    return EmployeeDashboard(
      employee: employee!,
      localTime: localTime,
      attendance:
          attendanceStatus.isEmpty ? 'No entry today' : attendanceStatus,
      attendanceSummary:
          _attendanceSummary?.monthStart == _attendanceSummaryMonth
              ? _attendanceSummary
              : null,
      attendanceSummaryMonth: _attendanceSummaryMonth,
      onPreviousAttendanceMonth: _attendanceSummaryMonth == DateTime(2000)
          ? null
          : () => _shiftAttendanceSummaryMonth(-1),
      onNextAttendanceMonth:
          _attendanceSummaryMonth.isBefore(_currentSummaryMonth)
              ? () => _shiftAttendanceSummaryMonth(1)
              : null,
      attendanceSummaryFailed: _attendanceSummaryFailed,
      onRetryAttendance: _refreshAttendanceSummary,
      payrollPeriod: latestPayslip == null
          ? 'No published payslip'
          : DateFormat('MMMM yyyy').format(latestPayslip.period),
      netPay: latestPayslip == null ? '' : _moneyText(latestPayslip.netPay),
      overtimeRequestsEnabled: _overtimeRequestsEnabled,
      menu: IconButton(
        tooltip: 'Employee menu',
        icon: const Icon(Icons.menu_rounded, color: Colors.white),
        onPressed: _showEmployeeActions,
      ),
      notifications: _notificationButton(color: Colors.white),
      webReload: kIsWeb ? const AppReloadButton(color: Colors.white) : null,
      salaryVisibility: _financialVisibilityButton(color: Colors.white),
      onAttendance: () => _selectTab(2),
      onLeave: _showLeaveRequests ? () => _selectTab(3) : null,
      onOvertime: () => _selectTab(6),
      onPayslips: _openPayslips,
      onProfile: () => _selectTab(8),
      onBank: () => _selectTab(4),
      onDocuments: () => _selectTab(7),
      onMore: _showEmployeeActions,
      onRefresh: () async {
        await Future.wait<void>([
          _refreshPayroll(),
          _loadEmployeeNotifications(),
          _refreshAttendanceSummary(),
          service.loadAttendanceFromSupabase(),
        ]);
        if (mounted) setState(() {});
      },
      onLatestPayslip: latestPayslip == null ? null : () => _pdf(latestPayslip),
    );
  }

  Widget _dashboardMobile() {
    const navy = Color(0xFF082750);
    const inactive = Color(0xFFD9E8FC);
    final destinations = {
      0: const NavigationDestination(
        icon: Icon(Icons.home_outlined, color: inactive),
        selectedIcon: Icon(Icons.home_rounded, color: Colors.white),
        label: 'Home',
      ),
      2: const NavigationDestination(
        icon: Icon(Icons.event_available_outlined, color: inactive),
        selectedIcon: Icon(Icons.event_available_rounded, color: Colors.white),
        label: 'Attendance',
      ),
      1: const NavigationDestination(
        icon: Icon(Icons.receipt_long_outlined, color: inactive),
        selectedIcon: Icon(Icons.receipt_long_rounded, color: Colors.white),
        label: 'Payslip',
      ),
      if (_showLeaveRequests)
        3: const NavigationDestination(
          icon: Icon(Icons.beach_access_outlined, color: inactive),
          selectedIcon: Icon(Icons.beach_access_rounded, color: Colors.white),
          label: 'Leave',
        ),
      8: const NavigationDestination(
        icon: Icon(Icons.person_outline, color: inactive),
        selectedIcon: Icon(Icons.person_rounded, color: Colors.white),
        label: 'Profile',
      ),
    };
    final keys = destinations.keys.toList();
    const sectionForTab = {4: 8, 5: 8, 7: 1, 6: 0};
    final index = keys.indexOf(sectionForTab[tab] ?? tab);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light.copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: navy,
      ),
      child: Scaffold(
        backgroundColor: const Color(0xFFEAF3FF),
        appBar: tab == 0
            ? null
            : AppBar(
                title: Text(tab == 8 ? 'Profile' : _mobileTitle()),
                backgroundColor: navy,
                foregroundColor: Colors.white,
                leading: IconButton(
                  tooltip: 'Employee menu',
                  onPressed: _showEmployeeActions,
                  icon: const Icon(Icons.menu_rounded),
                ),
                actions: [
                  if (tab == 1) _financialVisibilityButton(color: Colors.white),
                  _notificationButton(color: Colors.white),
                ],
              ),
        body: _page(),
        bottomNavigationBar: ClipRRect(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(23)),
          child: NavigationBarTheme(
            data: NavigationBarThemeData(
              labelTextStyle:
                  WidgetStateProperty.resolveWith((states) => TextStyle(
                        color: Colors.white,
                        fontSize: 11,
                        fontWeight: states.contains(WidgetState.selected)
                            ? FontWeight.w700
                            : FontWeight.w500,
                      )),
            ),
            child: NavigationBar(
              backgroundColor: navy,
              indicatorColor: const Color(0xFF1466AE),
              elevation: 0,
              height: 66,
              animationDuration: Duration.zero,
              selectedIndex: index < 0 ? 0 : index,
              onDestinationSelected: (index) {
                final destination = keys[index];
                if (destination == 1) {
                  _openPayslips();
                } else {
                  _selectTab(destination);
                }
              },
              destinations: destinations.values.toList(),
            ),
          ),
        ),
      ),
    );
  }

  Widget _mobile() {
    final dailyTheme = _dailyTheme;
    final narrowPhone = MediaQuery.sizeOf(context).width < 430;
    final mobilePages = [
      0,
      1,
      2,
      if (_overtimeRequestsEnabled) 6,
      if (_showLeaveRequests) 3,
    ];
    final selectedMobileIndex =
        mobilePages.contains(tab) ? mobilePages.indexOf(tab) : 0;
    return Scaffold(
      appBar: AppBar(
        foregroundColor: Colors.white,
        flexibleSpace: DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(colors: dailyTheme.header),
          ),
        ),
        title: Text(_mobileTitle()),
        actions: [
          _notificationButton(color: Colors.white),
          if (tab != 4) _financialVisibilityButton(),
          if (!narrowPhone) const AppReloadButton(color: Colors.white),
          if (!narrowPhone)
            IconButton(
              onPressed: logout,
              tooltip: 'Logout',
              icon: const Icon(Icons.logout),
            )
          else
            PopupMenuButton<String>(
              tooltip: 'More options',
              icon: const Icon(Icons.more_vert),
              onSelected: (value) {
                if (value == 'reload') {
                  unawaited(reloadLatestApp());
                } else if (value == 'bank') {
                  _selectTab(4);
                } else if (value == 'password') {
                  _selectTab(5);
                } else if (value == 'logout') {
                  logout();
                }
              },
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'reload', child: Text('Refresh')),
                PopupMenuItem(value: 'bank', child: Text('Bank Information')),
                PopupMenuItem(
                  value: 'password',
                  child: Text('Change Password'),
                ),
                PopupMenuDivider(),
                PopupMenuItem(value: 'logout', child: Text('Logout')),
              ],
            ),
        ],
      ),
      body: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: tab == 0
                ? const [Color(0xFFF3F8FF), Color(0xFFFFFFFF)]
                : [dailyTheme.surfaceTint, const Color(0xFFF5F7FB)],
          ),
        ),
        child: _page(),
      ),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: Color(0xFFF8FAFD),
          boxShadow: [
            BoxShadow(
              color: Color(0x3308255F),
              blurRadius: 22,
              offset: Offset(0, -7),
            ),
          ],
        ),
        child: NavigationBar(
          backgroundColor: Colors.transparent,
          elevation: 0,
          height: 72,
          indicatorColor: Colors.transparent,
          selectedIndex: selectedMobileIndex,
          onDestinationSelected: (index) {
            final destination = mobilePages[index];
            setState(() {
              tab = destination;
              if (tab == 1) _mobileShowsEaForms = false;
            });
            if (destination == 1) unawaited(_refreshPayroll());
          },
          destinations: [
            NavigationDestination(
              icon: _mobileNavIcon(Icons.home_outlined, false),
              selectedIcon: _mobileNavIcon(Icons.home_rounded, true),
              label: 'Home',
            ),
            NavigationDestination(
              icon: _mobileNavIcon(Icons.receipt_long_outlined, false),
              selectedIcon: _mobileNavIcon(Icons.receipt_long_rounded, true),
              label: 'Payslips',
            ),
            NavigationDestination(
              icon: _mobileNavIcon(Icons.calendar_month_outlined, false),
              selectedIcon: _mobileNavIcon(Icons.calendar_month_rounded, true),
              label: 'Attendance',
            ),
            if (_overtimeRequestsEnabled)
              NavigationDestination(
                icon: _mobileNavIcon(Icons.more_time_outlined, false),
                selectedIcon: _mobileNavIcon(Icons.more_time_rounded, true),
                label: 'OT Request',
              ),
            if (_showLeaveRequests)
              NavigationDestination(
                icon: _mobileNavIcon(Icons.flight_takeoff_outlined, false),
                selectedIcon: _mobileNavIcon(
                  Icons.flight_takeoff_rounded,
                  true,
                ),
                label: 'Leave',
              ),
          ],
        ),
      ),
    );
  }

  Widget _mobileNavIcon(IconData icon, bool selected) => AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        width: 42,
        height: 36,
        decoration: BoxDecoration(
          gradient: selected
              ? const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF315E8F), Color(0xFF061D4D)],
                )
              : const LinearGradient(
                  colors: [Color(0xFFFFFFFF), Color(0xFFE7EDF5)],
                ),
          borderRadius: BorderRadius.circular(13),
          border: Border.all(
            color: selected ? const Color(0xFF6F94BE) : const Color(0xFFD3DDE9),
          ),
          boxShadow: [
            BoxShadow(
              color: const Color(0xFF08255F)
                  .withValues(alpha: selected ? .32 : .14),
              blurRadius: selected ? 9 : 5,
              offset: Offset(0, selected ? 5 : 3),
            ),
            const BoxShadow(
              color: Color(0xCCFFFFFF),
              blurRadius: 2,
              offset: Offset(-1, -1),
            ),
          ],
        ),
        child: Icon(
          icon,
          size: 21,
          color: selected ? Colors.white : const Color(0xFF405570),
        ),
      );

  // =============================================================
  // TITLES
  // =============================================================

  String _pageTitle() {
    switch (tab) {
      case 0:
        return 'Dashboard';

      case 1:
        return 'My Payslips';

      case 2:
        return 'Attendance';

      case 3:
        return 'Leave';

      case 4:
        return 'Bank Information';

      case 5:
        return 'Change Password';

      case 6:
        return 'OT Request';

      case 7:
        return 'EA Forms';

      default:
        return 'Employee Portal';
    }
  }

  String _mobileTitle() {
    switch (tab) {
      case 1:
        return 'Payroll Documents';

      case 2:
        return 'Attendance';

      case 3:
        return 'Leave';

      case 4:
        return 'Bank Information';

      case 5:
        return 'Change Password';

      case 6:
        return 'OT Request';

      case 7:
        return 'EA Forms';

      default:
        return 'Employee Portal';
    }
  }

  // =============================================================
  // PAGE ROUTER
  // =============================================================

  Widget _page() {
    switch (tab) {
      case 0:
        return _dashboard();

      case 1:
        return MediaQuery.sizeOf(context).width < 1024
            ? _mobilePayrollDocuments()
            : _payslips();

      case 2:
        return _attendance();

      case 3:
        if (!_leaveRequestsEnabled) return _dashboard();
        return _isLocalEmployee
            ? EmployeeLeaveRequestPage(employee: employee!)
            : _foreignLeavePlaceholder();

      case 4:
        return _bankInformation();

      case 5:
        return _ChangePasswordPage(
          onBack: () => _selectTab(8),
          isAndroid: _isAndroid,
        );

      case 6:
        return _overtimeRequestsEnabled
            ? EmployeeOtRequestPage(employee: employee!)
            : _dashboard();

      case 7:
        return EaFormsPage.employee(employeeId: employeeId);

      case 8:
        return _profile();

      default:
        return _dashboard();
    }
  }

  // =============================================================
  // DASHBOARD
  // =============================================================

  Widget _dashboard() {
    if (_usesSharedDashboard) return _sharedDashboard();
    final now = DateTime.now();
    final local = malaysiaTime(now);
    final today = service
        .employeeAttendance(employeeId)
        .where((row) =>
            row.date.year == local.year &&
            row.date.month == local.month &&
            row.date.day == local.day)
        .firstOrNull;
    final checkedIn = today?.effectiveCheckIn.trim().isNotEmpty == true;
    final checkedOut = today?.effectiveCheckOut.trim().isNotEmpty == true;
    final payroll = records.where((record) => record.isPublished).firstOrNull;
    return EmployeeMountainDashboard(
      employee: employee!,
      now: now,
      period: payroll == null
          ? 'Salary Overview'
          : DateFormat('MMMM yyyy').format(payroll.period),
      gross: payroll == null ? '—' : _moneyText(payroll.totalEarnings),
      deductions: payroll == null ? '—' : _moneyText(payroll.totalDeductions),
      net: payroll == null ? '—' : _moneyText(payroll.netPay),
      status: checkedOut
          ? 'Workday completed'
          : checkedIn
              ? 'Currently at work'
              : 'Not checked in',
      statusColor: checkedOut
          ? const Color(0xFF19764A)
          : checkedIn
              ? const Color(0xFF2463C7)
              : const Color(0xFFB76A13),
      checkIn: checkedIn ? today!.effectiveCheckIn : '--:--',
      checkOut: checkedOut ? today!.effectiveCheckOut : '--:--',
      unread: _unreadNotificationCount,
      isLocal: _isLocalEmployee,
      leaveRequestsEnabled: _showLeaveRequests,
      overtimeRequestsEnabled: _overtimeRequestsEnabled,
      onNavigate: _selectTab,
      onPayslip: payroll == null ? null : () => _pdf(payroll),
    );
  }

  // =============================================================
  // WELCOME
  // =============================================================

  Widget _dashboardIntro() {
    final hour = DateTime.now().hour;
    final greeting = hour < 12
        ? 'Good morning'
        : hour < 18
            ? 'Good afternoon'
            : 'Good evening';
    return LayoutBuilder(
      builder: (context, constraints) {
        final compact = constraints.maxWidth < 600;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '$greeting,',
                  style: TextStyle(
                    color: const Color(0xFF6079A4),
                    fontSize: compact ? 15 : 20,
                  ),
                ),
                Text(
                  '${employee!.name} 👋',
                  style: TextStyle(
                    color: const Color(0xFF08255F),
                    fontSize: compact ? 23 : 30,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Good to see you again! Here is your employee information and quick access to common features.',
                  style: const TextStyle(
                    color: Color(0xFF6079A4),
                    fontSize: 12,
                  ),
                ),
              ],
            ),
            SizedBox(height: compact ? 8 : 12),
            Text(
              DateFormat('EEEE, d MMMM yyyy').format(DateTime.now()),
              style: const TextStyle(color: Color(0xFF526C99), fontSize: 11),
            ),
            if (!compact) ...[
              const SizedBox(height: 5),
              Text(
                '“${_dailyTheme.quote}”',
                style: const TextStyle(
                  color: Color(0xFF6079A4),
                  fontSize: 12,
                  fontStyle: FontStyle.italic,
                ),
              ),
            ],
          ],
        );
      },
    );
  }

  Widget _mobileIdentityCard(_EmployeeDailyTheme dailyTheme) {
    final branch = employee!.branchId.trim().isEmpty ? '-' : employee!.branchId;
    final active = employee!.isActive;
    final statusColor =
        active ? const Color(0xFF00A651) : const Color(0xFFED1C24);
    return Column(
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            _identityPhoto(dailyTheme, radius: 40),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    employee!.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Color(0xFF08255F),
                      fontSize: 17,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    employee!.designation.trim().isEmpty
                        ? 'Employee'
                        : employee!.designation,
                    style: TextStyle(color: dailyTheme.accent, fontSize: 12),
                  ),
                  const SizedBox(height: 7),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: statusColor,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      active ? '✓ ACTIVE • VALUED EMPLOYEE' : 'INACTIVE',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 9,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        LayoutBuilder(
          builder: (context, constraints) {
            final fieldWidth = (constraints.maxWidth - 10) / 2;
            return Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                _identityField(
                  Icons.badge_outlined,
                  'Employee ID',
                  employee!.employeeId,
                  width: fieldWidth,
                ),
                _identityField(
                  Icons.business_outlined,
                  'Department',
                  employee!.department.trim().isEmpty
                      ? '-'
                      : employee!.department,
                  width: fieldWidth,
                ),
                _identityField(
                  Icons.location_on_outlined,
                  'Branch',
                  branch,
                  width: fieldWidth,
                ),
                _identityField(
                  Icons.calendar_month_outlined,
                  'Joining Date',
                  employee!.joiningDate == null
                      ? '-'
                      : DateFormat('dd MMM yyyy')
                          .format(employee!.joiningDate!),
                  width: fieldWidth,
                ),
                _identityField(
                  Icons.email_outlined,
                  'Email',
                  employee!.email.trim().isEmpty ? '-' : employee!.email,
                  width: constraints.maxWidth,
                  multiline: true,
                ),
                _identityField(
                  Icons.phone_outlined,
                  'Contact',
                  employee!.phone.trim().isEmpty ? '-' : employee!.phone,
                  width: constraints.maxWidth,
                ),
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _identityPhoto(_EmployeeDailyTheme dailyTheme, {double radius = 66}) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: dailyTheme.accent, width: 2),
      ),
      child: EmployeePhoto(
        name: employee!.name,
        photoUrl: employee!.photoUrl,
        radius: radius,
        backgroundColor: dailyTheme.accent.withValues(alpha: .14),
        foregroundColor: dailyTheme.accent,
      ),
    );
  }

  Widget _identityInformation(
    _EmployeeDailyTheme dailyTheme, {
    bool centered = false,
  }) {
    final alignment =
        centered ? CrossAxisAlignment.center : CrossAxisAlignment.start;
    final textAlign = centered ? TextAlign.center : TextAlign.start;
    final branch = employee!.branchId.trim().isEmpty ? '-' : employee!.branchId;
    return Column(
      crossAxisAlignment: alignment,
      children: [
        Text(
          employee!.name,
          textAlign: textAlign,
          style: const TextStyle(
            color: Color(0xFF17233C),
            fontSize: 20,
            fontWeight: FontWeight.w900,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          employee!.designation.trim().isEmpty
              ? 'Employee'
              : employee!.designation,
          textAlign: textAlign,
          style: TextStyle(
            color: dailyTheme.accent,
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          alignment: centered ? WrapAlignment.center : WrapAlignment.start,
          spacing: 22,
          runSpacing: 10,
          children: [
            _identityField(
              Icons.badge_outlined,
              'Employee ID',
              employee!.employeeId,
            ),
            _identityField(
              Icons.business_outlined,
              'Department',
              employee!.department.trim().isEmpty ? '-' : employee!.department,
            ),
            _identityField(Icons.location_on_outlined, 'Branch', branch),
            _identityField(
              Icons.calendar_month_outlined,
              'Joining Date',
              employee!.joiningDate == null
                  ? '-'
                  : DateFormat('dd MMM yyyy').format(employee!.joiningDate!),
            ),
            _identityField(
              Icons.email_outlined,
              'Email',
              employee!.email.trim().isEmpty ? '-' : employee!.email,
            ),
            _identityField(
              Icons.phone_outlined,
              'Contact',
              employee!.phone.trim().isEmpty ? '-' : employee!.phone,
            ),
          ],
        ),
        const SizedBox(height: 11),
        Text(
          DateFormat('EEEE, d MMMM yyyy').format(DateTime.now()),
          textAlign: textAlign,
          style: const TextStyle(color: Colors.black45, fontSize: 11),
        ),
      ],
    );
  }

  Widget _identityVerification() {
    final active = employee!.isActive;
    final color = active ? const Color(0xFF00A651) : const Color(0xFFED1C24);
    return Container(
      width: 150,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: color.withValues(alpha: .08),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withValues(alpha: .25)),
      ),
      child: Column(
        children: [
          Container(
            width: 58,
            height: 58,
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFF08255F)),
            ),
            child: const Icon(
              Icons.qr_code_2,
              size: 48,
              color: Color(0xFF08255F),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            employee!.employeeId,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: Color(0xFF08255F),
              fontSize: 11,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.check_circle, color: Colors.white, size: 18),
                const SizedBox(width: 5),
                Text(
                  active ? 'ACTIVE' : 'INACTIVE',
                  style: const TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 5),
          Text(
            active ? 'VALUED EMPLOYEE' : 'NOT ACTIVE',
            style: TextStyle(
              color: color,
              fontSize: 9,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }

  Widget _identityField(
    IconData icon,
    String label,
    String value, {
    double width = 185,
    bool multiline = false,
  }) {
    return SizedBox(
      width: width,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Icon(icon, color: const Color(0xFF0B347C), size: 25),
          const SizedBox(width: 9),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(
                    color: Color(0xFF60759B),
                    fontSize: 10,
                  ),
                ),
                Text(
                  value,
                  maxLines: multiline ? 2 : 1,
                  overflow:
                      multiline ? TextOverflow.visible : TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Color(0xFF08255F),
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // =============================================================
  // SALARY
  // =============================================================

  Widget _mobilePayrollDocuments() {
    return Column(
      children: [
        Container(
          width: double.infinity,
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 4),
          child: SegmentedButton<bool>(
            segments: const [
              ButtonSegment<bool>(
                value: false,
                icon: Icon(Icons.receipt_long_outlined),
                label: Text('Payslips'),
              ),
              ButtonSegment<bool>(
                value: true,
                icon: Icon(Icons.description_outlined),
                label: Text('EA Forms'),
              ),
            ],
            selected: {_mobileShowsEaForms},
            showSelectedIcon: false,
            onSelectionChanged: (selection) {
              setState(() => _mobileShowsEaForms = selection.first);
            },
          ),
        ),
        Expanded(
          child: _mobileShowsEaForms
              ? EaFormsPage.employee(employeeId: employeeId)
              : _payslips(),
        ),
      ],
    );
  }

  Widget _payslips() {
    final current = employee!;
    return EmployeePayslips(
      employee: current,
      branch: _attendanceSummary?.branch.trim().isNotEmpty == true
          ? _attendanceSummary!.branch
          : service.getBranch(current.branchId)?.name ?? current.branchId,
      records: records,
      loading: _payrollLoading,
      money: _moneyText,
      showAmounts: _showFinancialDetails,
      onToggleAmounts: _toggleFinancialDetails,
      onRefresh: _refreshPayroll,
      onDownload: _pdf,
      onView: (record) => _openPayslipDocument(record, preview: true),
      onPrint: (record) => _openPayslipDocument(record, preview: false),
    );
  }

  // =============================================================
  // ATTENDANCE - READ ONLY
  // =============================================================

  Widget _attendance() {
    final currentEmployee = employee!;
    final compact = MediaQuery.sizeOf(context).width < 600;

    return SingleChildScrollView(
      padding: EdgeInsets.all(compact ? 12 : 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'My Attendance',
            style: TextStyle(
              fontSize: compact ? 24 : 28,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          const Text(
            'Attendance submitted by your branch. This page is read-only.',
            style: TextStyle(color: Colors.black54),
          ),
          const SizedBox(height: 24),
          Card(
            elevation: 0,
            child: Padding(
              padding: EdgeInsets.all(compact ? 14 : 22),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      EmployeePhoto(
                        name: currentEmployee.name,
                        photoUrl: currentEmployee.photoUrl,
                        radius: 30,
                        backgroundColor: _dailyTheme.accent.withValues(
                          alpha: .20,
                        ),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              currentEmployee.name,
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              currentEmployee.employeeId,
                              style: const TextStyle(color: Colors.black54),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 7,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.green.shade50,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          'Read Only',
                          style: TextStyle(
                            color: Colors.green.shade700,
                            fontWeight: FontWeight.w700,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 30),
                  LayoutBuilder(
                    builder: (context, constraints) {
                      final narrow = constraints.maxWidth < 360;
                      final month = Row(
                        mainAxisSize:
                            narrow ? MainAxisSize.min : MainAxisSize.max,
                        children: [
                          const Icon(Icons.calendar_month_outlined, size: 20),
                          const SizedBox(width: 8),
                          if (narrow)
                            Text(
                              DateFormat('MMM yyyy').format(_attendanceMonth),
                              style: const TextStyle(
                                fontWeight: FontWeight.w700,
                              ),
                            )
                          else
                            Expanded(
                              child: Text(
                                DateFormat('MMMM yyyy')
                                    .format(_attendanceMonth),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                        ],
                      );
                      final changeButton = OutlinedButton.icon(
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: context,
                            initialDate: _attendanceMonth,
                            firstDate: DateTime(2020),
                            lastDate: DateTime(2100),
                            helpText: 'Select Attendance Month',
                          );
                          if (picked != null && mounted) {
                            setState(() {
                              _attendanceMonth = DateTime(
                                picked.year,
                                picked.month,
                              );
                            });
                          }
                        },
                        icon: const Icon(Icons.edit_calendar_outlined),
                        label: const Text('Change'),
                      );
                      if (narrow) {
                        return Wrap(
                          spacing: 10,
                          runSpacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [month, changeButton],
                        );
                      }
                      return Row(
                        children: [
                          Expanded(child: month),
                          changeButton,
                        ],
                      );
                    },
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.icon(
                      onPressed: () {
                        showDialog(
                          context: context,
                          barrierDismissible: false,
                          builder: (_) => AttendanceDialog(
                            employee: {
                              'employee_id': currentEmployee.employeeId,
                              'name': currentEmployee.name,
                              'department': currentEmployee.department,
                              'branch_id': currentEmployee.branchId,
                              'photo_url': currentEmployee.photoUrl,
                            },
                            month: _attendanceMonth,
                            branchId: currentEmployee.branchId,
                            editable: false,
                          ),
                        );
                      },
                      icon: const Icon(Icons.visibility_outlined),
                      label: const Text('View Attendance'),
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'Attendance appears here after the Branch Portal submits it. The record cannot be edited from the Employee Portal.',
                    style: TextStyle(fontSize: 12, color: Colors.black54),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  // =============================================================
  // LEAVE
  // =============================================================

  // =============================================================
  // PROFILE (kept for employee information reuse; not in navigation)
  Widget _foreignLeavePlaceholder() {
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Container(
          width: double.infinity,
          constraints: const BoxConstraints(maxWidth: 620),
          padding: const EdgeInsets.all(32),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFD9E6F8)),
            boxShadow: [
              BoxShadow(
                color: const Color(0xFF08255F).withValues(alpha: .08),
                blurRadius: 24,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 74,
                height: 74,
                decoration: BoxDecoration(
                  color: const Color(0xFF1976E9).withValues(alpha: .10),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.flight_takeoff_outlined,
                  color: Color(0xFF1976E9),
                  size: 36,
                ),
              ),
              const SizedBox(height: 18),
              const Text(
                'Foreign Employee Leave',
                style: TextStyle(
                  color: Color(0xFF08255F),
                  fontSize: 24,
                  fontWeight: FontWeight.w900,
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'This leave form is available to local employees only. A dedicated foreign-employee leave form will be added later.',
                textAlign: TextAlign.center,
                style: TextStyle(color: Color(0xFF6079A4), height: 1.5),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // =============================================================

  Widget _profile() {
    final current = employee!;
    final employment = _profileSection(
      'Employment Details',
      Icons.work_outline,
      {
        'Employee ID': current.employeeId,
        'Designation': current.designation,
        'Department': current.department,
        'Branch': service.getBranch(current.branchId)?.name ?? current.branchId,
        'Joining Date': current.joiningDate == null
            ? ''
            : DateFormat('dd MMM yyyy').format(current.joiningDate!),
      },
    );
    final personal = _profileSection(
      'Personal Details',
      Icons.person_outline,
      {
        'Email': current.email,
        'Phone': current.phone,
        'New IC Number': current.newIcNo,
        'Address': current.address,
      },
    );

    return ColoredBox(
      color: const Color(0xFFF1F6FD),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1080),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final wide = constraints.maxWidth >= 680;
                final portrait = EmployeePhoto(
                  name: current.name,
                  photoUrl: current.photoUrl,
                  radius: wide ? 58 : 40,
                  borderColor: Colors.white,
                  backgroundColor: const Color(0xFFEAF0FF),
                );
                final identity = Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text(
                      'Employee Profile',
                      style: TextStyle(color: Color(0xFFD7E9FF)),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      current.name,
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: wide ? 32 : 23,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 12,
                      runSpacing: 6,
                      children: [
                        Text(
                          current.employeeId,
                          style: const TextStyle(
                            color: Color(0xFFD7E9FF),
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          current.designation,
                          style: const TextStyle(color: Colors.white),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    FilledButton.icon(
                      onPressed: () => _selectTab(5),
                      style: FilledButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: const Color(0xFF08336F),
                      ),
                      icon: const Icon(Icons.lock_outline, size: 18),
                      label: const Text('Change Password'),
                    ),
                  ],
                );

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      clipBehavior: Clip.antiAlias,
                      decoration: BoxDecoration(
                        color: const Color(0xFF082958),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Stack(
                        children: [
                          Positioned.fill(
                            child: ExcludeSemantics(
                              child: Image.asset(
                                'assets/login_office_background.png',
                                fit: BoxFit.cover,
                                alignment: Alignment.centerRight,
                              ),
                            ),
                          ),
                          Positioned.fill(
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  colors: [
                                    const Color(0xFF082958),
                                    const Color(0xFF064092),
                                    const Color(0xFF082958).withAlpha(190),
                                  ],
                                  stops: const [0, 0.52, 1],
                                ),
                              ),
                            ),
                          ),
                          Padding(
                            padding: EdgeInsets.all(wide ? 30 : 20),
                            child: wide
                                ? Row(
                                    children: [
                                      portrait,
                                      const SizedBox(width: 26),
                                      Expanded(child: identity),
                                    ],
                                  )
                                : Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      portrait,
                                      const SizedBox(height: 14),
                                      identity,
                                    ],
                                  ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (wide)
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: employment),
                          const SizedBox(width: 16),
                          Expanded(child: personal),
                        ],
                      )
                    else ...[
                      employment,
                      const SizedBox(height: 12),
                      personal,
                    ],
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }

  Widget _profileSection(
    String title,
    IconData icon,
    Map<String, String> fields,
  ) {
    const navy = Color(0xFF092A57);
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFD8E5F5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(icon, color: const Color(0xFF075BC2)),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: navy,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          for (final field in fields.entries) ...[
            const Divider(height: 1, color: Color(0xFFE0EAF6)),
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      field.key,
                      style: const TextStyle(color: Color(0xFF506481)),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    flex: 2,
                    child: Text(
                      field.value.trim().isEmpty ? '—' : field.value,
                      style: const TextStyle(
                        color: navy,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  // =============================================================
  // BANK INFORMATION
  // =============================================================

  Widget _bankInformation() => EmployeeBankInformation(
        employee: employee!,
        localDate: malaysiaTime(DateTime.now()),
      );

  // =============================================================
  // PDF
  // =============================================================

  String _payslipFilename(PayrollRecord payroll) {
    final period = DateFormat('yyyy-MM').format(payroll.period);
    return 'payslip_${payroll.employeeId}_$period.pdf';
  }

  Future<Uint8List> _payslipBytes(PayrollRecord payroll) async {
    final currentEmployee = employee;
    if (currentEmployee == null ||
        !payroll.isPublished ||
        currentEmployee.employeeId.trim().toUpperCase() !=
            payroll.employeeId.trim().toUpperCase()) {
      throw StateError('This payslip is unavailable.');
    }
    try {
      await service.loadAttendanceFromSupabase();
    } catch (error) {
      debugPrint('Payslip attendance refresh unavailable: $error');
    }
    return PdfService.buildPayslip(
      employee: currentEmployee,
      p: payroll,
      history: records.where((record) => record.isPublished).toList(),
      attendance: service.employeeAttendance(employeeId),
    );
  }

  Future<void> _openPayslipDocument(PayrollRecord payroll,
      {required bool preview}) async {
    try {
      final bytes = await _payslipBytes(payroll);
      if (!mounted) return;
      if (preview) {
        await Navigator.of(context).push<void>(MaterialPageRoute(
          builder: (_) => Scaffold(
            appBar: AppBar(
                title: Text(DateFormat('MMMM yyyy').format(payroll.period))),
            body: PdfPreview(
              build: (_) async => bytes,
              initialPageFormat: PdfService.payslipPageFormat,
              canChangePageFormat: false,
              canChangeOrientation: false,
              allowPrinting: false,
              allowSharing: false,
            ),
          ),
        ));
      } else {
        await Printing.layoutPdf(
          name: _payslipFilename(payroll),
          format: PdfService.payslipPageFormat,
          onLayout: (_) async => bytes,
        );
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text(preview
            ? 'Unable to open this payslip.'
            : 'Unable to print this payslip.'),
      ));
    }
  }

  Future<void> _pdf(PayrollRecord payroll) async {
    try {
      final bytes = await _payslipBytes(payroll);
      if (!mounted) return;
      final saved =
          await PayslipDownloadService.save(bytes, _payslipFilename(payroll));
      if (saved && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Payslip downloaded successfully.')),
        );
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Unable to download this payslip.')),
      );
    }
  }
}

class _ChangePasswordPage extends StatefulWidget {
  const _ChangePasswordPage({required this.onBack, required this.isAndroid});

  final VoidCallback onBack;
  final bool isAndroid;

  @override
  State<_ChangePasswordPage> createState() => _ChangePasswordPageState();
}

class _ChangePasswordPageState extends State<_ChangePasswordPage> {
  final TextEditingController currentController = TextEditingController();

  final TextEditingController newController = TextEditingController();

  final TextEditingController confirmController = TextEditingController();

  bool hideCurrent = true;
  bool hideNew = true;
  bool hideConfirm = true;

  bool isUpdating = false;

  @override
  void dispose() {
    currentController.dispose();
    newController.dispose();
    confirmController.dispose();
    super.dispose();
  }

  Future<void> updatePassword() async {
    if (isUpdating) return;

    final current = currentController.text.trim();
    final newPassword = newController.text.trim();
    final confirm = confirmController.text.trim();

    if (current.isEmpty || newPassword.isEmpty || confirm.isEmpty) {
      _message('Please complete all fields.');
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      _message('Password must contain between 8 and 128 characters.');
      return;
    }

    if (newPassword != confirm) {
      _message('New passwords do not match.');
      return;
    }

    if (current == newPassword) {
      _message('New password must be different from your current password.');
      return;
    }

    final service = AppService.instance;
    final user = service.currentUser;

    if (user == null) {
      _message('Your session has expired. Please login again.');
      return;
    }

    FocusScope.of(context).unfocus();
    setState(() {
      isUpdating = true;
    });

    try {
      // Actually update the password.
      final success = await service.updatePassword(
        currentPassword: current,
        newPassword: newPassword,
      );

      if (!mounted) return;

      if (success) {
        currentController.clear();
        newController.clear();
        confirmController.clear();

        setState(() {
          hideCurrent = true;
          hideNew = true;
          hideConfirm = true;
        });
        var removedFingerprint = false;
        final employeeId = user.employeeId;
        if (widget.isAndroid && employeeId != null && employeeId.isNotEmpty) {
          try {
            const channel =
                MethodChannel('com.hasani.payroll/employee_biometrics');
            removedFingerprint = await channel.invokeMethod<bool>(
                  'removeForEmployee',
                  {'employeeId': employeeId},
                ) ??
                false;
          } on PlatformException {
            // Password change has already succeeded on the server.
          } on MissingPluginException {
            // This Android build does not include fingerprint login.
          }
        }
        if (!mounted) return;
        _message(removedFingerprint
            ? 'Password updated. Sign in with your new password to set up fingerprint login again.'
            : 'Password updated successfully.');
      } else {
        _message('Unable to update password.');
      }
    } catch (e) {
      if (!mounted) return;

      _message('Failed to update password. Please try again.');
    } finally {
      if (mounted) {
        setState(() {
          isUpdating = false;
        });
      }
    }
  }

  void _message(String message) {
    ScaffoldMessenger.of(context).hideCurrentSnackBar();

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), behavior: SnackBarBehavior.floating),
    );
  }

  static const _navy = Color(0xFF082750);
  static const _blue = Color(0xFF0863C9);

  Widget _passwordField({
    required TextEditingController controller,
    required String label,
    required bool hidden,
    required VoidCallback onToggle,
    bool last = false,
  }) =>
      TextField(
        controller: controller,
        enabled: !isUpdating,
        obscureText: hidden,
        autocorrect: false,
        enableSuggestions: false,
        keyboardType: TextInputType.visiblePassword,
        textInputAction: last ? TextInputAction.done : TextInputAction.next,
        onSubmitted: last ? (_) => updatePassword() : null,
        decoration: InputDecoration(
          labelText: label,
          prefixIcon: const Icon(Icons.lock_outline, color: _navy),
          suffixIcon: IconButton(
            onPressed: isUpdating ? null : onToggle,
            tooltip: hidden
                ? 'Show ${label.toLowerCase()}'
                : 'Hide ${label.toLowerCase()}',
            icon: Icon(hidden
                ? Icons.visibility_off_outlined
                : Icons.visibility_outlined),
          ),
        ),
      );

  Widget _checklist() => ListenableBuilder(
        listenable: Listenable.merge(
            [currentController, newController, confirmController]),
        builder: (context, _) {
          final current = currentController.text.trim();
          final password = newController.text.trim();
          final confirmed = confirmController.text.trim();
          final rules = <String, bool>{
            'Use 8 to 128 characters':
                password.length >= 8 && password.length <= 128,
            'Choose a different password': current.isNotEmpty &&
                password.isNotEmpty &&
                current != password,
            'Confirm the new password':
                password.isNotEmpty && password == confirmed,
          };
          return Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFE6F1FF),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Password requirements',
                    style:
                        TextStyle(color: _navy, fontWeight: FontWeight.w800)),
                for (final rule in rules.entries)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Row(children: [
                      Icon(
                          rule.value
                              ? Icons.check_circle
                              : Icons.radio_button_unchecked,
                          color: rule.value ? const Color(0xFF127244) : _navy,
                          size: 17,
                          semanticLabel: rule.value ? 'Met' : 'Pending'),
                      const SizedBox(width: 8),
                      Expanded(
                          child: Text(rule.key,
                              style: const TextStyle(color: _navy))),
                    ]),
                  ),
              ],
            ),
          );
        },
      );

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(14, 14, 14, 24),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ClipRRect(
                  borderRadius:
                      const BorderRadius.vertical(top: Radius.circular(20)),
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
                              gradient: LinearGradient(
                            colors: [Color(0xF0082750), Color(0x80082750)],
                          )),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(7, 13, 14, 12),
                        child: Column(
                          children: [
                            ClipRRect(
                              borderRadius: BorderRadius.circular(6),
                              child: Image.asset(
                                  'assets/hasani_books_logo_card.jpg',
                                  width: 158,
                                  semanticLabel: 'Hasani Books Payroll'),
                            ),
                            Row(children: [
                              IconButton(
                                onPressed: isUpdating ? null : widget.onBack,
                                tooltip: 'Back to profile',
                                icon: const Icon(Icons.arrow_back,
                                    color: Colors.white),
                              ),
                              const Expanded(
                                  child: Text('Change Password',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: 19,
                                        fontWeight: FontWeight.w800,
                                      ))),
                            ]),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                Material(
                  color: const Color(0xFFF9FCFF),
                  borderRadius:
                      const BorderRadius.vertical(bottom: Radius.circular(20)),
                  child: Padding(
                    padding: const EdgeInsets.all(17),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const CircleAvatar(
                          radius: 30,
                          backgroundColor: Color(0xFFDDEEFF),
                          child: Icon(Icons.admin_panel_settings,
                              color: _blue, size: 37),
                        ),
                        const SizedBox(height: 8),
                        const Text('Update your password',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                color: _navy,
                                fontSize: 22,
                                fontWeight: FontWeight.w800)),
                        const SizedBox(height: 17),
                        _passwordField(
                            controller: currentController,
                            label: 'Current Password',
                            hidden: hideCurrent,
                            onToggle: () =>
                                setState(() => hideCurrent = !hideCurrent)),
                        const SizedBox(height: 12),
                        _passwordField(
                            controller: newController,
                            label: 'New Password',
                            hidden: hideNew,
                            onToggle: () => setState(() => hideNew = !hideNew)),
                        const SizedBox(height: 12),
                        _passwordField(
                            controller: confirmController,
                            label: 'Confirm New Password',
                            hidden: hideConfirm,
                            onToggle: () =>
                                setState(() => hideConfirm = !hideConfirm),
                            last: true),
                        const SizedBox(height: 16),
                        _checklist(),
                        const SizedBox(height: 16),
                        FilledButton.icon(
                          onPressed: isUpdating ? null : updatePassword,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(50),
                            backgroundColor: _blue,
                            foregroundColor: Colors.white,
                          ),
                          icon: isUpdating
                              ? const SizedBox.square(
                                  dimension: 17,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2))
                              : const Icon(Icons.lock_rounded),
                          label: Text(
                              isUpdating ? 'Updating…' : 'Update Password'),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}

class _EmployeeDailyTheme {
  const _EmployeeDailyTheme({
    required this.accent,
    required this.quote,
    required this.sidebar,
    required this.header,
    required this.hero,
    required this.pageBackground,
    required this.surfaceTint,
  });

  final Color accent;
  final String quote;
  final List<Color> sidebar;
  final List<Color> header;
  final List<Color> hero;
  final List<Color> pageBackground;
  final Color surfaceTint;

  static _EmployeeDailyTheme forWeekday(int weekday) {
    switch (weekday) {
      case DateTime.monday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFF6FFFD8),
          quote: 'A focused mind creates extraordinary days.',
          sidebar: [Color(0xFF061530), Color(0xFF102C55)],
          header: [Color(0xFF0A2148), Color(0xFF183B74)],
          hero: [Color(0xFF152E78), Color(0xFF075D64)],
          pageBackground: [Color(0xFF071A3D), Color(0xFF063C47)],
          surfaceTint: Color(0xFFE9F8F6),
        );
      case DateTime.tuesday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFFF8B83),
          quote: 'Small steps create great progress.',
          sidebar: [Color(0xFF07162F), Color(0xFF3B2440)],
          header: [Color(0xFF102B52), Color(0xFF633044)],
          hero: [Color(0xFF183C70), Color(0xFF8B4050)],
          pageBackground: [Color(0xFF07162F), Color(0xFF7A2F42)],
          surfaceTint: Color(0xFFFFF0EF),
        );
      case DateTime.wednesday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFE7C77E),
          quote: 'Halfway there. Keep moving forward.',
          sidebar: [Color(0xFF041D32), Color(0xFF064B53)],
          header: [Color(0xFF062842), Color(0xFF08616A)],
          hero: [Color(0xFF075464), Color(0xFF087765)],
          pageBackground: [Color(0xFF041D32), Color(0xFF075A62)],
          surfaceTint: Color(0xFFE8F8F5),
        );
      case DateTime.thursday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFE8C778),
          quote: 'Better days are built by consistent effort.',
          sidebar: [Color(0xFF17112F), Color(0xFF402553)],
          header: [Color(0xFF261948), Color(0xFF633451)],
          hero: [Color(0xFF51327A), Color(0xFF74405A)],
          pageBackground: [Color(0xFF17112F), Color(0xFF4B243A)],
          surfaceTint: Color(0xFFF8EEF7),
        );
      case DateTime.friday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFFFD76A),
          quote: 'Finish strong. You make it happen.',
          sidebar: [Color(0xFF080B12), Color(0xFF252017)],
          header: [Color(0xFF11151D), Color(0xFF40341C)],
          hero: [Color(0xFF171B23), Color(0xFF6A501D)],
          pageBackground: [Color(0xFF080B12), Color(0xFF242018)],
          surfaceTint: Color(0xFFFFF8E7),
        );
      case DateTime.saturday:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFE6C579),
          quote: 'Good energy brings great opportunities.',
          sidebar: [Color(0xFF061C54), Color(0xFF074583)],
          header: [Color(0xFF082769), Color(0xFF0865A2)],
          hero: [Color(0xFF0846A4), Color(0xFF0A7790)],
          pageBackground: [Color(0xFF061C54), Color(0xFF0757BD)],
          surfaceTint: Color(0xFFF1FBE6),
        );
      default:
        return const _EmployeeDailyTheme(
          accent: Color(0xFFEAD39A),
          quote: 'A calm mind is a powerful mind.',
          sidebar: [Color(0xFF071326), Color(0xFF152541)],
          header: [Color(0xFF0A1930), Color(0xFF243B5D)],
          hero: [Color(0xFF152A4A), Color(0xFF344966)],
          pageBackground: [Color(0xFF071326), Color(0xFF172B4A)],
          surfaceTint: Color(0xFFF0F4FA),
        );
    }
  }
}
