import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/admin_analytics.dart';

AdminAnalytics fixture({String? branch}) => AdminAnalytics(
      month: DateTime(2026, 1),
      branch: branch,
      branches: const {'A': 'Branch A', 'B': 'Branch B'},
      employees: const [
        {
          'employee_id': 'E1',
          'name': 'Aina',
          'branch_id': 'A',
          'is_active': true
        },
        {
          'employee_id': 'E2',
          'name': 'Other branch',
          'branch_id': 'B',
          'is_active': true
        },
      ],
      payroll: const [
        {
          'employee_id': 'E1',
          'period': '2026-01-01',
          'basic_salary': 3000,
          'epf_employee': 330
        },
        {'employee_id': 'E1', 'period': '2025-12-01', 'basic_salary': 2800},
        {
          'employee_id': 'E2',
          'branch_id': 'B',
          'period': '2026-01-01',
          'basic_salary': 9000
        },
      ],
      activity: Future.value(<String, dynamic>{}),
      grossOf: (r) => AdminAnalytics.number(r['basic_salary']),
      baseOf: (r) => AdminAnalytics.number(r['basic_salary']),
    );

void main() {
  test('uses payroll branch with employee fallback and handles year boundary',
      () {
    final widget = fixture(branch: 'a');
    expect(widget.rows(DateTime(2026, 1)).length, 1);
    expect(widget.rows(DateTime(2025, 12)).single['basic_salary'], 2800);
    expect(widget.rows(DateTime(2025, 11)), isEmpty);
    expect(widget.branchOf({'employee_id': 'E1', 'branch_id': 'B'}), 'B');
    expect(
        AdminAnalytics.deductionsOf(
            {'epf_employee': '330', 'pcb': '12.50', 'advance': 100}),
        442.5);
  });
  for (final width in [390.0, 1440.0]) {
    testWidgets('analytics fit width $width and show real detail',
        (tester) async {
      tester.view.physicalSize = Size(width, 1600);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(MaterialApp(
          home: Scaffold(
              body: SingleChildScrollView(child: fixture(branch: 'A')))));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      if (width == 1440) {
        expect(
            tester.getSize(find.byType(AdminAnalytics)).height, lessThan(480));
        expect(
          tester
              .getSize(
                  find.byKey(const ValueKey('compact-payroll-selected-month')))
              .height,
          lessThan(80),
        );
      }
      expect(find.text('Monthly Gross Payroll Amount'), findsOneWidget);
      expect(find.byType(MonthlyGrossPayrollCards), findsOneWidget);
      expect(find.text('Payroll Summary'), findsOneWidget);
      expect(find.text('Net pay · 89.0%'), findsOneWidget);
      expect(find.text('Deductions · 11.0%'), findsOneWidget);
      expect(find.text('RM 3,000.00'), findsWidgets);
      expect(find.text('No saved payroll'), findsWidgets);
      expect(find.text('+7.1%'), findsOneWidget);
      await tester.ensureVisible(find.text('Dec 2025'));
      await tester.tap(find.text('Dec 2025'));
      await tester.pumpAndSettle();
      expect(find.text('RM 2,800.00'), findsWidgets);
      final totals = find.text('View saved employee totals');
      await tester.ensureVisible(totals);
      await tester.tap(totals);
      await tester.pumpAndSettle();
      expect(find.text('Dec 25 · saved payroll'), findsOneWidget);
      await tester.tap(find.byTooltip('Close'));
      await tester.pumpAndSettle();
      for (final title in [
        'Salary analytics',
        'Attendance monitoring',
        'Branch monitoring',
        'Branch distribution'
      ]) {
        expect(find.text(title), findsNothing);
      }
      await tester.ensureVisible(find.text('View employee breakdown'));
      await tester.tap(find.text('View employee breakdown'));
      await tester.pumpAndSettle();
      expect(find.text('Aina'), findsWidgets);
      expect(find.text('RM 2,670.00'), findsWidgets);
      expect(find.text('Other branch'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
}
