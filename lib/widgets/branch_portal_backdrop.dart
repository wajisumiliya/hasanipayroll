import 'dart:math' as math;

import 'package:flutter/material.dart';

class BranchPortalBackdrop extends StatelessWidget {
  const BranchPortalBackdrop({
    super.key,
    required this.asset,
    required this.child,
  });

  final String? asset;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final photo = asset;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (photo != null)
          Image.asset(
            photo,
            fit: BoxFit.cover,
            opacity: const AlwaysStoppedAnimation<double>(.14),
            excludeFromSemantics: true,
            errorBuilder: (_, __, ___) => const SizedBox.shrink(),
          ),
        child,
        if (!MediaQuery.disableAnimationsOf(context))
          const IgnorePointer(
            child: RepaintBoundary(child: _BranchConfetti()),
          ),
      ],
    );
  }
}

class _BranchConfetti extends StatefulWidget {
  const _BranchConfetti();

  @override
  State<_BranchConfetti> createState() => _BranchConfettiState();
}

class _BranchConfettiState extends State<_BranchConfetti>
    with SingleTickerProviderStateMixin {
  late final AnimationController _motion = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 19),
  )..repeat();

  @override
  Widget build(BuildContext context) =>
      CustomPaint(painter: _BranchConfettiPainter(_motion));

  @override
  void dispose() {
    _motion.dispose();
    super.dispose();
  }
}

class _BranchConfettiPainter extends CustomPainter {
  _BranchConfettiPainter(this.motion) : super(repaint: motion);

  final Animation<double> motion;
  static const _colors = [
    Color(0xFFB87917),
    Color(0xFF2869B2),
    Color(0xFFCF4958),
    Color(0xFF228D79),
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint();
    for (var i = 0; i < 28; i++) {
      final fall = (motion.value + (i * 19 % 31) / 31) % 1;
      final sway = math.sin((fall * 2 + i) * math.pi) * 13;
      final x = size.width * (.03 + .94 * ((i * 37 % 101) / 101)) + sway;
      final y = size.height * fall;
      final opacity = .4 * math.sin(math.pi * fall);
      paint.color = _colors[i % _colors.length].withValues(alpha: opacity);
      canvas.save();
      canvas.translate(x, y);
      canvas.rotate(i + fall * math.pi * 2);
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: Offset.zero, width: 4, height: 7 + i % 3),
          const Radius.circular(1),
        ),
        paint,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_BranchConfettiPainter oldDelegate) =>
      oldDelegate.motion != motion;
}
