import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:hasani_payroll_portal/screens/branch_dashboard.dart';
import 'package:hasani_payroll_portal/services/app_service.dart';
import 'package:hasani_payroll_portal/widgets/branch_nature_components.dart';

void main() {
  for (final width in [390.0, 1024.0, 1500.0]) {
    testWidgets(
        'branch portal preserves search, filters and attendance at $width',
        (tester) async {
      tester.view.physicalSize = Size(width, 1100);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final client = MockClient((request) async {
        final path = request.url.path;
        final data = switch (path) {
          '/api/auth/login' => {
              'ok': true,
              'accessToken': 'test-session',
              'user': {
                'role': 'branch',
                'username': 'SUNGAI PETANI',
                'branchId': 'SUNGAI PETANI'
              }
            },
          '/api/employees' => {
              'ok': true,
              'employees': [
                {
                  'employee_id': 'EMP001',
                  'name': 'SAMPLE ACTIVE EMPLOYEE',
                  'branch_id': 'SUNGAI PETANI',
                  'department': 'Accounts',
                  'is_active': true,
                  'employment_status': 'active'
                },
                {
                  'employee_id': 'EMP002',
                  'name': 'SAMPLE RESIGNED EMPLOYEE',
                  'branch_id': 'SUNGAI PETANI',
                  'department': 'Sales',
                  'is_active': false,
                  'employment_status': 'resigned'
                },
              ]
            },
          '/api/payroll' => {'ok': true, 'payroll': []},
          '/api/attendance' => {'ok': true, 'attendance': []},
          _ => <String, dynamic>{'ok': true},
        };
        return http.Response(
            jsonEncode(path.startsWith('/api/data') ? [] : data), 200,
            headers: {'content-type': 'application/json'});
      });
      await http.runWithClient(() async {
        expect(await AppService.instance.login('branch', 'fixture-password'),
            isNull);
        await tester.pumpWidget(const MaterialApp(home: BranchPortal()));
        await tester.pump();
        await tester.pump();
        expect(find.byType(BranchNatureBanner), findsOneWidget);
        expect(find.text('Present today'), findsOneWidget);
        expect(tester.takeException(), isNull);
        if (width < 850) {
          await tester.tap(find.byTooltip('Open navigation menu'));
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 300));
        }
        await tester.tap(find.text('Employees').first);
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 300));
        await tester.pump();
        await tester.pump();
        expect(find.text('SAMPLE ACTIVE EMPLOYEE'), findsOneWidget);
        expect(find.text('SAMPLE RESIGNED EMPLOYEE'), findsOneWidget);
        await tester.ensureVisible(find.text('Resigned (1)'));
        await tester.tap(find.text('Resigned (1)'));
        await tester.pump();
        expect(find.text('SAMPLE ACTIVE EMPLOYEE'), findsNothing);
        expect(find.text('SAMPLE RESIGNED EMPLOYEE'), findsOneWidget);
        await tester.ensureVisible(find.text('All (2)'));
        await tester.tap(find.text('All (2)'));
        await tester.enterText(find.byType(TextField).first, 'EMP001');
        await tester.pump();
        expect(find.text('SAMPLE ACTIVE EMPLOYEE'), findsOneWidget);
        expect(find.text('SAMPLE RESIGNED EMPLOYEE'), findsNothing);
        if (width < 850) {
          await tester.tap(find.byTooltip('Open navigation menu'));
          await tester.pump();
          await tester.pump(const Duration(milliseconds: 300));
        }
        await tester.tap(find.text('Attendance').first);
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 300));
        await tester.pump();
        await tester.pump();
        expect(find.text('SAMPLE ACTIVE EMPLOYEE'), findsOneWidget);
        expect(find.text('SAMPLE RESIGNED EMPLOYEE'), findsNothing);
        expect(find.text('View attendance'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox());
        await AppService.instance.logout();
      }, () => client);
    });
  }
}
