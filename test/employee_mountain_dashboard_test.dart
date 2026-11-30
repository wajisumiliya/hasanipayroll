import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/models/payroll.dart';
import 'package:hasani_payroll_portal/widgets/employee_mountain_dashboard.dart';

Employee sample() => Employee(
    employeeId: 'EMP001',
    name: 'Sample Employee',
    designation: 'Accountant',
    department: 'Accounts',
    email: '',
    newIcNo: '',
    bankCode: '',
    bankAccount: '',
    branchId: 'Head Office');

void main() {
  const security = MethodChannel('com.hasani.payroll/screen_security');
  for (final width in [360.0, 790.0, 1320.0]) {
    testWidgets('mountain dashboard keeps privacy and actions at width $width',
        (tester) async {
      tester.view.physicalSize = Size(width, 1100);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final calls = <String>[];
      final pages = <int>[];
      var payslips = 0;
      final messenger =
          TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
      messenger.setMockMethodCallHandler(security, (call) async {
        calls.add(call.method);
        return null;
      });
      addTearDown(() => messenger.setMockMethodCallHandler(security, null));
      await tester.pumpWidget(MaterialApp(
          home: Scaffold(
              body: EmployeeMountainDashboard(
                  employee: sample(),
                  now: DateTime.utc(2026, 11, 30, 2),
                  period: 'November 2026',
                  gross: 'RM ••••••',
                  deductions: 'RM ••••••',
                  net: 'RM ••••••',
                  status: 'Not checked in',
                  statusColor: Colors.orange,
                  checkIn: '--:--',
                  checkOut: '--:--',
                  unread: 5,
                  isLocal: false,
                  onNavigate: pages.add,
                  onPayslip: () => payslips++))));
      await tester.pump();
      expect(find.text('RM ••••••'), findsNWidgets(3));
      expect(find.text('EMPLOYEE IDENTITY'), findsOneWidget);
      expect(find.text('Not set'), findsOneWidget);
      expect(find.text('5 unread'), findsOneWidget);
      expect(calls, contains('enableSecureScreen'));
      await tester.ensureVisible(find.text('View Payslip'));
      await tester.tap(find.text('View Payslip'));
      expect(payslips, 1);
      for (final label in ['Payslips', 'OT Request', 'Bank Info', 'Password']) {
        await tester.ensureVisible(find.text(label));
        await tester.tap(find.text(label));
        await tester.pump();
      }
      expect(pages, [1, 6, 4, 5]);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      expect(calls.last, 'disableSecureScreen');
    });
  }
  testWidgets(
      'local staff retain leave access and no-payroll state stays explicit',
      (tester) async {
    tester.view.physicalSize = const Size(400, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final pages = <int>[];
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: EmployeeMountainDashboard(
                employee: sample(),
                now: DateTime.utc(2026, 11, 30),
                period: 'Salary Overview',
                gross: '—',
                deductions: '—',
                net: '—',
                status: 'Not checked in',
                statusColor: Colors.orange,
                checkIn: '--:--',
                checkOut: '--:--',
                unread: 0,
                isLocal: true,
                onNavigate: pages.add))));
    expect(
        tester
            .widget<FilledButton>(
                find.widgetWithText(FilledButton, 'No payslip available'))
            .onPressed,
        isNull);
    await tester.ensureVisible(find.text('Leave'));
    await tester.tap(find.text('Leave'));
    expect(pages, [3]);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
