import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/models/payroll.dart';
import 'package:hasani_payroll_portal/widgets/employee_identity_card.dart';
import 'package:hasani_payroll_portal/widgets/employee_photo.dart';

void main() {
  for (final width in [320.0, 640.0]) {
    testWidgets('corporate credential retains long employee details at $width',
        (tester) async {
      tester.view.physicalSize = Size(width, 1200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      const name = 'Sample Employee With A Long Full Name';
      final employee = Employee(
          employeeId: 'EMP001',
          name: name,
          designation: 'Senior Accounts Executive',
          department: 'Finance and Accounts',
          email: '',
          newIcNo: '',
          bankCode: '',
          bankAccount: '',
          branchId: 'SUNGAI PETANI');
      await tester.pumpWidget(MaterialApp(
          home: Scaffold(
              body: SingleChildScrollView(
                  child: MediaQuery(
                      data: MediaQueryData(
                          size: Size(width, 1200),
                          textScaler: TextScaler.linear(1.3)),
                      child: EmployeeIdentityCard(
                          employee: employee, mountainStyle: true))))));
      await tester.pump();
      expect(find.text(name.toUpperCase()), findsOneWidget);
      expect(find.text('EMP001'), findsOneWidget);
      expect(find.text('Senior Accounts Executive'), findsOneWidget);
      expect(find.text('Finance and Accounts'), findsOneWidget);
      expect(find.text('SP-EDAR'), findsOneWidget);
      expect(find.text('ACTIVE'), findsOneWidget);
      expect(find.text('PEOPLE  •  PAYROLL  •  PROGRESS'), findsOneWidget);
      expect(find.byType(EmployeePhotoImage), findsOneWidget);
      final portrait =
          tester.getSize(find.byKey(const ValueKey('corporate-id-portrait')));
      expect(portrait.height, greaterThan(portrait.width));
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    });
  }
}
