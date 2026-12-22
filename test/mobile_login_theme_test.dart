import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:hasani_payroll_portal/screens/login_screen.dart';

void main() {
  for (final width in [390.0, 1600.0]) {
    testWidgets(
        'login fields remain usable without a companion at width $width',
        (tester) async {
      tester.view.physicalSize = Size(width, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      debugDefaultTargetPlatformOverride = TargetPlatform.windows;
      addTearDown(() => debugDefaultTargetPlatformOverride = null);
      SharedPreferences.setMockInitialValues({});
      await tester.pumpWidget(MaterialApp(
          theme: ThemeData(platform: TargetPlatform.windows),
          home: const LoginScreen(showThemePreview: false)));
      await tester.pump(const Duration(seconds: 2));
      expect(find.byType(TextField), findsNWidgets(2));
      await tester.enterText(find.byType(TextField).first, 'sample-user');
      await tester.enterText(find.byType(TextField).last, 'sample-password');
      await tester.ensureVisible(find.text('SIGN IN'));
      expect(find.text('SIGN IN'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      debugDefaultTargetPlatformOverride = null;
    });
  }

  testWidgets('Android uses the Malaysian scene and secure sign-in controls',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(MaterialApp(
        theme: ThemeData(platform: TargetPlatform.android),
        home: const LoginScreen(showThemePreview: false)));
    await tester.pump(const Duration(seconds: 2));
    expect(
        find.byWidgetPredicate((widget) =>
            widget is Image &&
            widget.image is AssetImage &&
            (widget.image as AssetImage)
                .assetName
                .startsWith('assets/login_malaysia/')),
        findsOneWidget);
    expect(find.text('Employee Sign In'), findsOneWidget);
    expect(find.byType(TextField), findsNWidgets(2));
    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(tester.widget<TextField>(find.byType(TextField).last).obscureText,
        isFalse);
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pump();
    await tester.ensureVisible(find.text('Secure Login'));
    expect(tester.takeException(), isNull);
    tester.view.resetViewInsets();
    await tester.pumpWidget(const SizedBox.shrink());
    debugDefaultTargetPlatformOverride = null;
  });

  testWidgets(
      'narrow desktop/web login cycles seven scenes and keeps logo above fields',
      (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    debugDefaultTargetPlatformOverride = TargetPlatform.windows;
    addTearDown(() => debugDefaultTargetPlatformOverride = null);
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(MaterialApp(
        theme: ThemeData(platform: TargetPlatform.windows),
        home: LoginScreen()));
    await tester.pump(const Duration(seconds: 2));

    const days = [
      ('Mon', 'monday'),
      ('Tue', 'tuesday'),
      ('Wed', 'wednesday'),
      ('Thu', 'thursday'),
      ('Fri', 'friday'),
      ('Sat', 'saturday'),
      ('Sun', 'sunday'),
    ];
    for (final (label, day) in days) {
      final chip = find.widgetWithText(ChoiceChip, label);
      await tester.ensureVisible(chip);
      await tester.tap(chip);
      await tester.pump();
      expect(
          find.byWidgetPredicate((widget) =>
              widget is Image &&
              widget.image is AssetImage &&
              (widget.image as AssetImage)
                  .assetName
                  .endsWith('assets/login_mountains/$day.jpg')),
          findsOneWidget);
      final logo = find.byWidgetPredicate((widget) =>
          widget is Image &&
          widget.image is AssetImage &&
          (widget.image as AssetImage).assetName ==
              'assets/hasani_books_logo_card.jpg');
      expect(logo, findsOneWidget);
      expect(tester.getCenter(logo).dy,
          lessThan(tester.getCenter(find.byType(TextField).first).dy));
      final fieldBounds = tester.getRect(find.byType(TextField).first);
      expect(tester.getCenter(logo).dx,
          inInclusiveRange(fieldBounds.left, fieldBounds.right));
      expect(tester.takeException(), isNull);
    }
    // The keyboard must leave the form scrollable instead of hiding sign in.
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pump();
    await tester.ensureVisible(find.text('SIGN IN'));
    expect(tester.takeException(), isNull);
    tester.view.resetViewInsets();
    await tester.pumpWidget(const SizedBox.shrink());
    debugDefaultTargetPlatformOverride = null;
  });
}
