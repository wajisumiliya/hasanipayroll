import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/premium_portal_sidebar.dart';
import 'package:hasani_payroll_portal/widgets/sapphire_navigation_icon.dart';

void main() {
  const branch = [
    'Dashboard',
    'Attendance',
    'Employees',
    'OT Requests',
    'Leave Requests',
    'Daily Report',
  ];
  const employee = [
    'Dashboard',
    'Leave',
    'Attendance',
    'OT Request',
    'Payslip',
    'EA Forms',
    'Bank Information',
    'Change Password',
  ];

  testWidgets('All branch and employee navigation icon assets are bundled',
      (tester) async {
    for (final label in {...branch, ...employee, 'Logout'}) {
      final asset = SapphireNavigationIcon.assetFor(label);
      expect(asset, isNotNull, reason: label);
      final bytes = await tester.runAsync(() => rootBundle.load(asset!));
      expect(bytes!.lengthInBytes, greaterThan(0), reason: label);
    }
  });

  for (final labels in [branch, employee]) {
    testWidgets('Sidebar preserves portal routes: ${labels.length}',
        (tester) async {
      final routes = <String>[];
      await tester.binding.setSurfaceSize(const Size(1000, 760));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: PremiumPortalSidebar(
            portalLabel: 'Portal',
            profileName: 'Test user',
            profileDetail: 'Test account',
            profileIcon: Icons.person,
            mountainStyle: true,
            items: [
              for (final label in labels)
                PremiumPortalSidebarItem(
                  label: label,
                  icon: Icons.dashboard,
                  selected: label == 'Dashboard',
                  onTap: () => routes.add(label),
                ),
            ],
            onLogout: () => routes.add('Logout'),
          ),
        ),
      ));
      await tester.pumpAndSettle();
      expect(find.byType(SapphireNavigationIcon),
          findsNWidgets(labels.length + 1));
      for (final label in labels) {
        await tester.tap(find.text(label));
      }
      await tester.tap(find.text('Logout'));
      expect(routes, [...labels, 'Logout']);
      expect(find.text('Payroll'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
}
