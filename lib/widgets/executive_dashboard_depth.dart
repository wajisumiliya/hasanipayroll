import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

const executiveNavy = Color(0xFF173E67);
const executiveGold = Color(0xFFC8A66A);

/// Shared dimensional treatment for Sapphire payroll surfaces.
BoxDecoration executiveSurface({double radius = 16, Color? accent}) =>
    BoxDecoration(
      gradient: const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [Colors.white, Color(0xFFF7FAFD)],
      ),
      border: Border.all(color: const Color(0xFFDCE5EE)),
      borderRadius: BorderRadius.circular(radius),
      boxShadow: [
        const BoxShadow(
            color: Color(0x14132D4A), blurRadius: 9, offset: Offset(0, 3)),
        const BoxShadow(
            color: Color(0x12FFFFFF), blurRadius: 2, offset: Offset(0, -1)),
        if (accent != null)
          BoxShadow(
              color: accent.withValues(alpha: .10),
              blurRadius: 6,
              offset: const Offset(0, 2)),
      ],
    );

class ExecutiveMedallion extends StatelessWidget {
  const ExecutiveMedallion(
      {super.key,
      required this.icon,
      this.size = 48,
      this.color = executiveGold});
  final IconData icon;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              Color.lerp(color, Colors.white, .82)!,
              Color.lerp(color, Colors.white, .69)!,
              Color.lerp(color, Colors.white, .38)!,
            ],
          ),
          borderRadius: BorderRadius.circular(size * .24),
          border: Border.all(color: color.withValues(alpha: .45)),
          boxShadow: [
            BoxShadow(
                color: color.withValues(alpha: .16),
                blurRadius: 5,
                offset: const Offset(0, 3)),
          ],
        ),
        child: Icon(icon,
            color: Color.lerp(color, executiveNavy, .62), size: size * .53),
      );
}

/// A real zero-based plot. No fabricated trend, no minimum-height bar, and
/// null (not saved) is deliberately distinct from a saved zero.
class ExecutiveGrossChart extends StatelessWidget {
  const ExecutiveGrossChart({
    super.key,
    required this.months,
    required this.values,
    required this.activeIndex,
    required this.onSelect,
    this.compact = false,
  });

