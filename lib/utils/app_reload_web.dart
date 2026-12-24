import 'dart:js_interop';

@JS('reloadLatestPayrollApp')
external JSPromise<JSAny?> _reloadLatestPayrollApp();

Future<void> reloadLatestApp() async {
  await _reloadLatestPayrollApp().toDart;
}

@JS('payrollAutoReloadCheck')
external set _payrollAutoReloadCheck(JSFunction? callback);

Object? _reloadOwner;

void Function() registerPayrollAutoReload(bool Function() canReload) {
  final owner = Object();
  _reloadOwner = owner;
  _payrollAutoReloadCheck = (() => canReload().toJS).toJS;
  return () {
    if (identical(_reloadOwner, owner)) {
      _reloadOwner = null;
      _payrollAutoReloadCheck = null;
    }
  };
}

@JS('window.location.assign')
external void _openPayrollContact(JSString uri);

void openPayrollContact(String uri) => _openPayrollContact(uri.toJS);
