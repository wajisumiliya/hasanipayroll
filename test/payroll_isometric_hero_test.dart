import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/payroll_isometric_hero.dart';

void main() {
  testWidgets('isometric hero renders and animates without changing data',
      (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SizedBox.square(
            dimension: 480,
            child: PayrollIsometricHero(),
          ),
        ),
      ),
    );
    final artwork = find.byWidgetPredicate(
      (widget) =>
          widget is Image &&
          widget.image is AssetImage &&
          (widget.image as AssetImage).assetName ==
              'assets/payroll_isometric.webp',
    );
    expect(artwork, findsOneWidget);
    final before = tester.getCenter(artwork);
    await tester.pump(const Duration(seconds: 2));
    expect(tester.getCenter(artwork), isNot(before));
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('reduced motion keeps isometric artwork stationary',
      (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(disableAnimations: true),
          child: Scaffold(
            body: SizedBox.square(
              dimension: 320,
              child: PayrollIsometricHero(),
            ),
          ),
        ),
      ),
    );
    final artwork = find.byType(Image);
    final before = tester.getCenter(artwork);
    await tester.pump(const Duration(seconds: 2));
    expect(tester.getCenter(artwork), before);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });
}
