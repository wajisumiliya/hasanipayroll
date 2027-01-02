import 'dart:ui' show FontFeature;

import 'package:flutter/material.dart';

import 'unity_login_hero.dart' show UnityRamadanSeason;

/// Only the web presentation is replaced. The parent retains all controllers,
/// authentication, session handling, and the one-second Malaysia-time clock.
class SapphireLoginPage extends StatelessWidget {
  const SapphireLoginPage({
    super.key,
    required this.now,
    required this.clock,
    required this.date,
    required this.weather,
    required this.weatherIcon,
    required this.lighting,
    required this.usernameController,
    required this.passwordController,
    required this.obscurePassword,
    required this.loading,
    required this.onTogglePassword,
    required this.onSignIn,
    required this.onForgotPassword,
    this.errorMessage,
  });

  final DateTime now;
  final String clock, date, weather;
  final IconData weatherIcon;
  final Animation<double> lighting;
  final TextEditingController usernameController, passwordController;
  final bool obscurePassword, loading;
  final VoidCallback onTogglePassword, onSignIn, onForgotPassword;
  final String? errorMessage;

  static const _navy = Color(0xFF092957);
  static const _gold = Color(0xFFF1CF8D);

  @override
  Widget build(BuildContext context) {
    final showSeason = UnityRamadanSeason.isCountingDown(now) ||
        UnityRamadanSeason.isRamadan(now);
    return Scaffold(
      backgroundColor: _navy,
      body: SafeArea(
        child: Stack(
          fit: StackFit.expand,
          children: [
            const RepaintBoundary(
              child: _SapphireBackdrop(),
            ),
            if (!MediaQuery.disableAnimationsOf(context))
              IgnorePointer(
                child: RepaintBoundary(
                  child: AnimatedBuilder(
                    animation: lighting,
                    builder: (context, child) => DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: RadialGradient(
                          center: Alignment(-.65 + lighting.value * 1.3, -.7),
                          radius: .85,
                          colors: const [
                            Color(0x185CC7FF),
                            Colors.transparent,
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            Column(
              children: [
                Align(
                  alignment: Alignment.centerRight,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 24, 0),
                    child: _status(),
                  ),
                ),
                Expanded(
                  child: LayoutBuilder(
                    builder: (context, constraints) => SingleChildScrollView(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 18,
                        vertical: 16,
                      ),
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          minHeight: (constraints.maxHeight - 32)
                              .clamp(0.0, double.infinity)
                              .toDouble(),
                        ),
                        child: Center(
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 580),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                _form(context),
                                if (showSeason) ...[
                                  const SizedBox(height: 16),
                                  SapphireRamadanStrip(now: now),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _status() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
      decoration: BoxDecoration(
        color: const Color(0xE50A2346),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0x55D1DFF0)),
      ),
      child: Wrap(
        alignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 16,
        runSpacing: 5,
        children: [
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Text(
                clock,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
              Text(
                date,
                style: const TextStyle(color: Color(0xFFDBE8FC), fontSize: 11),
              ),
            ],
          ),
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 7,
            runSpacing: 4,
            children: [
              Icon(weatherIcon, color: const Color(0xFFDBE8FC), size: 18),
              Text(
                weather,
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.white, fontSize: 12),
              ),
            ],
          ),
        ],
      ),
    );
  }

  InputDecoration _field(String label, IconData icon) {
    final border = OutlineInputBorder(
      borderRadius: BorderRadius.circular(9),
      borderSide: const BorderSide(color: Color(0xFF9BAAC0)),
    );
    return InputDecoration(
      hintText: label,
      hintStyle: const TextStyle(color: Color(0xFF52647E)),
      prefixIcon: Icon(icon, color: _navy, size: 21),
      filled: true,
      fillColor: const Color(0xFFF8FAFD),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: Color(0xFF295EA3), width: 2),
      ),
    );
  }

  Widget _form(BuildContext context) {
    const labelStyle = TextStyle(
      color: _navy,
      fontWeight: FontWeight.w700,
      fontSize: 14,
    );
    final narrow = MediaQuery.sizeOf(context).width < 450;
    return Container(
      key: const ValueKey('sapphire-auth-card'),
      padding: EdgeInsets.symmetric(
        horizontal: narrow ? 20 : 36,
        vertical: narrow ? 22 : 30,
      ),
      decoration: BoxDecoration(
        color: const Color(0xFFFCFCFE),
        borderRadius: BorderRadius.circular(25),
        border: Border.all(color: _gold.withValues(alpha: .74), width: 1.5),
        boxShadow: const [
          BoxShadow(
            color: Color(0x59041A3A),
            blurRadius: 38,
            offset: Offset(0, 18),
          ),
          BoxShadow(color: Color(0x44F1CF8D), blurRadius: 10),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Center(
            child: SizedBox(
              width: 202,
              height: 50,
              child: Image.asset(
                'assets/hasani_books_logo_card.jpg',
                fit: BoxFit.contain,
                semanticLabel: 'Hasani Books',
                frameBuilder: (context, child, frame, synchronous) =>
                    frame == null && !synchronous
                        ? const _SapphireBrandFallback()
                        : child,
                errorBuilder: (context, error, stackTrace) =>
                    const _SapphireBrandFallback(),
              ),
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Sign in to Payroll',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: _navy,
              fontSize: 31,
              fontWeight: FontWeight.w800,
              letterSpacing: -.6,
              height: 1.15,
            ),
          ),
          const SizedBox(height: 24),
          const Text('Username / Employee ID', style: labelStyle),
          const SizedBox(height: 7),
          TextField(
            key: const ValueKey('sapphire-username'),
            controller: usernameController,
            enabled: !loading,
            textInputAction: TextInputAction.next,
            autocorrect: false,
            enableSuggestions: false,
            style: const TextStyle(color: _navy, fontWeight: FontWeight.w600),
            decoration: _field(
              'Username / Employee ID',
              Icons.person_outline_rounded,
            ),
            onSubmitted: (_) => FocusScope.of(context).nextFocus(),
          ),
          const SizedBox(height: 15),
          const Text('Password', style: labelStyle),
          const SizedBox(height: 7),
          TextField(
            key: const ValueKey('sapphire-password'),
            controller: passwordController,
            enabled: !loading,
            obscureText: obscurePassword,
            textInputAction: TextInputAction.done,
            autocorrect: false,
            enableSuggestions: false,
            style: const TextStyle(color: _navy, fontWeight: FontWeight.w600),
            onSubmitted: (_) {
              if (!loading) onSignIn();
            },
            decoration: _field('Password', Icons.lock_outline_rounded).copyWith(
              suffixIcon: IconButton(
                tooltip: obscurePassword ? 'Show password' : 'Hide password',
                onPressed: loading ? null : onTogglePassword,
                color: _navy,
                icon: Icon(
                  obscurePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                  size: 21,
                ),
              ),
            ),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(
              onPressed: loading ? null : onForgotPassword,
              style: TextButton.styleFrom(
                  foregroundColor: const Color(0xFF194C91)),
              child: const Text('Forgot password?'),
            ),
          ),
          if (errorMessage != null)
            Container(
              padding: const EdgeInsets.all(10),
              margin: const EdgeInsets.only(bottom: 8),
              decoration: BoxDecoration(
                color: const Color(0xFFFFEEEE),
                borderRadius: BorderRadius.circular(9),
                border: Border.all(color: const Color(0xFFFFC5C5)),
              ),
              child: Text(
                errorMessage!,
                style: const TextStyle(color: Color(0xFF9C2020)),
              ),
            ),
          const SizedBox(height: 9),
          SizedBox(
            height: 52,
            child: ElevatedButton(
              key: const ValueKey('sapphire-sign-in'),
              onPressed: loading ? null : onSignIn,
              style: ElevatedButton.styleFrom(
                backgroundColor: _navy,
                foregroundColor: Colors.white,
                disabledBackgroundColor: const Color(0xFF365477),
                disabledForegroundColor: Colors.white,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(9),
                ),
              ),
              child: loading
                  ? Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        if (!MediaQuery.disableAnimationsOf(context)) ...[
                          const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          ),
                          const SizedBox(width: 10),
                        ],
                        const Text('Signing in…'),
                      ],
                    )
                  : const Text(
                      'Sign in',
                      style:
                          TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SapphireBrandFallback extends StatelessWidget {
  const _SapphireBrandFallback();

  @override
  Widget build(BuildContext context) => const Center(
        child: FittedBox(
          fit: BoxFit.scaleDown,
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: 'hasani ',
                  style: TextStyle(color: Color(0xFF253587)),
                ),
                TextSpan(
                  text: 'BOOKS',
                  style: TextStyle(color: Color(0xFFEF1B25)),
                ),
              ],
            ),
            style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900),
            semanticsLabel: 'Hasani Books',
          ),
        ),
      );
}

class _SapphireBackdrop extends StatelessWidget {
  const _SapphireBackdrop();

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF3166A0), Color(0xFF092957), Color(0xFF132E50)],
          ),
        ),
        child: Image.asset(
          'assets/login_sapphire_2027.webp',
          fit: BoxFit.cover,
          alignment: Alignment.center,
          excludeFromSemantics: true,
          errorBuilder: (context, error, stackTrace) => const SizedBox.expand(),
        ),
      );
}

