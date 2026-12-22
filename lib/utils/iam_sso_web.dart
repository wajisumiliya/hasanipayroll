import 'dart:js_interop';

@JS('takePayrollSsoGrant')
external JSPromise<JSString?> _takePayrollSsoGrant();

Future<String?> takeIamSsoGrant() async {
  try {
    return (await _takePayrollSsoGrant().toDart)?.toDart;
  } catch (_) {
    return null;
  }
}
