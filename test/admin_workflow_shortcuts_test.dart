import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/admin_workflow_shortcuts.dart';

void main() {
  testWidgets(
      'regular admin shortcuts open the existing tools with reduced motion',
      (tester) async {
    final pages = <int>[];
    await tester.pumpWidget(MaterialApp(
      home: MediaQuery(
        data: const MediaQueryData(disableAnimations: true),
        child: Scaffold(
          body: Align(
            alignment: Alignment.topLeft,
            child: SizedBox(
                width: 340,
                child: AdminWorkflowShortcuts(onNavigate: pages.add)),
          ),
        ),
      ),
    ));

    for (final page in [3, 2, 12, 8]) {
      await tester.tap(find.byKey(ValueKey('admin-shortcut-$page')));
    }
    expect(pages, [3, 2, 12, 8]);
    expect(tester.takeException(), isNull);
  });
}
