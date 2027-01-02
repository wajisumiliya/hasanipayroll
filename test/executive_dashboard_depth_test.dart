import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/executive_dashboard_depth.dart';

void main() {
  testWidgets(
      'gross chart proportions preserve small saved amounts and missing months',
      (tester) async {
    int? selected;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: ExecutiveGrossChart(
          months: [
            DateTime(2026, 11),
            DateTime(2026, 12),
            DateTime(2027, 1),
            DateTime(2027, 2),
          ],
          values: const [414434.75, 2290.0, 0.0, null],
          activeIndex: 1,
          onSelect: (index) => selected = index,
        ),
      ),
    ));
    final big = tester
        .getSize(find.byKey(const ValueKey('executive-gross-bar-0')))
        .height;
    final small = tester
        .getSize(find.byKey(const ValueKey('executive-gross-bar-1')))
        .height;
    expect(big, greaterThan(100));
    expect(small / big, closeTo(2290 / 414434.75, .001));
    expect(
        tester
            .getSize(find.byKey(const ValueKey('executive-gross-bar-2')))
            .height,
        0);
    expect(find.byKey(const ValueKey('executive-gross-bar-3')), findsNothing);
    await tester.tap(find.byKey(const ValueKey('executive-gross-month-1')));
    expect(selected, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('compact chart retains exact scale and missing-month semantics',
      (tester) async {
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: ExecutiveGrossChart(
          months: [
            DateTime(2026, 11),
            DateTime(2026, 12),
            DateTime(2027, 1),
          ],
          values: const [414434.75, 2290.0, null],
          activeIndex: 1,
          compact: true,
          onSelect: (_) {},
        ),
      ),
    ));
    final big = tester
        .getSize(find.byKey(const ValueKey('executive-gross-bar-0')))
        .height;
    final small = tester
        .getSize(find.byKey(const ValueKey('executive-gross-bar-1')))
        .height;
    expect(big, lessThan(100));
    expect(small / big, closeTo(2290 / 414434.75, .001));
    expect(find.byKey(const ValueKey('executive-gross-bar-2')), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('payroll ring handles exact endpoint and normal shares',
      (tester) async {
    for (final share in [0.0, .87, 1.0]) {
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(body: ExecutivePayrollRing(netShare: share)),
      ));
      expect(tester.takeException(), isNull);
    }
  });
}
