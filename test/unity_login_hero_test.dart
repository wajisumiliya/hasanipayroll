import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/unity_login_hero.dart';

void main() {
  test('Malaysia midnight and final second are correct', () {
    final start = UnityRamadanSeason.startUtc;
    expect(start, DateTime.utc(2027, 2, 7, 16));
    expect(UnityRamadanSeason.expectedDate, '8 February 2027');
    expect(
        UnityRamadanSeason.remainingSeconds(
          start.subtract(const Duration(milliseconds: 1)),
        ),
        1);
    expect(UnityRamadanSeason.remainingSeconds(start), 0);
    expect(UnityRamadanSeason.isCountingDown(start), isFalse);
    expect(UnityRamadanSeason.isRamadan(start), isTrue);
    expect(UnityRamadanSeason.isRamadan(UnityRamadanSeason.endUtc), isFalse);
    expect(
        UnityRamadanSeason.isCountingDown(DateTime.utc(2026, 12, 1)), isFalse);
    expect(
        UnityRamadanSeason.isCountingDown(DateTime.utc(2028, 1, 1)), isFalse);
    expect(UnityRamadanSeason.isRamadan(DateTime.utc(2028, 1, 1)), isFalse);
  });

  testWidgets('countdown updates and becomes an inclusive greeting',
      (tester) async {
    final start = UnityRamadanSeason.startUtc;
    Future<void> show(DateTime now) => tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: Center(
                child: SizedBox(
                  width: 280,
                  child: UnityRamadanPanel(now: now),
                ),
              ),
            ),
          ),
        );
    await show(start.subtract(const Duration(days: 1, seconds: 2)));
    expect(find.text('Countdown to Ramadan'), findsOneWidget);
    expect(find.text('01'), findsOneWidget);
    expect(find.text('02'), findsOneWidget);
    expect(find.textContaining('Subject to official announcement'),
        findsOneWidget);
    await show(start.subtract(const Duration(seconds: 1)));
    expect(tester.widget<Text>(find.byKey(const ValueKey('ramadan-SEC'))).data,
        '01');
    await show(start);
    expect(find.text('Ramadan Mubarak'), findsOneWidget);
    expect(find.text('Warm wishes to all who observe.'), findsOneWidget);
    await show(UnityRamadanSeason.endUtc);
    expect(find.byKey(const ValueKey('unity-ramadan-panel')), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
