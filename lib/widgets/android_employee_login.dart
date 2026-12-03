import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

class _AndroidEmployeeLoginState extends State<AndroidEmployeeLogin> {
  static const _navy = Color(0xFF092653);
  static const _blue = Color(0xFF075DBB);
  static const _rememberKey = 'android_employee_login_remember';
  static const _identifierKey = 'android_employee_login_identifier';

  bool _remember = false;
  bool _rememberChanged = false;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _restoreIdentifier();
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
          await preferences.setString(_identifierKey, widget.username.text.trim());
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
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: const Color(0xFFEAF3FC),
        body: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: SingleChildScrollView(
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.only(bottom: 16),
                child: Column(
                  children: [
                    Stack(
                      alignment: Alignment.topCenter,
                      children: [
                        SizedBox(
                          width: double.infinity,
                          height: 236,
                          child: ShaderMask(
                            shaderCallback: (bounds) => const LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [Colors.transparent, Colors.transparent, Colors.white],
                              stops: [0, .21, .82],
                            ).createShader(bounds),
                            blendMode: BlendMode.dstIn,
                            child: Image.asset('assets/login_office_background.png', fit: BoxFit.cover),
                          ),
                        ),
                        const Positioned.fill(
                          child: IgnorePointer(child: CustomPaint(painter: _RibbonPainter())),
                        ),
                        Padding(
                          padding: const EdgeInsets.fromLTRB(30, 44, 30, 0),
                          child: Column(
                            children: [
                              Image.asset('assets/hasani_books_logo_card.jpg',
                                width: 296, semanticLabel: 'Hasani Books',
                                color: const Color(0xFFEAF3FC), colorBlendMode: BlendMode.multiply),
                              const Text('PAYROLL', style: TextStyle(
                                color: _navy, fontSize: 21, fontWeight: FontWeight.w800, letterSpacing: 6,
                              )),
                            ],
                          ),
                        ),
                      ],
                    ),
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
                                TextField(
                                  controller: widget.username,
                                  enabled: !widget.loading,
                                  keyboardType: TextInputType.emailAddress,
                                  textInputAction: TextInputAction.next,
                                  autofillHints: const [AutofillHints.username],
                                  decoration: _input('Employee ID / Email', Icons.person_outline_rounded),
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
                                  decoration: _input('Password', Icons.lock_outline_rounded,
                                    suffix: IconButton(
                                      tooltip: widget.obscurePassword ? 'Show password' : 'Hide password',
                                      onPressed: widget.loading ? null : widget.onTogglePassword,
                                      icon: Icon(widget.obscurePassword ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                                    ),
                                  ),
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
                                                : (value) => _setRemember(value ?? false),
                                          ),
                                          const Text('Remember Me'),
                                        ],
                                      ),
                                    ),
                                    TextButton(
                                      onPressed: widget.loading ? null : widget.onForgotPassword,
                                      child: const Text('Forgot Password?', style: TextStyle(decoration: TextDecoration.underline)),
                                    ),
                                  ],
                                ),
                                if (widget.onFingerprint != null)
                                  Center(
                                  child: TextButton(
                                    onPressed: widget.loading ? null : widget.onFingerprint,
                                    child: Column(children: [
                                      Container(
                                        width: 58,
                                        height: 58,
                                        decoration: const BoxDecoration(
                                          shape: BoxShape.circle,
                                          gradient: LinearGradient(colors: [_blue, _navy]),
                                          boxShadow: [BoxShadow(color: Color(0x40709FC9), blurRadius: 8, offset: Offset(0, 4))],
                                        ),
                                        child: const Icon(Icons.fingerprint, color: Colors.white, size: 36),
                                      ),
                                      const SizedBox(height: 7),
                                      const Text('Login with Fingerprint', style: TextStyle(color: _navy)),
                                    ]),
                                  ),
                                ),
                                if (widget.fingerprintEnabled)
                                  Center(child: TextButton(
                                    onPressed: widget.loading ? null : widget.onRemoveFingerprint,
                                    child: const Text('Remove fingerprint login'),
                                  )),
                                if (widget.error != null)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 10),
                                    child: Semantics(liveRegion: true, child: Text(widget.error!,
                                      style: TextStyle(color: Theme.of(context).colorScheme.error))),
                                  ),
                                FilledButton.icon(
                                  onPressed: widget.loading ? null : _submit,
                                  style: FilledButton.styleFrom(
                                    minimumSize: const Size.fromHeight(50),
                                    backgroundColor: _navy,
                                    foregroundColor: Colors.white,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                                  ),
                                  icon: widget.loading
                                      ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                                      : const Icon(Icons.lock_rounded),
                                  label: Text(widget.loading ? 'Please wait…' : 'Secure Login',
                                    style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                    const Padding(
                      padding: EdgeInsets.fromLTRB(26, 18, 26, 0),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _Feature(Icons.groups_rounded, 'Employee Profile'),
                          _Feature(Icons.event_available_rounded, 'Attendance Tracking'),
                          _Feature(Icons.payments_outlined, 'Payslip & Salary'),
                        ],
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

class _Feature extends StatelessWidget {
  const _Feature(this.icon, this.label);

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => Expanded(
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Column(children: [
        Icon(icon, color: _AndroidEmployeeLoginState._navy, size: 27),
        const SizedBox(height: 4),
        Text(label, textAlign: TextAlign.center,
          style: const TextStyle(color: _AndroidEmployeeLoginState._navy, fontWeight: FontWeight.w600)),
      ]),
    ),
  );
}

class _RibbonPainter extends CustomPainter {
  const _RibbonPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width * .5, 0)
      ..quadraticBezierTo(size.width * .19, 15, 0, 91)
      ..close();
    canvas.drawPath(path, Paint()..shader = const LinearGradient(colors: [
      Color(0xFF063875), Color(0xFF087FD0), Color(0xFF9BD8F8),
    ]).createShader(Rect.fromLTWH(0, 0, size.width * .5, 91)));
  }

  @override
  bool shouldRepaint(_RibbonPainter oldDelegate) => false;
}
