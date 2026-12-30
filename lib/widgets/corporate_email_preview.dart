import 'package:flutter/material.dart';

/// A read-only preview of the fixed, server-generated corporate email.
class CorporateEmailPreview extends StatelessWidget {
  const CorporateEmailPreview({super.key, required this.preview});

  final Map<String, dynamic> preview;
  static const _navy = Color(0xFF14283F);
  static const _blue = Color(0xFF29358B);
  static const _muted = Color(0xFF5D6E85);
  static const _line = Color(0xFFE3E8F0);

  @override
  Widget build(BuildContext context) {
    final plain = preview['text']?.toString() ?? '';
    final body = preview['body']?.toString() ?? plain.split('\n\n').first;
    final showPortal = preview['show_portal'] as bool? ??
        plain.contains('https://www.hasanione.com/payroll/');
    final subject = preview['subject']?.toString() ?? '';
    final greeting = preview['greeting']?.toString() ?? 'Hello,';
    final details = (preview['details'] is List
            ? preview['details'] as List
            : const [])
        .whereType<Map>()
        .toList();
    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 640),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SizedBox(height: 18),
            const Text(
              'Email preview',
              style: TextStyle(
                color: _navy,
                fontSize: 16,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Hasani Group Payroll · payroll@hasanione.com',
              style: TextStyle(color: _muted, fontSize: 12),
            ),
            const SizedBox(height: 12),
            Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: _line),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(height: 5, color: _blue),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(28, 26, 28, 22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Image.asset(
                          'assets/hasani_books_logo_card.jpg',
                          width: 220,
                          fit: BoxFit.contain,
                          semanticLabel: 'Hasani Books',
                        ),
                        const SizedBox(height: 16),
                        const Text(
                          'HASANI GROUP',
                          style: TextStyle(
                            color: _blue,
                            letterSpacing: 0.6,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 5),
                        const Text(
                          'Payroll & Workforce Management',
                          style: TextStyle(color: _muted, fontSize: 13),
                        ),
                      ],
                    ),
                  ),
                  const Divider(height: 1, color: _line),
                  Padding(
                    padding: const EdgeInsets.all(28),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          subject,
                          style: const TextStyle(
                            color: _navy,
                            fontSize: 25,
                            height: 1.25,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 20),
                        Text(greeting, style: const TextStyle(color: _navy)),
                        const SizedBox(height: 10),
                        Text(
                          body,
                          style: const TextStyle(
                            color: Color(0xFF42536B),
                            fontSize: 15,
                            height: 1.6,
                          ),
                        ),
                        if (details.isNotEmpty) ...[
                          const SizedBox(height: 20),
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF5F7FB),
                              border: Border.all(color: _line),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                for (final detail in details)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          detail['label'].toString(),
                                          style: const TextStyle(
                                            color: _muted,
                                            fontSize: 12,
                                          ),
                                        ),
                                        Text(
                                          detail['value'].toString(),
                                          style: const TextStyle(
                                            color: _navy,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                        if (showPortal) ...[
                          const SizedBox(height: 20),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 22,
                              vertical: 13,
                            ),
                            decoration: BoxDecoration(
                              color: _blue,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: const Text(
                              'Open payroll portal →',
                              style: TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Sign in securely to review your information.',
                            style: TextStyle(color: _muted, fontSize: 12),
                          ),
                        ],
                        const SizedBox(height: 26),
                        const Text('Regards,'),
                        const Text(
                          'Hasani Payroll Management',
                          style: TextStyle(
                            color: _navy,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const Divider(height: 1, color: _line),
                  const ColoredBox(
                    color: Color(0xFFF5F7FB),
                    child: Padding(
                      padding: EdgeInsets.symmetric(
                        horizontal: 28,
                        vertical: 19,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Private & confidential',
                            style: TextStyle(
                              color: _blue,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'This is an automated notification. Please do not reply.',
                            style: TextStyle(
                              color: _muted,
                              fontSize: 12,
                              height: 1.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
