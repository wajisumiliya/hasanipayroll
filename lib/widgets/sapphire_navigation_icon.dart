import 'package:flutter/material.dart';

/// Original, locally bundled 3D navigation art. The semantic label and
/// navigation action belong to the surrounding menu item, not this image.
class SapphireNavigationIcon extends StatelessWidget {
  const SapphireNavigationIcon({
    super.key,
    required this.label,
    required this.fallback,
    this.selected = false,
    this.size = 28,
  });

  final String label;
  final IconData fallback;
  final bool selected;
  final double size;

  static const _assets = <String, String>{
    'Overview': 'overview',
    'Dashboard': 'overview',
    'Employees': 'employees',
    'Celebrations': 'celebrations',
    'Attendance': 'attendance',
    'Payroll': 'payroll',
    'Salary Report': 'salary_report',
    'Employee Payslips': 'employee_payslips',
    'EA Forms': 'ea_forms',
    'Edit Payroll': 'edit_payroll',
    'RHB Layout': 'rhb_layout',
    'Reports': 'reports',
    'Settings': 'settings',
    'Branch Passwords': 'branch_passwords',
    'Status View': 'status_view',
    'Attendance Late': 'attendance_late',
    'Logout': 'logout',
    'OT Request': 'overtime_request',
    'OT Requests': 'overtime_request',
    'Leave': 'leave_request',
    'Leave Requests': 'leave_request',
    'Daily Report': 'daily_report',
    'Payslip': 'employee_payslips',
    'Payslips': 'employee_payslips',
    'Bank Information': 'bank_information',
    'Change Password': 'branch_passwords',
  };

  static String? assetFor(String label) {
    final name = _assets[label];
    return name == null ? null : 'assets/sapphire_navigation/$name.webp';
  }

  @override
  Widget build(BuildContext context) {
    final asset = assetFor(label);
    final fallbackIcon = Icon(
      fallback,
      size: size * .72,
      color: selected ? const Color(0xFFE3C58C) : const Color(0xFFB8CDE1),
    );
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: size,
        child: asset == null
            ? fallbackIcon
            : Image.asset(
                asset,
                fit: BoxFit.contain,
                filterQuality: FilterQuality.high,
                excludeFromSemantics: true,
                errorBuilder: (context, error, stackTrace) => fallbackIcon,
              ),
      ),
    );
  }
}
