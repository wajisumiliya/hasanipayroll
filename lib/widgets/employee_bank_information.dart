import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/payroll.dart';

class EmployeeBankInformation extends StatefulWidget {
  const EmployeeBankInformation({
    super.key,
    required this.employee,
    required this.localDate,
  });

  final Employee employee;
  final DateTime localDate;

  @override
  State<EmployeeBankInformation> createState() =>
      _EmployeeBankInformationState();
}

class _EmployeeBankInformationState extends State<EmployeeBankInformation> {
  static const _navy = Color(0xFF082750);
  static const _blue = Color(0xFF0B55A6);
  bool _showAccount = false;

  @override
  void didUpdateWidget(covariant EmployeeBankInformation oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.employee.employeeId != widget.employee.employeeId ||
        oldWidget.employee.bankAccount != widget.employee.bankAccount) {
      _showAccount = false;
    }
  }

  Widget _panel(IconData icon, String heading, Widget content) => Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: const Color(0xFFF8FBFF),
          border: Border.all(color: const Color(0xFFD7E5F4)),
          borderRadius: BorderRadius.circular(18),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(children: [
              Icon(icon, color: _blue),
              const SizedBox(width: 9),
              Expanded(
                child: Text(
                  heading,
                  style: const TextStyle(
                    color: _navy,
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ]),
            const SizedBox(height: 16),
            content,
          ],
        ),
      );

  Widget _detail(String label, String value, {Widget? action}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label, style: const TextStyle(color: Color(0xFF4B607C))),
                  const SizedBox(height: 3),
                  Text(
                    value.isEmpty ? 'Not recorded' : value,
                    style: const TextStyle(
                      color: _navy,
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ),
            if (action != null) action,
          ],
        ),
      );

  Widget? _bankLogo(String bankCode) {
    final code = bankCode.toUpperCase().replaceAll(RegExp(r'\s+'), '');
    if (code != 'RHB' &&
        code != 'RHBBANK' &&
        !RegExp(r'^RHBBMY(?:[A-Z0-9]{2}(?:[A-Z0-9]{3})?)?$').hasMatch(code)) {
      return null;
    }

    // RHB badge from Omise's FPX bank assets.
    return Image.asset(
      'assets/banks/rhb.png',
      width: 44,
      height: 44,
      semanticLabel: 'RHB Bank logo',
    );
  }

  @override
  Widget build(BuildContext context) {
    final employee = widget.employee;
    final bankCode = employee.bankCode.trim();
    final account = employee.bankAccount.trim();
    final details = _panel(
      Icons.account_balance_outlined,
      'Personal Banking Details',
      Column(
        children: [
          _detail('Employee name', employee.name),
          const Divider(height: 12),
          _detail('Bank code', bankCode, action: _bankLogo(bankCode)),
          const Divider(height: 12),
          _detail(
            'Account number',
            account.isEmpty || _showAccount ? account : '•••• •••• ••••',
            action: account.isEmpty
                ? null
                : IconButton(
                    onPressed: () =>
                        setState(() => _showAccount = !_showAccount),
                    tooltip: _showAccount
                        ? 'Hide account number'
                        : 'Show account number',
                    icon: Icon(
                      _showAccount
                          ? Icons.visibility_off_outlined
                          : Icons.visibility_outlined,
                      color: _blue,
                    ),
                  ),
          ),
        ],
      ),
    );
    final payment = _panel(
      Icons.payments_outlined,
      'Salary Payments',
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(account.isEmpty
              ? 'No account number is recorded for salary payments.'
              : 'This account is on your payroll record.'),
          const SizedBox(height: 12),
          const Text(
              'Contact Payroll or HR to correct or update your banking details.'),
        ],
      ),
    );

    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1040),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(colors: [_navy, _blue]),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Row(
                      children: [
                        Icon(Icons.account_balance, color: Colors.white),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Bank Information',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    Text(
                      DateFormat('EEE, d MMM yyyy').format(widget.localDate),
                      style: const TextStyle(color: Color(0xFFD9ECFF)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              LayoutBuilder(
                builder: (context, constraints) {
                  if (constraints.maxWidth < 650) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        details,
                        const SizedBox(height: 12),
                        payment,
                      ],
                    );
                  }
                  return Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(flex: 3, child: details),
                      const SizedBox(width: 14),
                      Expanded(flex: 2, child: payment),
                    ],
                  );
                },
              ),
            ],
          ),
        ),
      ),
    );
  }
}
