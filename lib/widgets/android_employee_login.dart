import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../services/login_habitat_scene.dart';

class AndroidEmployeeLogin extends StatefulWidget {
  const AndroidEmployeeLogin({
    super.key,
    required this.username,
    required this.password,
    required this.obscurePassword,
    required this.loading,
    required this.fingerprintEnabled,
    required this.onTogglePassword,
    required this.onSignIn,
    required this.onForgotPassword,
    required this.onFingerprint,
    required this.onRemoveFingerprint,
    this.error,
  });

  final TextEditingController username, password;
  final bool obscurePassword, loading, fingerprintEnabled;
  final VoidCallback onTogglePassword, onSignIn, onForgotPassword;
  final VoidCallback? onFingerprint;
  final VoidCallback onRemoveFingerprint;
  final String? error;

  @override
  State<AndroidEmployeeLogin> createState() => _AndroidEmployeeLoginState();
}

class _AndroidEmployeeLoginState extends State<AndroidEmployeeLogin>
    with WidgetsBindingObserver {
  static const _navy = Color(0xFF092653);
  static const _rememberKey = 'android_employee_login_remember';
  static const _identifierKey = 'android_employee_login_identifier';

  int _weekday = malaysiaTime(DateTime.now()).weekday;
  Timer? _sceneTimer;
  bool _remember = false;
  bool _rememberChanged = false;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _updateDailyScene();
    _restoreIdentifier();
  }

  void _updateDailyScene() {
    _sceneTimer?.cancel();
    final now = malaysiaTime(DateTime.now());
    if (now.weekday != _weekday) {
      setState(() => _weekday = now.weekday);
    }

    final nextMidnight = DateTime.utc(now.year, now.month, now.day + 1);
    _sceneTimer = Timer(nextMidnight.difference(now), _updateDailyScene);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _updateDailyScene();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _sceneTimer?.cancel();
    super.dispose();
  }

  Future<void> _restoreIdentifier() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      if (!mounted || _rememberChanged) return;
      final identifier = preferences.getString(_identifierKey);
      setState(() => _remember = preferences.getBool(_rememberKey) ?? false);
      if (_remember && identifier != null && widget.username.text.isEmpty) {
        widget.username.text = identifier;
      }
    } catch (_) {
      // The password form works without remembered identifiers.
    }
  }

  Future<void> _setRemember(bool value) async {
    setState(() {
      _remember = value;
      _rememberChanged = true;
    });
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setBool(_rememberKey, value);
      if (!value) await preferences.remove(_identifierKey);
    } catch (_) {
      // Remember Me is optional.
    }
  }

  Future<void> _submit() async {
    if (widget.loading || _submitting) return;
    _submitting = true;
    try {
      if (_remember) {
        final preferences = await SharedPreferences.getInstance();
        if (mounted && _remember) {
          await preferences.setString(
              _identifierKey, widget.username.text.trim());
        }
      }
    } catch (_) {
      // Remember Me is optional.
    } finally {
      _submitting = false;
    }
    if (mounted && !widget.loading) widget.onSignIn();
  }

  InputDecoration _input(String label, IconData icon, {Widget? suffix}) =>
      InputDecoration(
        labelText: label,
        labelStyle: const TextStyle(color: _navy),
        prefixIcon: Icon(icon, color: _navy),
        suffixIcon: suffix,
        filled: true,
        fillColor: const Color(0xFFF3F8FE),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: Color(0xFFBDD0E7)),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final scene = malaysianLoginScene(_weekday);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: const Color(0xFFEAF3FC),
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: SingleChildScrollView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.only(bottom: 16),
                child: Column(
                  children: [
                    Container(
                      width: double.infinity,
                      color: _navy,
                      padding: const EdgeInsets.symmetric(vertical: 10),
                      child: Column(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(6),
                            child: Image.asset(
                              'assets/hasani_books_logo_card.jpg',
                              width: 150,
                              semanticLabel: 'Hasani Books',
                            ),
                          ),
                          const SizedBox(height: 3),
                          const Text(
                            'PAYROLL',
                            style: TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 4,
                            ),
                          ),
                        ],
                      ),
                    ),
                    SizedBox(
                      width: double.infinity,
                      height: 158,
                      child: Image.asset(
                        'assets/login_malaysia/${scene.key}.webp',
                        semanticLabel: scene.value,
                        fit: BoxFit.cover,
                        errorBuilder: (context, error, stackTrace) =>
                            const ColoredBox(color: Color(0xFFD6E6F7)),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Material(
                        color: const Color(0xFFF9FCFF),
                        elevation: 5,
                        shadowColor: const Color(0xFF7691AF),
                        borderRadius: BorderRadius.circular(24),
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: AutofillGroup(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                const Padding(
                                  padding: EdgeInsets.only(bottom: 12),
                                  child: Text(
                                    'Employee Sign In',
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: _navy,
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                                TextField(
                                  controller: widget.username,
                                  enabled: !widget.loading,
                                  keyboardType: TextInputType.emailAddress,
                                  textInputAction: TextInputAction.next,
                                  autofillHints: const [AutofillHints.username],
                                  decoration: _input('Employee ID / Email',
                                      Icons.person_outline_rounded),
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: widget.password,
                                  enabled: !widget.loading,
                                  obscureText: widget.obscurePassword,
                                  enableSuggestions: false,
                                  autocorrect: false,
                                  keyboardType: TextInputType.visiblePassword,
                                  textInputAction: TextInputAction.done,
                                  autofillHints: const [AutofillHints.password],
                                  onSubmitted: (_) => _submit(),
                                  decoration: _input(
                                    'Password',
                                    Icons.lock_outline_rounded,
                                    suffix: IconButton(
                                      tooltip: widget.obscurePassword
                                          ? 'Show password'
                                          : 'Hide password',
                                      onPressed: widget.loading
                                          ? null
                                          : widget.onTogglePassword,
                                      icon: Icon(widget.obscurePassword
                                          ? Icons.visibility_off_outlined
                                          : Icons.visibility_outlined),
                                    ),
                                  ),
                                ),
                                if (widget.error != null)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 10),
                                    child: Semantics(
                                        liveRegion: true,
                                        child: Text(widget.error!,
                                            style: TextStyle(
                                                color: Theme.of(context)
                                                    .colorScheme
                                                    .error))),
                                  ),
                                FilledButton.icon(
                                  onPressed: widget.loading ? null : _submit,
                                  style: FilledButton.styleFrom(
                                    minimumSize: const Size.fromHeight(50),
                                    backgroundColor: _navy,
                                    foregroundColor: Colors.white,
                                    shape: RoundedRectangleBorder(
                                        borderRadius:
                                            BorderRadius.circular(20)),
                                  ),
                                  icon: widget.loading
                                      ? const SizedBox.square(
                                          dimension: 18,
                                          child: CircularProgressIndicator(
                                              color: Colors.white,
                                              strokeWidth: 2))
                                      : const Icon(Icons.lock_rounded),
                                  label: Text(
                                      widget.loading
                                          ? 'Please wait…'
                                          : 'Secure Login',
                                      style: const TextStyle(
                                          fontSize: 17,
                                          fontWeight: FontWeight.w700)),
                                ),
                                Wrap(
                                  alignment: WrapAlignment.spaceBetween,
                                  crossAxisAlignment: WrapCrossAlignment.center,
                                  children: [
                                    MergeSemantics(
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Checkbox(
                                            value: _remember,
                                            onChanged: widget.loading
                                                ? null
                                                : (value) => _setRemember(
                                                    value ?? false),
                                          ),
                                          const Text('Remember Me'),
                                        ],
                                      ),
                                    ),
                                    TextButton(
                                      onPressed: widget.loading
                                          ? null
                                          : widget.onForgotPassword,
                                      child: const Text('Forgot Password?',
                                          style: TextStyle(
                                              decoration:
                                                  TextDecoration.underline)),
                                    ),
                                  ],
                                ),
                                if (widget.onFingerprint != null)
                                  Center(
                                    child: TextButton.icon(
                                      onPressed: widget.loading
                                          ? null
                                          : widget.onFingerprint,
                                      icon: const Icon(Icons.fingerprint),
                                      label:
                                          const Text('Login with Fingerprint'),
                                    ),
                                  ),
                                if (widget.fingerprintEnabled)
                                  Center(
                                      child: TextButton(
                                    onPressed: widget.loading
                                        ? null
                                        : widget.onRemoveFingerprint,
                                    child:
                                        const Text('Remove fingerprint login'),
                                  )),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
