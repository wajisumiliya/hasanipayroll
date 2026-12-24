import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';

import 'firebase_options.dart';
import 'neon_preview.dart';
import 'screens/admin_dashboard.dart';
import 'screens/branch_dashboard.dart';
import 'screens/employee_portal.dart';
import 'screens/login_screen.dart';
import 'screens/request_admin_dashboard.dart';
import 'screens/super_admin_dashboard.dart';
import 'screens/scoped_administration.dart';
import 'screens/supabase_service.dart';
import 'services/app_service.dart';
import 'services/notification_service.dart';
import 'widgets/play_update_gate.dart';
import 'utils/app_reload.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Independent Neon preview: never initialize the legacy Supabase client.
  if (const bool.fromEnvironment('NEON_PREVIEW', defaultValue: false)) {
    runApp(const NeonPreviewApp());
    return;
  }
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    runApp(const _AndroidStartup());
    return;
  }

  await SupabaseService.initialize();
  await Firebase.initializeApp(
    options: DefaultFirebaseOptions.currentPlatform,
  );
  await AppService.instance.restore();
  await NotificationService.initialize(
    employeeId: AppService.instance.currentEmployeeId,
    branchId: AppService.instance.currentBranchId,
  );
  runApp(const HasaniPayrollApp());
}

class _AndroidStartup extends StatefulWidget {
  const _AndroidStartup();

  @override
  State<_AndroidStartup> createState() => _AndroidStartupState();
}

class _AndroidStartupState extends State<_AndroidStartup> {
  late Future<void> _startup = _restoreSession();

  Future<void> _restoreSession() async {
    await SupabaseService.initialize();
    await AppService.instance.restore();
    unawaited(_initializeNotifications());
  }

  Future<void> _initializeNotifications() async {
    try {
      await Firebase.initializeApp(options: DefaultFirebaseOptions.android);
      final service = AppService.instance;
      await NotificationService.initialize(
        employeeId: service.currentEmployeeId,
        branchId: service.currentBranchId,
      );
    } catch (_) {
      debugPrint('Android notification setup was unavailable at startup.');
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
        future: _startup,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.done &&
              !snapshot.hasError) {
            return const HasaniPayrollApp();
          }
          return MaterialApp(
            debugShowCheckedModeBanner: false,
            home: Scaffold(
              backgroundColor: const Color(0xFFEFF3F8),
              body: Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'Hb Payroll',
                        style: TextStyle(
                          color: Color(0xFF08255F),
                          fontSize: 25,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 16),
                      if (snapshot.hasError) ...[
                        const Text(
                          'Unable to start Hb Payroll. Please try again.',
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: () =>
                              setState(() => _startup = _restoreSession()),
                          child: const Text('Retry'),
                        ),
                      ] else ...[
                        const CircularProgressIndicator(),
                        const SizedBox(height: 12),
                        const Text('Opening Hb Payroll…'),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      );
}

final _payrollNavigatorKey = GlobalKey<NavigatorState>();

class HasaniPayrollApp extends StatelessWidget {
  const HasaniPayrollApp({super.key});

  Widget _homePage() {
    final user = AppService.instance.currentUser;
    if (user?.isSuperAdmin == true) return const SuperAdminDashboard();
    if (user != null &&
        (user.adminScoped || user.adminDelegations.isNotEmpty)) {
      return ScopedAdministration(user: user);
    }
    if (user?.isAdmin == true && user?.staffScope == 'requests') {
      return const RequestAdminDashboard();
    }
    if (user?.isAdmin == true) return const AdminDashboard();
    if (user?.isBranch == true) return const BranchPortal();
    if (user?.isEmployee == true) return const EmployeePortal();
    return const LoginScreen();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Hasani Books Payroll Portal',
      navigatorKey: _payrollNavigatorKey,
      debugShowCheckedModeBanner: false,
      builder: (context, child) => PlayUpdateGate(
        child: kIsWeb
            ? _PayrollCorporateFooter(child: child ?? const SizedBox.shrink())
            : child ?? const SizedBox.shrink(),
      ),
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF08255F),
          brightness: Brightness.light,
        ).copyWith(
          primary: const Color(0xFF08255F),
          onPrimary: Colors.white,
          primaryContainer: const Color(0xFFDCE8F8),
          secondary: const Color(0xFF315E8F),
          onSecondary: Colors.white,
          secondaryContainer: const Color(0xFFE4ECF5),
          tertiary: const Color(0xFF163F70),
          surface: const Color(0xFFF9FBFE),
          onSurface: const Color(0xFF12213A),
          outline: const Color(0xFFA8B5C7),
        ),
        scaffoldBackgroundColor: const Color(0xFFEFF3F8),
        textTheme: const TextTheme(
          bodyLarge: TextStyle(color: Color(0xFF263750), height: 1.45),
          bodyMedium: TextStyle(color: Color(0xFF5C6D83), height: 1.4),
          titleLarge: TextStyle(
            color: Color(0xFF08255F),
            fontWeight: FontWeight.w800,
          ),
          titleMedium: TextStyle(
            color: Color(0xFF08255F),
            fontWeight: FontWeight.w700,
          ),
        ),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFF08255F),
          foregroundColor: Colors.white,
          elevation: 5,
          shadowColor: Color(0x5508255F),
          centerTitle: false,
        ),
        cardTheme: CardThemeData(
          elevation: 7,
          shadowColor: const Color(0x3308255F),
          color: const Color(0xFFF9FBFE),
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: const BorderSide(color: Color(0xFFD7E0EC)),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: const Color(0xFFFCFDFF),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: const BorderSide(color: Color(0xFFD8CDD9)),
          ),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: const BorderSide(color: Color(0xFFD8CDD9)),
          ),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: const BorderSide(
              color: Color(0xFF315E8F),
              width: 2,
            ),
          ),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xFF08255F),
            foregroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: const BorderSide(color: Color(0xFF315E8F)),
            ),
          ),
        ),
        elevatedButtonTheme: ElevatedButtonThemeData(
          style: ElevatedButton.styleFrom(
            backgroundColor: const Color(0xFF08255F),
            foregroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: const BorderSide(color: Color(0xFF315E8F)),
            ),
          ),
        ),
      ),
      home: _homePage(),
    );
  }
}

