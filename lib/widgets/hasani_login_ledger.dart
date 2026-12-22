import 'package:flutter/material.dart';

/// A short cover-opening sequence that leaves the login form interactive.
class HasaniLoginLedger extends StatefulWidget {
  const HasaniLoginLedger({super.key, this.compact = false});

  final bool compact;

  @override
  State<HasaniLoginLedger> createState() => _HasaniLoginLedgerState();
}

class _HasaniLoginLedgerState extends State<HasaniLoginLedger> {
  bool _hovered = false;

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    const cover = Color(0xFF152945);
    const gold = Color(0xFFE7C785);
    final width = widget.compact ? 220.0 : 260.0;
    final height = widget.compact ? 80.0 : 104.0;
    return Center(
      child: MouseRegion(
        onEnter: (_) => setState(() => _hovered = true),
        onExit: (_) => setState(() => _hovered = false),
        child: TweenAnimationBuilder<double>(
          tween: Tween<double>(end: _hovered && !reduceMotion ? 1 : 0),
          duration:
              reduceMotion ? Duration.zero : const Duration(milliseconds: 180),
          builder: (context, hover, ledger) => Transform(
            alignment: Alignment.center,
            transform: Matrix4.identity()
              ..setEntry(3, 2, .001)
              ..rotateX(-hover * .09)
              ..rotateY(hover * .08),
            child: ledger,
          ),
          child: SizedBox(
            width: width,
            height: height + 5,
            child: TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: 1),
              duration: reduceMotion
                  ? Duration.zero
                  : const Duration(milliseconds: 720),
              curve: Curves.easeInOutCubic,
              builder: (context, open, pages) => Stack(
                children: [
                  Positioned.fill(child: pages!),
                  if (open < 1)
                    Positioned.fill(
                      bottom: 5,
                      child: Transform(
                        alignment: Alignment.centerLeft,
                        transform: Matrix4.identity()
                          ..setEntry(3, 2, .0015)
                          ..rotateY(open * -1.55),
                        child: DecoratedBox(
                          decoration: const BoxDecoration(
                            color: cover,
                            borderRadius: BorderRadius.horizontal(
                              left: Radius.circular(5),
                              right: Radius.circular(12),
                            ),
                            border:
                                Border.fromBorderSide(BorderSide(color: gold)),
                          ),
                          child: const Center(
                              child: Icon(Icons.menu_book_outlined,
                                  color: gold, size: 36)),
                        ),
                      ),
                    ),
                ],
              ),
              child: Container(
                padding: const EdgeInsets.only(bottom: 5),
                decoration: BoxDecoration(
                  color: const Color(0xFFCDBB9D),
                  borderRadius: BorderRadius.circular(11),
                  boxShadow: const [
                    BoxShadow(
                        color: Color(0x33000000),
                        offset: Offset(0, 5),
                        blurRadius: 12),
                  ],
                ),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFFCF6),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFE1D5C0)),
                  ),
                  child: Row(children: [
                    Container(
                      width: 9,
                      margin: const EdgeInsets.symmetric(
                          vertical: 3, horizontal: 3),
                      decoration: BoxDecoration(
                          color: cover, borderRadius: BorderRadius.circular(4)),
                    ),
                    Expanded(
                        child: Padding(
                      padding: const EdgeInsets.fromLTRB(9, 10, 9, 10),
                      child: Image.asset(
                        'assets/hasani_books_logo_card.jpg',
                        semanticLabel: 'Hasani Books',
                        fit: BoxFit.contain,
                      ),
                    )),
                    Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        for (final (color, icon, label) in const [
                          (
                            Color(0xFFE6F3E9),
                            Icons.fact_check_outlined,
                            'Attendance'
                          ),
                          (
                            Color(0xFFE8EFF8),
                            Icons.calculate_outlined,
                            'Payroll'
                          ),
                          (
                            Color(0xFFFBEDD3),
                            Icons.receipt_long_outlined,
                            'Payslips'
                          ),
                          (
                            Color(0xFFF2EBF8),
                            Icons.bar_chart_outlined,
                            'Reports'
                          ),
                        ])
                          Padding(
                            padding: const EdgeInsets.only(right: 4, bottom: 2),
                            child: Tooltip(
                              message: label,
                              child: Container(
                                width: 25,
                                height: widget.compact ? 16 : 21,
                                decoration: BoxDecoration(
                                  color: color,
                                  borderRadius: const BorderRadius.horizontal(
                                      left: Radius.circular(5)),
                                ),
                                child: Icon(icon, color: cover, size: 13),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ]),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
