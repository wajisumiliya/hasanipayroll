import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/theme/sapphire_admin_theme.dart';
import 'package:hasani_payroll_portal/widgets/modern_admin_navigation.dart';
import 'package:hasani_payroll_portal/widgets/premium_portal_sidebar.dart';
import 'package:hasani_payroll_portal/widgets/sapphire_navigation_icon.dart';

void main() {
  testWidgets('Sapphire 3D icons are bundled for every admin navigation label',
      (tester) async {
    const labels = [
      'Overview',
      'Employees',
      'Celebrations',
      'Attendance',
      'Payroll',
      'Salary Report',
      'Employee Payslips',
      'EA Forms',
      'Edit Payroll',
      'RHB Layout',
      'Reports',
      'Settings',
      'Branch Passwords',
      'Status View',
      'Attendance Late',
      'Logout',
    ];
    final bundle = <String>{};
    for (final label in labels) {
      final asset = SapphireNavigationIcon.assetFor(label)!;
      expect(bundle.add(asset), isTrue);
      final data = await tester.runAsync(() => rootBundle.load(asset));
      expect(data!.lengthInBytes, greaterThan(0));
    }
    expect(SapphireNavigationIcon.assetFor('Future route'), isNull);
    await tester.pumpWidget(const MaterialApp(
      home: Scaffold(
        body: SapphireNavigationIcon(
          label: 'Future route',
          fallback: Icons.help_outline,
        ),
      ),
    ));
    expect(find.byIcon(Icons.help_outline), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Sapphire navigation preserves provided routes and callbacks',
      (tester) async {
    final routes = <String>[];
    await tester.pumpWidget(MaterialApp(
      theme: SapphireAdmin.theme(ThemeData.light()),
      home: Scaffold(
        body: ModernAdminSidebar(
          name: 'Admin User',
          detail: 'Administrator',
          items: [
            PremiumPortalSidebarItem(
              label: 'Overview',
              icon: Icons.dashboard_outlined,
              selected: true,
              onTap: () => routes.add('overview'),
            ),
            PremiumPortalSidebarItem(
              label: 'Payroll',
              icon: Icons.wallet_outlined,
              selected: false,
              onTap: () => routes.add('payroll'),
            ),
          ],
          onLogout: () => routes.add('logout'),
        ),
      ),
    ));
    await tester.tap(find.text('Payroll'));
    await tester.tap(find.text('Logout'));
    expect(routes, ['payroll', 'logout']);
    expect(find.text('Employees'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Workflow guide fits compact and desktop widths', (tester) async {
    for (final width in [320.0, 1024.0]) {
      await tester.binding.setSurfaceSize(Size(width, 600));
      await tester.pumpWidget(MaterialApp(
        theme: SapphireAdmin.theme(ThemeData.light()),
        home: const Scaffold(
          body: Padding(
            padding: EdgeInsets.all(12),
            child: SapphireWorkflowGuide(steps: [
              (Icons.file_copy_outlined, 'Generate private drafts'),
              (Icons.picture_as_pdf_outlined, 'Review EA PDFs'),
              (Icons.publish_outlined, 'Publish to employees'),
            ]),
          ),
        ),
      ));
      expect(find.text('Review EA PDFs'), findsOneWidget);
      expect(tester.takeException(), isNull);
    }
    await tester.binding.setSurfaceSize(null);
  });
}
