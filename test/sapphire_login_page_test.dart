import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/sapphire_login_page.dart';
import 'package:hasani_payroll_portal/widgets/unity_login_hero.dart';
import 'package:image/image.dart' as img;

void main() {
  testWidgets('desktop Sapphire page renders and preserves the login callbacks',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1599, 800);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final user = TextEditingController();
    final password = TextEditingController();
    addTearDown(user.dispose);
    addTearDown(password.dispose);
    var signIns = 0;
    var resets = 0;
    var hidden = true;
    final now = DateTime.utc(2027, 1, 1, 11, 51, 6);
    const capture = bool.fromEnvironment('SAPPHIRE_CAPTURE');
    if (capture) {
      await tester.runAsync(() async {
        final font = FontLoader('SapphirePreview');
        for (final file in [
          '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
          '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
        ]) {
          font.addFont(File(file).readAsBytes().then(ByteData.sublistView));
        }
        await font.load();
        final icons = FontLoader('MaterialIcons')
          ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
        await icons.load();
      });
    }
    const captureKey = ValueKey('sapphire-capture');
    await tester.pumpWidget(
      MaterialApp(
        theme: capture ? ThemeData(fontFamily: 'SapphirePreview') : null,
        home: RepaintBoundary(
          key: captureKey,
          child: StatefulBuilder(
            builder: (context, setState) => SapphireLoginPage(
              now: now,
              clock: '7:51:06 PM MYT',
              date: 'Fri, 1 Jan 2027',
              weather: 'Sungai Petani · 26°C',
              weatherIcon: Icons.cloud_outlined,
              lighting: const AlwaysStoppedAnimation<double>(.5),
              usernameController: user,
              passwordController: password,
              obscurePassword: hidden,
              loading: false,
              onTogglePassword: () => setState(() => hidden = !hidden),
              onSignIn: () => signIns++,
              onForgotPassword: () => resets++,
            ),
          ),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    await tester.runAsync(() async {
      final context = tester.element(find.byType(SapphireLoginPage));
      await precacheImage(
        const AssetImage('assets/login_sapphire_2027.webp'),
        context,
      );
      await precacheImage(
        const AssetImage('assets/hasani_books_logo_card.jpg'),
        context,
      );
    });
    await tester.pumpAndSettle();
    final background = find.byWidgetPredicate(
      (widget) =>
          widget is Image &&
          widget.image is AssetImage &&
          (widget.image as AssetImage).assetName ==
              'assets/login_sapphire_2027.webp',
    );
    expect(tester.getSize(background), const Size(1599, 800));
    final logo = find.byWidgetPredicate(
      (widget) =>
          widget is Image &&
          widget.image is AssetImage &&
          (widget.image as AssetImage).assetName ==
              'assets/hasani_books_logo_card.jpg',
    );
    expect(logo, findsOneWidget);
    for (final asset in [background, logo]) {
      final raw = find.descendant(of: asset, matching: find.byType(RawImage));
      expect(raw, findsOneWidget);
      expect(tester.widget<RawImage>(raw).image, isNotNull);
    }
    final card =
        tester.getRect(find.byKey(const ValueKey('sapphire-auth-card')));
    expect(card.center.dx, closeTo(1599 / 2, 1));
    expect(card.width, lessThanOrEqualTo(580));
    expect(find.text('37d 04h 08m 54s'), findsOneWidget);
    expect(tester.takeException(), isNull);

    // Optional, isolated CI rendering of the actual shared widget. This never
    // captures employee information or writes files in a normal test run.
    if (capture) {
      await tester.runAsync(() async {
        final boundary = tester.renderObject<RenderRepaintBoundary>(
          find.byKey(captureKey),
        );
        final image = await boundary.toImage(pixelRatio: 1);
        final data = await image.toByteData(format: ui.ImageByteFormat.png);
        final decoded = img.decodePng(data!.buffer.asUint8List())!;
        final preview = img.copyResize(decoded, width: 1200);
        await File('/tmp/sapphire-login-desktop.jpg')
            .writeAsBytes(img.encodeJpg(preview, quality: 72));
        image.dispose();
      });
    }

    await tester.enterText(
        find.byKey(const ValueKey('sapphire-username')), 'demo');
    await tester.enterText(
        find.byKey(const ValueKey('sapphire-password')), 'test');
    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(
        tester
            .widget<TextField>(find.byKey(const ValueKey('sapphire-password')))
            .obscureText,
        isFalse);
    expect(user.text, 'demo');
    expect(password.text, 'test');
    await tester.tap(find.byKey(const ValueKey('sapphire-sign-in')));
    expect(signIns, 1);
    await tester.tap(find.text('Forgot password?'));
    expect(resets, 1);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('narrow layout scrolls and loading disables login',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 480);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final user = TextEditingController();
    final password = TextEditingController();
    addTearDown(user.dispose);
    addTearDown(password.dispose);
    var signs = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: SapphireLoginPage(
          now: DateTime.utc(2027, 1, 1),
          clock: '8:00:00 AM MYT',
          date: 'Fri, 1 Jan 2027',
          weather: 'Sungai Petani · Weather unavailable',
          weatherIcon: Icons.cloud_outlined,
          lighting: const AlwaysStoppedAnimation<double>(0),
          usernameController: user,
          passwordController: password,
          obscurePassword: true,
          loading: true,
          onTogglePassword: () {},
          onSignIn: () => signs++,
          onForgotPassword: () {},
          errorMessage: 'Example error',
        ),
      ),
    );
    await tester.pump();
    final signIn = find.byKey(const ValueKey('sapphire-sign-in'));
    expect(tester.widget<ElevatedButton>(signIn).onPressed, isNull);
    await tester.ensureVisible(signIn);
    await tester.pump(const Duration(milliseconds: 100));
    expect(signs, 0);
    expect(find.text('Example error'), findsOneWidget);
    expect(tester.takeException(), isNull);
    tester.view.physicalSize = const Size(320, 360);
    await tester.pump();
    await tester.ensureVisible(signIn);
    await tester.pump();
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox.shrink());
  });

  testWidgets('new strip shares the tested seasonal boundary', (tester) async {
    final start = UnityRamadanSeason.startUtc;
    Future<void> show(DateTime now) => tester.pumpWidget(
          MaterialApp(home: Scaffold(body: SapphireRamadanStrip(now: now))),
        );
    await show(start.subtract(const Duration(seconds: 1)));
    expect(find.text('00d 00h 00m 01s'), findsOneWidget);
    await show(start);
    expect(find.text('Ramadan Mubarak'), findsOneWidget);
    await show(UnityRamadanSeason.endUtc);
    expect(find.byKey(const ValueKey('sapphire-ramadan-strip')), findsNothing);
    expect(tester.takeException(), isNull);
  });
}