class SapphireRamadanStrip extends StatelessWidget {
  const SapphireRamadanStrip({super.key, required this.now});

  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final counting = UnityRamadanSeason.isCountingDown(now);
    if (!counting && !UnityRamadanSeason.isRamadan(now)) {
      return const SizedBox.shrink();
    }
    final seconds = UnityRamadanSeason.remainingSeconds(now);
    String two(int value) => value.toString().padLeft(2, '0');
    return Container(
      key: const ValueKey('sapphire-ramadan-strip'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xF3173B65), Color(0xF308244A)],
        ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFD5BD86)),
        boxShadow: const [
          BoxShadow(
              color: Color(0x50081B36), blurRadius: 18, offset: Offset(0, 6)),
          BoxShadow(color: Color(0x44F4D59A), blurRadius: 7),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            runSpacing: 6,
            children: [
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 7,
                runSpacing: 4,
                children: [
                  const Icon(
                    Icons.nightlight_round,
                    color: Color(0xFFF1CF8D),
                    size: 21,
                  ),
                  Text(
                    counting ? 'Ramadan countdown' : 'Ramadan Mubarak',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              if (counting)
                Text(
                  '${two(seconds ~/ 86400)}d ${two(seconds ~/ 3600 % 24)}h ${two(seconds ~/ 60 % 60)}m ${two(seconds % 60)}s',
                  key: const ValueKey('sapphire-countdown-value'),
                  style: const TextStyle(
                    color: Color(0xFFFFE4AB),
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            counting
                ? 'Expected ${UnityRamadanSeason.expectedDate} · Subject to official announcement'
                : 'Warm wishes to all who observe. Dates subject to official announcement.',
            textAlign: TextAlign.center,
            style: const TextStyle(color: Color(0xFFE0EBF8), fontSize: 11),
          ),
        ],
      ),
    );
  }
}
