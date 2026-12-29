import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Decorative artwork only. No payroll data or authentication state is used.
class PayrollIsometricHero extends StatefulWidget {
  const PayrollIsometricHero({super.key});

  @override
  State<PayrollIsometricHero> createState() => _PayrollIsometricHeroState();
}

class _PayrollIsometricHeroState extends State<PayrollIsometricHero>
    with SingleTickerProviderStateMixin {
  late final AnimationController _motion;
  Offset _pointer = Offset.zero;

  @override
  void initState() {
    super.initState();
    _motion = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 9),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _motion.stop();
      _motion.value = 0;
      _pointer = Offset.zero;
    } else if (!_motion.isAnimating) {
      _motion.repeat();
    }
  }

  @override
  void dispose() {
    _motion.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    return LayoutBuilder(
      builder: (context, constraints) {
        final size = math.min(constraints.maxWidth, constraints.maxHeight);
        final badgeSize = (size * .11).clamp(30.0, 58.0).toDouble();
        return Center(
          child: SizedBox.square(
            dimension: size,
            child: MouseRegion(
              onHover: reducedMotion
                  ? null
                  : (event) => setState(() {
                        _pointer = Offset(
                          (event.localPosition.dx / size - .5) * 2,
                          (event.localPosition.dy / size - .5) * 2,
                        );
                      }),
              onExit: (_) => setState(() => _pointer = Offset.zero),
              child: ExcludeSemantics(
                child: RepaintBoundary(
                  child: AnimatedBuilder(
                    animation: _motion,
                    child: Image.asset(
                      'assets/payroll_isometric.webp',
                      fit: BoxFit.contain,
                      filterQuality: FilterQuality.medium,
                    ),
                    builder: (context, artwork) {
                      final phase = _motion.value * math.pi * 2;
                      final drift = reducedMotion ? 0.0 : math.sin(phase);
                      final tilt = Matrix4.identity()
                        ..setEntry(3, 2, .001)
                        ..rotateX(reducedMotion ? 0 : -_pointer.dy * .035)
                        ..rotateY(
                          reducedMotion ? 0 : _pointer.dx * .045 + drift * .012,
                        );
                      return Stack(
                        fit: StackFit.expand,
                        children: [
                          Center(
                            child: Transform.translate(
                              offset: Offset(
                                _pointer.dx * 5,
                                drift * 7 + _pointer.dy * 5,
                              ),
                              child: Transform(
                                alignment: Alignment.center,
                                transform: tilt,
                                child: Padding(
                                  padding: EdgeInsets.all(size * .045),
                                  child: artwork,
                                ),
                              ),
                            ),
                          ),
                          Positioned(
                            left: size * .12,
                            top: size * .07,
                            child: _floatingBadge(
                              Icons.analytics_outlined,
                              badgeSize,
                              reducedMotion ? 0 : math.sin(phase + .8) * 9,
                              const Color(0xFF287D87),
                            ),
                          ),
                          Positioned(
                            right: size * .06,
                            bottom: size * .09,
                            child: _floatingBadge(
                              Icons.verified_user_outlined,
                              badgeSize,
                              reducedMotion ? 0 : math.sin(phase + 2.4) * 8,
                              const Color(0xFFB77710),
                            ),
                          ),
                        ],
                      );
                    },
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  Widget _floatingBadge(
    IconData icon,
    double size,
    double lift,
    Color color,
  ) {
    return Transform.translate(
      offset: Offset(0, lift),
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: const Color(0xFFF3FBFA),
          borderRadius: BorderRadius.circular(size * .23),
          border: Border.all(color: Colors.white, width: 1.5),
          boxShadow: const [
            BoxShadow(
              color: Color(0x55042E37),
              offset: Offset(0, 7),
              blurRadius: 12,
            ),
          ],
        ),
        child: Icon(icon, color: color, size: size * .52),
      ),
    );
  }
}
