import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';

/// Calendar dates are interpreted at midnight in Malaysia, independent of the
/// browser's time zone. JAKIM's 2027 calendar is provisional until proclaimed.
class UnityRamadanSeason {
  static final DateTime _startOfYear = DateTime.utc(2026, 12, 31, 16);
  static final DateTime startUtc = _malaysiaMidnight(
    const String.fromEnvironment(
      'RAMADAN_2027_START',
      defaultValue: '2027-02-08',
    ),
    DateTime.utc(2027, 2, 8),
  );
  static final DateTime _configuredEndUtc = _malaysiaMidnight(
    const String.fromEnvironment(
      'RAMADAN_2027_END',
      defaultValue: '2027-03-10',
    ),
    DateTime.utc(2027, 3, 10),
  );

  static DateTime get endUtc {
    final days = _configuredEndUtc.difference(startUtc).inDays;
    return days == 29 || days == 30
        ? _configuredEndUtc
        : startUtc.add(const Duration(days: 30));
  }

  static DateTime _malaysiaMidnight(String value, DateTime fallback) {
    final parsed = DateTime.tryParse('${value}T00:00:00Z');
    final date = parsed != null &&
            parsed.year == 2027 &&
            parsed.toIso8601String().substring(0, 10) == value
        ? parsed
        : fallback;
    return date.subtract(const Duration(hours: 8));
  }

  static bool isCountingDown(DateTime now) =>
      !now.isBefore(_startOfYear) && now.isBefore(startUtc);

  static bool isRamadan(DateTime now) =>
      !now.isBefore(startUtc) && now.isBefore(endUtc);

  static int remainingSeconds(DateTime now) {
    final micros = startUtc.difference(now).inMicroseconds;
    return micros <= 0 ? 0 : (micros + 999999) ~/ 1000000;
  }

  static String get expectedDate {
    final date = startUtc.add(const Duration(hours: 8));
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    return '${date.day} ${months[date.month - 1]} ${date.year}';
  }
}

class UnityLoginHero extends StatelessWidget {
  const UnityLoginHero({super.key, required this.now});

  final DateTime now;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(
          center: Alignment(.25, -.15),
          radius: 1.3,
          colors: [Color(0xFF105652), Color(0xFF032D30)],
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 18, 22, 18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Hasani Payroll',
              style: TextStyle(
                color: Colors.white,
                fontSize: 26,
                fontWeight: FontWeight.w700,
                letterSpacing: -.5,
              ),
            ),
            const SizedBox(height: 5),
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Image.asset(
                  'assets/login_unity_2027.webp',
                  fit: BoxFit.contain,
                  excludeFromSemantics: true,
                  errorBuilder: (_, __, ___) => const Center(
                    child: Icon(
                      Icons.people_outline,
                      color: Color(0xFFF0CF85),
                      size: 72,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 10),
            UnityRamadanPanel(now: now),
          ],
        ),
      ),
    );
  }
}

/// The calling screen supplies its existing one-second wall clock. No extra
/// timer, login request, user profile or religious preference is required.
class UnityRamadanPanel extends StatelessWidget {
  const UnityRamadanPanel({super.key, required this.now});

  final DateTime now;

  static const _gold = Color(0xFFF2D38C);

  Widget _tile(int value, String label) {
    return Container(
      constraints: const BoxConstraints(minWidth: 48),
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF14534D), Color(0xFF062F2D)],
        ),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFF58857A)),
        boxShadow: const [
          BoxShadow(
              color: Color(0x44000000), offset: Offset(0, 3), blurRadius: 5),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            value.toString().padLeft(2, '0'),
            key: ValueKey('ramadan-$label'),
            style: const TextStyle(
              color: _gold,
              fontSize: 26,
              fontWeight: FontWeight.w800,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          Text(
            label,
            style: const TextStyle(color: Colors.white, fontSize: 10),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final counting = UnityRamadanSeason.isCountingDown(now);
    final observing = UnityRamadanSeason.isRamadan(now);
    if (!counting && !observing) return const SizedBox.shrink();

    final seconds = UnityRamadanSeason.remainingSeconds(now);
    return Container(
      key: const ValueKey('unity-ramadan-panel'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: const Color(0xFF073936),
        borderRadius: BorderRadius.circular(17),
        border: Border.all(color: _gold),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.nightlight_round, color: _gold, size: 23),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  counting ? 'Countdown to Ramadan' : 'Ramadan Mubarak',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Color(0xFFFFF4DD),
                    fontSize: 19,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 9),
          if (counting)
            Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                _tile(seconds ~/ 86400, 'DAYS'),
                _tile(seconds ~/ 3600 % 24, 'HRS'),
                _tile(seconds ~/ 60 % 60, 'MIN'),
                _tile(seconds % 60, 'SEC'),
              ],
            )
          else
            const Text(
              'Warm wishes to all who observe.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Colors.white, fontSize: 15),
            ),
          const SizedBox(height: 8),
          Text(
            counting
                ? 'Expected ${UnityRamadanSeason.expectedDate} • Subject to official announcement'
                : 'Dates subject to Malaysia’s official announcement.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFFE6E9DC), fontSize: 11),
          ),
        ],
      ),
    );
  }
}
