import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/widgets/sapphire_login_page.dart';

void main() {
  testWidgets('cold login layout remains usable while assets load',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(1363, 911);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final user = TextEditingController();
    final password = TextEditingController();
    addTearDown(user.dispose);
    addTearDown(password.dispose);
    var signIns = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: SapphireLoginPage(
          now: DateTime.utc(2027, 1, 2),
          clock: '3:36:39 PM MYT',
          date: 'Sat, 2 Jan 2027',
          weather: 'Sungai Petani · Weather unavailable',
          weatherIcon: Icons.cloud_outlined,
          lighting: const AlwaysStoppedAnimation<double>(0),
          usernameController: user,
          passwordController: password,
          obscurePassword: true,
          loading: false,
          onTogglePassword: () {},
          onSignIn: () => signIns++,
          onForgotPassword: () {},
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    final signIn = find.byKey(const ValueKey('sapphire-sign-in'));
    expect(signIn, findsOneWidget);
    await tester.pump();
    expect(tester.takeException(), isNull);

    // Resize before waiting for the asynchronous image decoders.
    tester.view.physicalSize = const Size(320, 360);
    await tester.pump();
    await tester.ensureVisible(signIn);
    await tester.pump();
    expect(tester.takeException(), isNull);
    await tester.tap(signIn);
    expect(signIns, 1);
    await tester.pumpWidget(const SizedBox.shrink());
    expect(tester.takeException(), isNull);
  });
}
