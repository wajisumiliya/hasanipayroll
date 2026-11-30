import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/services/login_habitat_scene.dart';
import 'package:hasani_payroll_portal/widgets/animated_waterfall_scene.dart';

void main() {
  testWidgets('Water flows, pauses in background, and respects reduced motion',
      (tester) async {
    Future<void> show({bool reduceMotion = false}) => tester.pumpWidget(
          MaterialApp(
            home: MediaQuery(
              data: MediaQueryData(disableAnimations: reduceMotion),
              child: const SizedBox.expand(
                child: AnimatedWaterfallScene(
                    scene: LoginHabitatScene(1, 'morning')),
              ),
            ),
          ),
        );
    await show();
    final paint = tester.widget<CustomPaint>(find
        .descendant(
            of: find.byType(AnimatedWaterfallScene),
            matching: find.byType(CustomPaint))
        .last);
    var repaints = 0;
    paint.painter!.addListener(() => repaints++);
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(repaints, greaterThan(0));
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    final paused = repaints;
    await tester.pump(const Duration(seconds: 1));
    expect(repaints, paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(milliseconds: 100));
    expect(repaints, greaterThan(paused));
    await show(reduceMotion: true);
    expect(
        find.descendant(
            of: find.byType(AnimatedWaterfallScene),
            matching: find.byType(CustomPaint)),
        findsNothing);
    expect(find.byType(Image), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    expect(tester.takeException(), isNull);
  });
}
