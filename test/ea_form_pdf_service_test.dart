import 'package:flutter_test/flutter_test.dart';
import 'package:hasani_payroll_portal/services/ea_form_pdf_service.dart';

void main() {
  test('EA contributions subtotal is independent of tax exempt allowances', () {
    expect(
      EaFormPdfService.contributionTotal({
        'epf_employee': 2609,
        'socso_employee': 116.50,
        'tax_exempt_allowances': 999,
      }),
      2725.50,
    );
    expect(EaFormPdfService.contributionTotal({}), 0);
  });
}
