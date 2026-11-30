import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../services/login_habitat_scene.dart';

/// Localized water movement aligned with the seven landscape photographs.
class AnimatedWaterfallScene extends StatefulWidget {
  const AnimatedWaterfallScene({
    super.key,
    required this.scene,
    this.alignment = Alignment.center,
    this.errorBuilder,
  });

  final LoginHabitatScene scene;
  final Alignment alignment;
  final ImageErrorWidgetBuilder? errorBuilder;

  @override
  State<AnimatedWaterfallScene> createState() => _AnimatedWaterfallSceneState();
}

class _AnimatedWaterfallSceneState extends State<AnimatedWaterfallScene>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _flow = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 3),
  );
  bool _active = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final state = WidgetsBinding.instance.lifecycleState;
    _active = state == null || state == AppLifecycleState.resumed;
  }

  void _updateMotion() {
    final enabled = _active &&
        TickerMode.valuesOf(context).enabled &&
        !MediaQuery.disableAnimationsOf(context);
    if (enabled && !_flow.isAnimating) {
      _flow.repeat();
    } else if (!enabled) {
      _flow.stop();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _updateMotion();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    _updateMotion();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _flow.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepaintBoundary(
        child: Stack(fit: StackFit.expand, children: [
          Image.asset(widget.scene.asset,
              alignment: widget.alignment,
              gaplessPlayback: true,
              fit: BoxFit.cover,
              filterQuality: FilterQuality.high,
              errorBuilder: widget.errorBuilder),
          if (!MediaQuery.disableAnimationsOf(context))
            IgnorePointer(
              child: ClipRect(
                child: CustomPaint(
                  painter: _WaterFlowPainter(
                      _flow, widget.scene.weekday, widget.alignment),
                ),
              ),
            ),
        ]),
      );
}

class _WaterFlowPainter extends CustomPainter {
  _WaterFlowPainter(this.flow, this.weekday, this.alignment)
      : super(repaint: flow);
  final Animation<double> flow;
  final int weekday;
  final Alignment alignment;

  // Top and bottom centre/half-width, in normalized photograph coordinates.
  static const falls = [
    [.270, .224, .010, .307, .684, .032],
    [.257, .151, .061, .318, .510, .077],
    [.212, .090, .032, .260, .455, .041],
    [.167, .177, .028, .190, .600, .055],
    [.292, .105, .026, .306, .610, .047],
    [.201, .157, .041, .290, .615, .058],
    [.197, .145, .024, .223, .578, .043],
  ];

  @override
  void paint(Canvas canvas, Size size) {
    if (size.isEmpty) return;
    const source = Size(1672, 941);
    final scale =
        math.max(size.width / source.width, size.height / source.height);
    final fitted = Size(source.width * scale, source.height * scale);
    final origin = alignment.alongOffset(
        Offset(size.width - fitted.width, size.height - fitted.height));
    final f = falls[weekday - 1];
    Offset point(double t, double across) => Offset(
        (f[0] + (f[3] - f[0]) * t + across * (f[2] + (f[5] - f[2]) * t)) *
            source.width,
        (f[1] + (f[4] - f[1]) * t) * source.height);
    canvas.save();
    canvas.translate(origin.dx, origin.dy);
    canvas.scale(scale);
    final mask = Path()
      ..moveTo(point(0, -1).dx, point(0, -1).dy)
      ..lineTo(point(0, 1).dx, point(0, 1).dy)
      ..lineTo(point(1, 1).dx, point(1, 1).dy)
      ..lineTo(point(1, -1).dx, point(1, -1).dy)
      ..close();
    canvas.save();
    canvas.clipPath(mask);
    for (var i = 0; i < 65; i++) {
      final t = (i * .61803398875 + flow.value * 2) % 1;
      final across = math.sin(i * 43.17) * .85;
      final fade = math.sin(t * math.pi);
      final paint = Paint()
        ..color = Colors.white.withValues(alpha: .23 * fade)
        ..strokeWidth = 1.2 + (i % 3) * .6
        ..strokeCap = StrokeCap.round;
      canvas.drawLine(
          point(t, across), point(math.min(1, t + .045), across), paint);
    }
    canvas.restore();
    final base = point(1, 0);
    for (var i = 0; i < 7; i++) {
      final t = (flow.value + i / 7) % 1;
      final paint = Paint()
        ..color = Colors.white.withValues(alpha: .09 * (1 - t))
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7);
      canvas.drawOval(
          Rect.fromCenter(
              center: base + Offset(math.sin(i * 7.1) * 20, -t * 18),
              width: 28 + t * 75,
              height: 8 + t * 17),
          paint);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_WaterFlowPainter oldDelegate) =>
      oldDelegate.weekday != weekday ||
      oldDelegate.alignment != alignment ||
      oldDelegate.flow != flow;
}
