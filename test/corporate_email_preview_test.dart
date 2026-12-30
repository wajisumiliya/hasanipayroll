import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/corporate_email_preview.dart';

void main() {
  testWidgets('corporate preview shows original logo and secure action',
      (tester) async {
    await tester.binding.setSurfaceSize(const Size(375, 812));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: CorporateEmailPreview(
              preview: {
                'subject': 'Payroll notification',
                'body': 'Please review your payroll record.',
                'show_portal': true,
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final logo = tester.widget<Image>(find.byType(Image));
    expect(
      (logo.image as AssetImage).assetName,
      'assets/hasani_books_logo_card.jpg',
    );
    expect(find.text('Payroll notification'), findsOneWidget);
    expect(find.text('Open payroll portal →'), findsOneWidget);
    expect(find.text('Private & confidential'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('connectivity test preview does not show a portal action',
      (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: CorporateEmailPreview(
              preview: {
                'subject': 'Hasani Payroll email connectivity test',
                'text': 'Test notification.\n\nHasani Payroll Management',
              },
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Test notification.'), findsOneWidget);
    expect(find.text('Open payroll portal →'), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
