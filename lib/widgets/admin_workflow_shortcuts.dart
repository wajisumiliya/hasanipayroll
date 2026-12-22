import 'package:flutter/material.dart';

class AdminWorkflowShortcuts extends StatelessWidget {
  const AdminWorkflowShortcuts({super.key, required this.onNavigate});

  final ValueChanged<int> onNavigate;

  static const _tools = [
    (
      3,
      'Attendance',
      Icons.fact_check_outlined,
      Color(0xFF176B63),
      Color(0xFFE6F4EF)
    ),
    (
      2,
      'Payroll',
      Icons.calculate_outlined,
      Color(0xFF215ABD),
      Color(0xFFE9F1FF)
    ),
    (
      12,
      'Payslips',
      Icons.receipt_long_outlined,
      Color(0xFF6845A4),
      Color(0xFFF2ECFC)
    ),
    (
      8,
      'RHB Export',
      Icons.account_balance_outlined,
      Color(0xFF8A5319),
      Color(0xFFFFF1DC)
    ),
  ];

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, constraints) {
          final columns = constraints.maxWidth >= 760
              ? 4
              : constraints.maxWidth >= 320
                  ? 2
                  : 1;
          const gap = 10.0;
          final width =
              (constraints.maxWidth - ((columns - 1) * gap) - .01) / columns;
          return Wrap(
            spacing: gap,
            runSpacing: gap,
            children: [
              for (var index = 0; index < _tools.length; index++)
                SizedBox(
                  width: width,
                  child: _Shortcut(
                    index: index,
                    tool: _tools[index],
                    onTap: () => onNavigate(_tools[index].$1),
                  ),
                ),
            ],
          );
        },
      );
}

class _Shortcut extends StatefulWidget {
  const _Shortcut(
      {required this.index, required this.tool, required this.onTap});

  final int index;
  final (int, String, IconData, Color, Color) tool;
  final VoidCallback onTap;

  @override
  State<_Shortcut> createState() => _ShortcutState();
}

class _ShortcutState extends State<_Shortcut> {
  bool _hovered = false;
  bool _focused = false;

  @override
  Widget build(BuildContext context) {
    final (_, label, icon, accent, stain) = widget.tool;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final active = _hovered || _focused;
    final duration =
        reduceMotion ? Duration.zero : const Duration(milliseconds: 200);
    final surface = Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        key: ValueKey('admin-shortcut-${widget.tool.$1}'),
        onTap: widget.onTap,
        onHover: (value) => setState(() => _hovered = value),
        onFocusChange: (value) => setState(() => _focused = value),
        child: AnimatedContainer(
          duration: duration,
          constraints: const BoxConstraints(minHeight: 66),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            border:
                Border.all(color: active ? accent : const Color(0xFFDCE3EF)),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(children: [
            TweenAnimationBuilder<double>(
              tween: Tween<double>(end: active && !reduceMotion ? 1 : 0),
              duration: duration,
              curve: Curves.easeOutCubic,
              builder: (context, value, glyph) => Transform(
                alignment: Alignment.center,
                transform: Matrix4.identity()
                  ..setEntry(3, 2, .002)
                  ..translateByDouble(
                      0, -value * (widget.index == 2 ? 6 : 3), 0, 1)
                  ..rotateX(widget.index == 0 ? -value * .38 : 0)
                  ..rotateY(widget.index == 1 ? value * .42 : 0)
                  ..rotateZ(widget.index == 3 ? value * -.12 : 0),
                child: glyph,
              ),
              child: Container(
                width: 38,
                height: 38,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: stain,
                  borderRadius: BorderRadius.circular(9),
                  boxShadow: [
                    BoxShadow(
                        color: accent.withAlpha(52), offset: const Offset(0, 2))
                  ],
                ),
                child: Icon(icon, color: accent, size: 21),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
                child: Text(label,
                    style: const TextStyle(
                      color: Color(0xFF18283A),
                      fontWeight: FontWeight.w700,
                    ))),
            Icon(Icons.chevron_right, size: 17, color: accent),
          ]),
        ),
      ),
    );
    if (reduceMotion) return surface;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: 240 + widget.index * 55),
      curve: Curves.easeOutCubic,
      child: surface,
      builder: (context, value, child) => Opacity(
        opacity: .65 + value * .35,
        child: Transform.translate(
            offset: Offset(0, (1 - value) * 8), child: child),
      ),
    );
  }
}