class _PayrollCorporateFooter extends StatelessWidget {
  const _PayrollCorporateFooter({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Expanded(child: child),
        Material(
          color: Colors.white,
          child: Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: Color(0xFFDCE3EC))),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            child: Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              children: [
                Text(
                  '© ${DateTime.now().toUtc().add(const Duration(hours: 8)).year} HASANI EDAR SDN. BHD. · 199801000949 (457075-U) · All Rights Reserved.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 11,
                    color: Color(0xFF475569),
                  ),
                ),
                TextButton(
                  onPressed: _showContact,
                  style: TextButton.styleFrom(
                    foregroundColor: const Color(0xFF233D75),
                    minimumSize: Size.zero,
                    padding: const EdgeInsets.all(5),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                  child: const Text(
                    'Contact Us',
                    style: TextStyle(
                      fontSize: 11,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  void _showContact() {
    final context = _payrollNavigatorKey.currentState?.overlay?.context;
    if (context == null) return;
    showDialog<void>(
      context: context,
      builder: (context) => const _ExecutiveContactDialog(),
    );
  }
}

class _ExecutiveContactDialog extends StatelessWidget {
  const _ExecutiveContactDialog();

  @override
  Widget build(BuildContext context) {
    final compact = MediaQuery.sizeOf(context).width < 600;
    final identity = Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xFF24466B), Color(0xFF102B4C)],
        ),
      ),
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Center(
            child: Container(
              width: compact ? 56 : 88,
              height: compact ? 56 : 88,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: Colors.white.withAlpha(15),
                border: Border.all(color: const Color(0xFF7894B6)),
              ),
              child: Icon(
                Icons.support_agent,
                size: compact ? 32 : 50,
                color: const Color(0xFFD8E5F4),
              ),
            ),
          ),
          const SizedBox(height: 18),
          const Text(
            "Let's connect.",
            style: TextStyle(
              fontSize: 23,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 6),
          const Text(
            'HASANI PAYROLL',
            style: TextStyle(
              fontSize: 10,
              letterSpacing: 1.4,
              color: Color(0xFFA8BFDC),
            ),
          ),
          const SizedBox(height: 14),
          Container(width: 32, height: 2, color: const Color(0xFFC9A76C)),
        ],
      ),
    );
    final details = Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Contact Us',
                  style: TextStyle(
                    fontSize: 21,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF142D4E),
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Close',
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close, color: Color(0xFF64748B)),
              ),
            ],
          ),
          const Text(
            'Corporate support',
            style: TextStyle(fontSize: 12, color: Color(0xFF64748B)),
          ),
          const Divider(height: 28),
          _contactRow(
            Icons.phone_outlined,
            'TELEPHONE',
            '+60 19-475 7733',
            'tel:+60194757733',
          ),
          const Divider(height: 24),
          _contactRow(
            Icons.mail_outline,
            'EMAIL ADDRESS',
            'hasanibooks.acc@gmail.com',
            'mailto:hasanibooks.acc@gmail.com',
          ),
          const Divider(height: 28),
          const Text(
            'HASANI EDAR SDN. BHD.',
            style: TextStyle(
              fontSize: 10,
              letterSpacing: .6,
              color: Color(0xFF64748B),
            ),
          ),
        ],
      ),
    );
    return Dialog(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      insetPadding: const EdgeInsets.all(16),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      clipBehavior: Clip.antiAlias,
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 570),
        child: SingleChildScrollView(
          child: compact
              ? Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [identity, details],
                )
              : IntrinsicHeight(
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SizedBox(width: 190, child: identity),
                      Expanded(child: details),
                    ],
                  ),
                ),
        ),
      ),
    );
  }

  Widget _contactRow(IconData icon, String label, String value, String uri) {
    return InkWell(
      onTap: () => openPayrollContact(uri),
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Row(
          children: [
            Icon(icon, color: const Color(0xFF294B76), size: 22),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: const TextStyle(
                      fontSize: 10,
                      letterSpacing: .8,
                      color: Color(0xFF64748B),
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    value,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF142D4E),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
