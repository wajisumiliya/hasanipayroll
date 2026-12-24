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
                  style: const TextStyle(fontSize: 11, color: Color(0xFF475569)),
                ),
                Builder(
                  builder: (context) => InkWell(
                    onTap: () => _showContact(context),
                    child: const Padding(
                      padding: EdgeInsets.all(5),
                      child: Text('Contact Us', style: TextStyle(
                        fontSize: 11, color: Color(0xFF233D75),
                        decoration: TextDecoration.underline,
                      )),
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

  void _showContact(BuildContext context) {
    // The footer is outside the app navigator; use its overlay context.
    final navigator = _findNavigator(context);
    if (navigator == null) return;
    showDialog<void>(
      context: navigator.context,
      builder: (context) => AlertDialog(
        backgroundColor: const Color(0xFF102544),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: Color(0xFFC6A66B)),
        ),
        title: Row(children: [
          const Icon(Icons.support_agent, color: Color(0xFFE6C37C)),
          const SizedBox(width: 12),
          const Expanded(child: Text('Contact Us', style: TextStyle(color: Colors.white))),
          IconButton(
            tooltip: 'Close',
            onPressed: () => Navigator.of(context).pop(),
            icon: const Icon(Icons.close, color: Colors.white),
          ),
        ]),
        content: SizedBox(
          width: 380,
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('HASANI PAYROLL · CORPORATE SUPPORT',
              style: TextStyle(color: Color(0xFFE6C37C), fontSize: 11)),
            const Divider(color: Color(0xFFC6A66B)),
            Card(
              color: Colors.white,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                ListTile(
                  leading: const Icon(Icons.phone_outlined),
                  title: const Text('+60 19-475 7733'),
                  subtitle: const Text('Contact number'),
                  onTap: () => openPayrollContact('tel:+60194757733'),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.mail_outline),
                  title: const Text('hasanibooks.acc@gmail.com'),
                  subtitle: const Text('Email address'),
                  onTap: () => openPayrollContact('mailto:hasanibooks.acc@gmail.com'),
                ),
              ]),
            ),
            const SizedBox(height: 12),
            const Text('HASANI EDAR SDN. BHD.',
              style: TextStyle(color: Color(0xFFE6C37C), fontSize: 11)),
          ]),
        ),
      ),
    );
  }

  NavigatorState? _findNavigator(BuildContext context) {
    NavigatorState? result;
    void visit(Element element) {
      if (result != null) return;
      if (element is StatefulElement && element.state is NavigatorState) {
        result = element.state as NavigatorState;
        return;
      }
      element.visitChildren(visit);
    }
    context.visitAncestorElements((element) {
      if (element.widget is _PayrollCorporateFooter) {
        element.visitChildren(visit);
        return false;
      }
      return true;
    });
    return result;
  }
}
