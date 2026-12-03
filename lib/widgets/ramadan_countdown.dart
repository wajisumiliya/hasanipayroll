import 'dart:async';
import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

class RamadanCountdown extends StatefulWidget {
  const RamadanCountdown({super.key});

  @override
  State<RamadanCountdown> createState() => _RamadanCountdownState();
}

class _RamadanCountdownState extends State<RamadanCountdown> {
  static const _gold = Color(0xFFFFD98B);
  static const _malaysiaOffset = Duration(hours: 8);
  // Estimated first fasting day, pending Malaysia's official announcement.
  static final _firstFastingDay = DateTime.utc(2027, 2, 8);
  static final _targetUtc = _firstFastingDay.subtract(_malaysiaOffset);

  Timer? _timer;
  DateTime _now = DateTime.now().toUtc();

  @override
  void initState() {
    super.initState();
    if (_now.isBefore(_targetUtc)) {
      _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
        final now = DateTime.now().toUtc();
        setState(() => _now = now);
        if (!now.isBefore(_targetUtc)) timer.cancel();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Widget _digit(int value, String label) => Container(
        constraints: const BoxConstraints(minWidth: 48),
        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 7),
        decoration: BoxDecoration(
          color: const Color(0xFF062344),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: const Color(0x667AC1F9)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              value.toString().padLeft(2, '0'),
              style: const TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w700,
                fontFeatures: [FontFeature.tabularFigures()],
                color: Colors.white,
              ),
            ),
            Text(label, style: const TextStyle(color: _gold, fontSize: 10)),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final remaining = _targetUtc.difference(_now);
    final countingDown = remaining.inMilliseconds > 0;
    final seconds = (remaining.inMilliseconds + 999) ~/ 1000;
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFF987548)),
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFF071E3D), Color(0xFF145B91)],
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 19),
        child: Column(
          children: [
            const Icon(Icons.nightlight_round, color: _gold, size: 34),
            const SizedBox(height: 6),
            const Text(
              'Ramadan Countdown',
              textAlign: TextAlign.center,
              style: TextStyle(color: _gold, fontSize: 21, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 13),
            if (countingDown) ...[
              Wrap(
                alignment: WrapAlignment.center,
                spacing: 6,
                runSpacing: 6,
                children: [
                  _digit(seconds ~/ 86400, 'Days'),
                  _digit(seconds ~/ 3600 % 24, 'Hours'),
                  _digit(seconds ~/ 60 % 60, 'Minutes'),
                  _digit(seconds % 60, 'Seconds'),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'Estimated first fasting day\n${DateFormat('d MMMM yyyy').format(_firstFastingDay)} · Malaysia time',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, color: Colors.white),
              ),
            ] else
              const Text(
                'Countdown complete',
                textAlign: TextAlign.center,
                style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700),
              ),
            const SizedBox(height: 12),
            const Icon(Icons.mosque_outlined, color: Color(0xFFA6D8FF), size: 35),
          ],
        ),
      ),
    );
  }
}
