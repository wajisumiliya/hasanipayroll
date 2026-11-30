import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/branch_nature_components.dart';

void main() {
  for (final width in [320.0, 790.0, 1440.0]) {
    testWidgets('branch staff actions and long names remain usable at $width',
        (tester) async {
      tester.view.physicalSize = Size(width, 1100);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var views = 0;
      var edits = 0;
      await tester.pumpWidget(MaterialApp(
          home: Scaffold(
              body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(children: [
          BranchNatureBanner(
              branchName: 'SUNGAI PETANI BRANCH',
              now: DateTime.utc(2026, 11, 30)),
          const SizedBox(height: 16),
          BranchNatureSurface(
              child: BranchStaffTable(entries: [
            BranchStaffEntry(
              name: 'SAMPLE EMPLOYEE WITH A LONG FULL NAME',
              id: 'EMP001',
              department: 'Customer Service and Administration',
              status: 'Transferred',
              statusColor: Colors.blue,
              onView: () => views++,
              onEdit: () => edits++,
            )
          ])),
        ]),
      ))));
      await tester.pump();
      expect(
          find.text('SAMPLE EMPLOYEE WITH A LONG FULL NAME'), findsOneWidget);
      await tester.ensureVisible(find.text('View'));
      await tester.tap(find.text('View'));
      await tester.ensureVisible(find.text('Edit'));
      await tester.tap(find.text('Edit'));
      expect(views, 1);
      expect(edits, 1);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    });
  }
  testWidgets('attendance opens the selected employee without editing identity',
      (tester) async {
    var opens = 0;
    await tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: BranchStaffTable(attendance: true, entries: [
      BranchStaffEntry(
          name: 'Sample Employee',
          id: 'EMP001',
          department: 'Accounts',
          status: 'Active',
          statusColor: Colors.green,
          onView: () => opens++),
    ]))));
    await tester.tap(find.text('View attendance'));
    expect(opens, 1);
    expect(find.text('Edit'), findsNothing);
  });
  testWidgets('report stays protected and unlock cannot be submitted twice',
      (tester) async {
    var unlocks = 0;
    Future<void> show(bool busy) => tester.pumpWidget(MaterialApp(
        home: Scaffold(
            body: BranchDailyReportLock(
                branchName: 'SP-EDAR',
                unlocking: busy,
                onUnlock: () => unlocks++))));
    await show(false);
    expect(find.text('Daily Report is protected'), findsOneWidget);
    expect(find.byType(TextFormField), findsNothing);
    await tester.tap(find.text('Unlock Daily Report'));
    expect(unlocks, 1);
    await show(true);
    final button = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(button.onPressed, isNull);
    expect(find.text('Checking PIN...'), findsOneWidget);
  });
}
