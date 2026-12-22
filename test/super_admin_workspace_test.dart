import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/super_admin_workspace.dart';

void main() {
  testWidgets('owner payroll shortcut opens the existing payroll destination',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(1400, 850));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final destinations = <int>[];
    await tester.pumpWidget(MaterialApp(
      home: SuperAdminWorkspace(
        selected: 0,
        ownerName: 'Hasani',
        onNavigate: destinations.add,
        onLogout: () {},
        page: SuperAdminOverview(
          month: DateTime(2026, 12),
          data: Future.value({
            'employees': [1, 2],
            'payroll': [1],
            'branches': [1],
          }),
          onRefresh: () {},
          onNavigate: destinations.add,
        ),
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.bySemanticsLabel('Hasani Books'), findsOneWidget);
    expect(find.text('December 2026'), findsOneWidget);
    expect(find.text('Payroll records this month'), findsOneWidget);
    expect(find.text('Customize Configuration'), findsNWidgets(2));
    await tester.tap(find.byKey(const ValueKey('open-owner-configuration')));
    expect(destinations, [superAdminConfigurationPage]);
    destinations.clear();
    await tester.tap(find.text('Review payroll and publish payslips'));
    expect(destinations, [2]);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Customize Configuration links to overtime rules',
      (tester) async {
    final destinations = <int>[];
    await tester.pumpWidget(MaterialApp(
      home:
          Scaffold(body: SuperAdminConfiguration(onNavigate: destinations.add)),
    ));

    await tester.tap(find.text('Overtime Rules'));
    expect(destinations, [31]);
  });

  testWidgets('mobile menu closes and sends the selected destination',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final destinations = <int>[];
    await tester.pumpWidget(MaterialApp(
      home: SuperAdminWorkspace(
        selected: 0,
        ownerName: 'Hasani',
        onNavigate: destinations.add,
        onLogout: () {},
        page: const SizedBox.shrink(),
      ),
    ));
    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Salary Report'));
    await tester.pumpAndSettle();

    expect(destinations, [20]);
    expect(find.text('Super Admin console'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
