import 'dart:async';
import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

class RamadanCountdown extends StatelessWidget {
  const RamadanCountdown({super.key});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        final leftInset =
            width >= 480 ? width * .29 : (width >= 335 ? 70.0 : 16.0);
        return ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: Stack(
            alignment: Alignment.center,
            children: [
              const Positioned.fill(
                child: ColoredBox(color: Color(0xFF071833)),
              ),
              Positioned.fill(
                child: Image.asset(
                  'assets/ramadan_blue_hour.webp',
                  fit: BoxFit.fitHeight,
                  alignment: Alignment.centerLeft,
                  excludeFromSemantics: true,
                ),
              ),
              const Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      colors: [Colors.transparent, Color(0xE6071833)],
                      stops: [.15, .84],
                    ),
                  ),
                ),
              ),
              ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 205),
                child: Padding(
                  padding: EdgeInsets.fromLTRB(leftInset, 22, 15, 35),
                  child: const Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Ramadan Countdown',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          color: Color(0xFFFFF6DE),
                          fontSize: 23,
                          fontWeight: FontWeight.w800,
                          shadows: [Shadow(color: Colors.black, blurRadius: 7)],
                        ),
                      ),
                      SizedBox(height: 12),
                      _RamadanClock(),
                    ],
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

class _RamadanClock extends StatefulWidget {
  const _RamadanClock();

  @override
  State<_RamadanClock> createState() => _RamadanClockState();
}

class _RamadanClockState extends State<_RamadanClock> {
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
        constraints: const BoxConstraints(minWidth: 49),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 7),
        decoration: BoxDecoration(
          color: const Color(0xF5081D3A),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: const Color(0xFF8FC6E8)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              value.toString().padLeft(2, '0'),
              style: const TextStyle(
                fontSize: 21,
                fontWeight: FontWeight.w800,
                fontFeatures: [FontFeature.tabularFigures()],
                color: Color(0xFFFFF6DE),
              ),
            ),
            Text(
              label,
              style: const TextStyle(
                color: Color(0xFFE9F5FF),
                fontSize: 10,
              ),
            ),
          ],
        ),
      );

  @override
  Widget build(BuildContext context) {
    final remaining = _targetUtc.difference(_now);
    if (remaining <= Duration.zero) {
      return const Text(
        'Countdown complete',
        style: TextStyle(color: Colors.white, fontWeight: FontWeight.w700),
      );
    }

    final seconds = (remaining.inMilliseconds + 999) ~/ 1000;
    return Column(
      children: [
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
          style: const TextStyle(
            fontSize: 12,
            color: Colors.white,
            shadows: [Shadow(color: Colors.black, blurRadius: 6)],
          ),
        ),
      ],
    );
  }
}