  final List<DateTime> months;
  final List<double?> values;
  final int activeIndex;
  final ValueChanged<int> onSelect;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    if (months.isEmpty) return const SizedBox.shrink();
    final maxValue = values
        .whereType<double>()
        .fold<double>(0, (a, b) => b.isFinite && b > a ? b : a);
    final scale = maxValue > 0 ? maxValue : 1.0;
    final money =
        NumberFormat.currency(locale: 'en_MY', symbol: 'RM ', decimalDigits: 2);
    final compactNumber = NumberFormat.compact(locale: 'en_MY');
    return LayoutBuilder(builder: (context, constraints) {
      final width = math.max(compact ? 480.0 : 560.0, constraints.maxWidth);
      return SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: SizedBox(
          width: width,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (!compact) ...[
                const Text('Gross payroll (RM) · zero baseline',
                    style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: executiveNavy)),
                const SizedBox(height: 10),
              ],
              SizedBox(
                height: compact ? 130 : 204,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SizedBox(
                      width: compact ? 38 : 48,
                      child: Padding(
                        padding: EdgeInsets.only(
                          bottom: compact ? 28 : 40,
                          top: compact ? 18 : 22,
                        ),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            for (final fraction in [1.0, .5, 0.0])
                              Text(compactNumber.format(maxValue * fraction),
                                  style: const TextStyle(
                                      fontSize: 10, color: executiveNavy)),
                          ],
                        ),
                      ),
                    ),
                    SizedBox(width: compact ? 4 : 8),
                    for (var i = 0; i < months.length; i++)
                      Expanded(child: _column(i, scale, money, compactNumber)),
                  ],
                ),
              ),
              if (values.any((value) => value != null && value < 0))
                const Text(
                    'Negative gross adjustments are listed exactly in the month cards below.',
                    style: TextStyle(fontSize: 11, color: executiveNavy)),
            ],
          ),
        ),
      );
    });
  }

  Widget _column(
      int i, double scale, NumberFormat money, NumberFormat compactNumber) {
    final raw = values[i];
    final value = raw != null && raw.isFinite ? raw : null;
    final present = value != null;
    final selected = i == activeIndex;
    final fraction =
        value == null ? 0.0 : (value / scale).clamp(0.0, 1.0).toDouble();
    final label = present ? money.format(value) : 'No saved payroll';
    return Semantics(
      button: true,
      selected: selected,
      label: '${DateFormat('MMMM yyyy').format(months[i])}: $label',
      child: Tooltip(
        message: label,
        child: InkWell(
          key: ValueKey('executive-gross-month-$i'),
          borderRadius: BorderRadius.circular(8),
          onTap: () => onSelect(i),
          child: Column(
            children: [
              SizedBox(
                height: compact ? 18 : 22,
                child: Center(
                  child: Text(present ? compactNumber.format(value) : '—',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          color: executiveNavy,
                          fontSize: 11,
                          fontWeight: FontWeight.w700)),
                ),
              ),
              Expanded(
                child: LayoutBuilder(builder: (context, bounds) {
                  final height = bounds.maxHeight * fraction;
                  return Container(
                    decoration: const BoxDecoration(
                      border:
                          Border(bottom: BorderSide(color: Color(0xFFB7C0CF))),
                    ),
                    alignment: Alignment.bottomCenter,
                    child: value == null
                        ? const Padding(
                            padding: EdgeInsets.only(bottom: 8),
                            child: Icon(Icons.remove_circle_outline,
                                color: Color(0xFF8290A3), size: 17))
                        : SizedBox(
                            key: ValueKey('executive-gross-bar-$i'),
                            height: height,
                            width: math.min(
                                compact ? 28.0 : 42.0, bounds.maxWidth * .65),
                            child: CustomPaint(
                              painter: _ColumnFacePainter(
                                  selected ? executiveGold : executiveNavy),
                            ),
                          ),
                  );
                }),
              ),
              SizedBox(
                height: compact ? 28 : 40,
                child: Center(
                  child: Text(
                    '${DateFormat('MMM').format(months[i])}\n${months[i].year}',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        fontSize: compact ? 10 : 11,
                        color: executiveNavy,
                        fontWeight:
                            selected ? FontWeight.w900 : FontWeight.w500),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ColumnFacePainter extends CustomPainter {
  const _ColumnFacePainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (size.height <= 0 || size.width <= 0) return;
    final bevel = math.min(5.0, math.min(size.width * .16, size.height * .25));
    final front =
        Rect.fromLTWH(0, bevel, size.width - bevel, size.height - bevel);
    canvas.drawRect(
        front,
        Paint()
          ..shader = LinearGradient(
            colors: [Color.lerp(color, Colors.white, .20)!, color],
          ).createShader(front));
    canvas.drawPath(
        Path()
          ..moveTo(0, bevel)
          ..lineTo(bevel, 0)
          ..lineTo(size.width, 0)
          ..lineTo(size.width - bevel, bevel)
          ..close(),
        Paint()..color = Color.lerp(color, Colors.white, .45)!);
    canvas.drawPath(
        Path()
          ..moveTo(size.width - bevel, bevel)
          ..lineTo(size.width, 0)
          ..lineTo(size.width, size.height - bevel)
          ..lineTo(size.width - bevel, size.height)
          ..close(),
        Paint()..color = Color.lerp(color, Colors.black, .28)!);
  }

  @override
  bool shouldRepaint(covariant _ColumnFacePainter oldDelegate) =>
      oldDelegate.color != color;
}

/// Sculpted ring using the exact same share as the adjacent legend.
class ExecutivePayrollRing extends StatelessWidget {
  const ExecutivePayrollRing({
    super.key,
    required this.netShare,
    this.diameter = 150,
  });
  final double netShare;
  final double diameter;

  @override
  Widget build(BuildContext context) => Semantics(
        image: true,
        label: 'Net pay ${(netShare * 100).toStringAsFixed(1)} percent',
        child: SizedBox.square(
          dimension: diameter,
          child: CustomPaint(painter: _RingFacePainter(netShare)),
        ),
      );
}

class _RingFacePainter extends CustomPainter {
  const _RingFacePainter(this.netShare);
  final double netShare;

  @override
  void paint(Canvas canvas, Size size) {
    final width = size.shortestSide * .19;
    final radius = (size.shortestSide - width) / 2 - 6;
    final center = Offset(size.width / 2, size.height / 2 - 3);
    final rect = Rect.fromCircle(center: center, radius: radius);
    final lower = rect.shift(const Offset(0, 5));
    final share = netShare.clamp(0.0, 1.0).toDouble();
    const start = -math.pi / 2;
    final sweep = 2 * math.pi * share;
    void arc(Rect bounds, double from, double amount, Paint paint) {
      if (amount > 0) canvas.drawArc(bounds, from, amount, false, paint);
    }

    Paint stroke(Color color) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..color = color;
    arc(lower, start, sweep, stroke(const Color(0xFF06162D)));
    arc(lower, start + sweep, 2 * math.pi - sweep,
        stroke(const Color(0xFF76511E)));
    arc(
        rect,
        start,
        sweep,
        stroke(executiveNavy)
          ..shader = const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF4B82BF), executiveNavy, Color(0xFF071D3B)],
          ).createShader(rect));
    arc(
        rect,
        start + sweep,
        2 * math.pi - sweep,
        stroke(executiveGold)
          ..shader = const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFFFFE3A3), executiveGold, Color(0xFF8B5D21)],
          ).createShader(rect));
  }

  @override
  bool shouldRepaint(covariant _RingFacePainter oldDelegate) =>
      oldDelegate.netShare != netShare;
}
