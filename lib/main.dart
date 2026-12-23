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
import 'widgets/company_footer_link_stub.dart'
    if (dart.library.html) 'widgets/company_footer_link_web.dart';

final _payrollNavigatorKey = GlobalKey<NavigatorState>();
bool _contactDialogOpen = false;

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
      debugShowCheckedModeBanner: false,
      navigatorKey: _payrollNavigatorKey,
      builder: (context, child) => PlayUpdateGate(
        child: kIsWeb
            ? Column(
                children: [
                  Expanded(child: child ?? const SizedBox.shrink()),
                  if (MediaQuery.viewInsetsOf(context).bottom == 0)
                    const _CompanyFooter(),
                ],
              )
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

class _CompanyFooter extends StatelessWidget {
  const _CompanyFooter();

  Future<void> _showContact() async {
    final navigator = _payrollNavigatorKey.currentState;
    final dialogContext = navigator?.overlay?.context;
    if (dialogContext == null || _contactDialogOpen) return;
    _contactDialogOpen = true;
    try {
      await showDialog<void>(
        context: dialogContext,
        builder: (context) => AlertDialog(
          title: const Text('Contact Us'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextButton(
                onPressed: () => openCompanyContact('tel:+60194757733'),
                child: const Text('+60 19-475 7733'),
              ),
              TextButton(
                onPressed: () => openCompanyContact(
                    'mailto:hasanibooks.acc@gmail.com'),
                child: const Text('hasanibooks.acc@gmail.com'),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('Close'),
            ),
          ],
        ),
      );
    } finally {
      _contactDialogOpen = false;
    }
  }

  @override
  Widget build(BuildContext context) => Material(
        color: Theme.of(context).colorScheme.surface,
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
            child: DefaultTextStyle(
              style: TextStyle(
                fontSize: 11,
                color: Theme.of(context).colorScheme.onSurface,
              ),
              child: Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                children: [
                  Text('© ${DateTime.now().year} HASANI EDAR SDN. BHD.'),
                  const Text('199801000949 (457075-U)'),
                  const Text('All Rights Reserved.'),
                  TextButton(
                    onPressed: _showContact,
                    child: const Text('Contact Us', style: TextStyle(fontSize: 11)),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
}
