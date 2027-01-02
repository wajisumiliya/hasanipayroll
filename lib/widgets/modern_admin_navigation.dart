import 'package:flutter/material.dart';

import '../theme/sapphire_admin_theme.dart';
import 'premium_portal_sidebar.dart';
import 'sapphire_navigation_icon.dart';

class ModernAdminSidebar extends StatelessWidget {
  const ModernAdminSidebar({
    super.key,
    required this.items,
    required this.name,
    required this.detail,
    required this.onLogout,
  });

  final List<PremiumPortalSidebarItem> items;
  final String name, detail;
  final VoidCallback onLogout;

  String _sectionFor(String label) {
    if ({
      'Overview',
      'Employees',
      'Celebrations',
      'Attendance',
      'Status View',
      'Attendance Late',
    }.contains(label)) {
      return 'Workspace';
    }
    if ({
      'Payroll',
      'Salary Report',
      'Employee Payslips',
      'EA Forms',
      'Edit Payroll',
      'RHB Layout',
    }.contains(label)) {
      return 'Payroll';
    }
    return 'Administration';
  }

  List<Widget> _navigationItems(BuildContext context) {
    final children = <Widget>[];
    String? section;
    for (final item in items) {
      final next = _sectionFor(item.label);
      if (section != next) {
        section = next;
        children.add(Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 8, 5),
          child: Text(next.toUpperCase(),
              style: const TextStyle(
                  color: Color(0xFF91A9C3),
                  fontSize: 10,
                  letterSpacing: 1.3,
                  fontWeight: FontWeight.w600)),
        ));
      }
      children.add(Padding(
        padding: const EdgeInsets.only(bottom: 3),
        child: Semantics(
          selected: item.selected,
          button: true,
          child: Tooltip(
            message: item.label,
            child: Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(8),
              child: InkWell(
                onTap: item.onTap,
                borderRadius: BorderRadius.circular(8),
                child: AnimatedContainer(
                  duration: MediaQuery.disableAnimationsOf(context)
                      ? Duration.zero
                      : const Duration(milliseconds: 160),
                  constraints: const BoxConstraints(minHeight: 38),
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    gradient: item.selected
                        ? const LinearGradient(
                            colors: [Color(0xFF285784), Color(0xFF16395D)])
                        : null,
                    borderRadius: BorderRadius.circular(8),
                    border: item.selected
                        ? Border.all(color: const Color(0xFFB99C66))
                        : null,
                  ),
                  child: Row(
                    children: [
                      SapphireNavigationIcon(
                        label: item.label,
                        fallback: item.icon,
                        selected: item.selected,
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(item.label,
                            style: TextStyle(
                              color: item.selected
                                  ? Colors.white
                                  : const Color(0xFFD4E0ED),
                              fontSize: 12.5,
                              fontWeight: item.selected
                                  ? FontWeight.w700
                                  : FontWeight.w500,
                            )),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ));
    }
    return children;
  }

  @override
  Widget build(BuildContext context) => Container(
        width: 210,
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF193A5D), SapphireAdmin.navy, Color(0xFF08182A)],
          ),
        ),
        child: Material(
          color: Colors.transparent,
          child: SafeArea(
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 16, 12, 8),
                  child: Column(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(6),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Image.asset(
                          'assets/hasani_books_logo.jpg',
                          width: 168,
                          height: 36,
                          fit: BoxFit.contain,
                        ),
                      ),
                      const SizedBox(height: 10),
                      const Text('PAYROLL  ·  EXECUTIVE',
                          style: TextStyle(
                            color: Color(0xFFE0C48C),
                            fontSize: 10,
                            letterSpacing: 1.3,
                            fontWeight: FontWeight.w600,
                          )),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    children: _navigationItems(context),
                  ),
                ),
                const Divider(color: Colors.white12, height: 1),
                ListTile(
                  dense: true,
                  leading: const CircleAvatar(
                    radius: 17,
                    backgroundColor: Color(0xFF254C73),
                    child: Icon(Icons.person_outline,
                        color: Colors.white, size: 19),
                  ),
                  title: Text(name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          color: Colors.white, fontWeight: FontWeight.w600)),
                  subtitle: Text(detail,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          color: Color(0xFFBACBDC), fontSize: 11)),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                  child: TextButton.icon(
                    onPressed: onLogout,
                    icon: const SapphireNavigationIcon(
                      label: 'Logout',
                      fallback: Icons.logout,
                      selected: true,
                      size: 24,
                    ),
                    label: const Text('Logout'),
                    style: TextButton.styleFrom(
                      foregroundColor: const Color(0xFFE0C48C),
                      minimumSize: const Size.fromHeight(38),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}
