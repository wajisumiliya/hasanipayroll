import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

typedef _Page = (int id, String label, IconData icon);

const _ink = Color(0xFF18283A);
const _accent = Color(0xFF235B44);
const _canvas = Color(0xFFF4F6F9);
const _rail = Color(0xFF142336);
const _line = Color(0xFFDCE3EB);
const _railText = Color(0xFFE2EAF3);
const _railMuted = Color(0xFFABBCCE);
const _railLine = Color(0xFF314156);
const superAdminConfigurationPage = 34;
const _configurationTitle = 'Customize Configuration';

const _configurationPages = <(int, String, IconData, String)>[
  (
    31,
    'Overtime Rules',
    Icons.more_time_outlined,
    'Set the company rate or a rate for one employee.'
  ),
  (
    32,
    'Recurring Allowances',
    Icons.account_balance_wallet_outlined,
    'Set attendance, service, diligence, and meal allowances.'
  ),
  (
    33,
    'Payroll Configuration',
    Icons.tune_outlined,
    'Change the overtime payout cutoff and short-hours waiver.'
  ),
  (
    30,
    'Check Payroll Rules',
    Icons.search,
    'See what applies to an employee in a selected month.'
  ),
  (
    26,
    'Payroll Controls',
    Icons.fact_check_outlined,
    'Control payroll creation and payslip publishing.'
  ),
  (
    25,
    'Login and Access Control',
    Icons.lock_outline,
    'Manage branch and employee sign-in.'
  ),
  (
    24,
    'Admin User Management',
    Icons.manage_accounts_outlined,
    'Set administrator access and configuration permissions.'
  ),
];

const _sections = <String, List<_Page>>{
  'Workspace': [
    (0, 'System Dashboard', Icons.dashboard_outlined),
    (superAdminConfigurationPage, _configurationTitle, Icons.settings_outlined),
  ],
  'Payroll': [
    (2, 'Payroll', Icons.payments_outlined),
    (29, 'Payroll Review', Icons.verified_outlined),
    (22, 'Generate Payroll', Icons.calculate_outlined),
    (21, 'Edit Payroll', Icons.edit_outlined),
    (20, 'Salary Report', Icons.table_chart_outlined),
    (12, 'Employee Payslips', Icons.receipt_long_outlined),
    (15, 'EA Forms', Icons.description_outlined),
    (8, 'RHB Bank Export', Icons.account_balance_outlined),
    (5, 'Import Payroll', Icons.upload_file_outlined),
  ],
  'Attendance and requests': [
    (3, 'Attendance', Icons.fact_check_outlined),
    (28, 'Attendance Review', Icons.fact_check_outlined),
    (11, 'Overtime Requests', Icons.more_time_outlined),
    (13, 'Leave Requests', Icons.event_available_outlined),
    (10, 'Employee Requests', Icons.approval_outlined),
    (14, 'Daily Reports', Icons.article_outlined),
    (18, 'Late Report', Icons.schedule_outlined),
    (4, 'Import Attendance', Icons.file_upload_outlined),
  ],
  'Payroll configuration': [
    (30, 'Check Payroll Rules', Icons.search),
    (31, 'Overtime Rules', Icons.more_time_outlined),
    (32, 'Recurring Allowances', Icons.account_balance_wallet_outlined),
    (33, 'Payroll Configuration', Icons.tune_outlined),
  ],
  'People and settings': [
    (24, 'Admin User Management', Icons.manage_accounts_outlined),
    (27, 'Branch Management', Icons.business_outlined),
    (25, 'Login and Access Control', Icons.lock_outline),
    (26, 'Payroll Controls', Icons.tune_outlined),
    (1, 'Employees', Icons.groups_outlined),
    (35, 'Celebrations', Icons.card_giftcard_outlined),
    (17, 'Branch Passwords', Icons.key_outlined),
    (9, 'Branch Activity Logs', Icons.history),
    (7, 'Payroll Settings', Icons.settings_outlined),
    (6, 'Reports', Icons.bar_chart_outlined),
  ],
  'Account': [(23, 'My Profile', Icons.person_outline)],
};

class _HasaniOwnerLogo extends StatelessWidget {
  const _HasaniOwnerLogo();

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1),
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 380),
        curve: Curves.easeOutCubic,
        builder: (context, progress, child) => Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, .001)
            ..rotateX((1 - progress) * .24)
            ..rotateY((1 - progress) * -.14),
          child: child,
        ),
        child: Container(
          padding: const EdgeInsets.only(bottom: 4),
          decoration: BoxDecoration(
            color: const Color(0xFF9CAEC2),
            borderRadius: BorderRadius.circular(11),
            boxShadow: const [
              BoxShadow(
                  color: Color(0x66000000),
                  blurRadius: 13,
                  offset: Offset(0, 6)),
            ],
          ),
          child: Container(
            height: 52,
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFE0E8F0)),
            ),
            child: Image.asset(
              'assets/hasani_books_logo_card.jpg',
              semanticLabel: 'Hasani Books',
              fit: BoxFit.contain,
            ),
          ),
        ),
      );
}

class _PageEntrance extends StatelessWidget {
  const _PageEntrance({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: const Duration(milliseconds: 180),
      curve: Curves.easeOutCubic,
      child: child,
      builder: (context, value, page) => Opacity(
        opacity: .76 + value * .24,
        child: Transform.translate(
            offset: Offset(0, (1 - value) * 4), child: page),
      ),
    );
  }
}

class _SectionIcon extends StatelessWidget {
  const _SectionIcon(this.icon, {this.dark = false});

  final IconData icon;
  final bool dark;

  @override
  Widget build(BuildContext context) => Container(
        width: 36,
        height: 36,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: dark ? const Color(0xFF2A4058) : const Color(0xFFE8F1ED),
          borderRadius: BorderRadius.circular(8),
        ),
        child: Icon(icon, color: dark ? _railText : _accent, size: 19),
      );
}

class SuperAdminWorkspace extends StatelessWidget {
  const SuperAdminWorkspace({
    super.key,
    required this.selected,
    required this.ownerName,
    required this.onNavigate,
    required this.onLogout,
    required this.page,
  });

  final int selected;
  final String ownerName;
  final ValueChanged<int> onNavigate;
  final VoidCallback onLogout;
  final Widget page;

  _Page get _destination => _sections.values
      .expand((items) => items)
      .firstWhere((item) => item.$1 == selected,
          orElse: () => (0, 'System Dashboard', Icons.dashboard_outlined));

  String get _title => _destination.$2;

  Widget _sidebar(BuildContext context, VoidCallback? closeDrawer) => Material(
        color: _rail,
        child: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Padding(
                padding: EdgeInsets.fromLTRB(18, 18, 18, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _HasaniOwnerLogo(),
                    SizedBox(height: 12),
                    Text('Hasani Payroll',
                        style: TextStyle(
                            color: Colors.white,
                            fontSize: 17,
                            fontWeight: FontWeight.w700)),
                    Text('Super Admin console',
                        style: TextStyle(color: _railMuted, fontSize: 12)),
                  ],
                ),
              ),
              const Divider(height: 1, color: _railLine),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(10, 6, 10, 12),
                  children: [
                    for (final section in _sections.entries) ...[
                      Padding(
                        padding: const EdgeInsets.fromLTRB(10, 14, 10, 4),
                        child: Text(section.key,
                            style: const TextStyle(
                                color: _railMuted,
                                fontSize: 12,
                                fontWeight: FontWeight.w700)),
                      ),
                      for (final item in section.value)
                        ListTile(
                          dense: true,
                          contentPadding:
                              const EdgeInsets.symmetric(horizontal: 10),
                          shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(5)),
                          selected: selected == item.$1,
                          minLeadingWidth: 20,
                          textColor: _railText,
                          iconColor: _railMuted,
                          selectedTileColor: const Color(0xFF2A4058),
                          selectedColor: Colors.white,
                          leading: AnimatedContainer(
                            duration: MediaQuery.disableAnimationsOf(context)
                                ? Duration.zero
                                : const Duration(milliseconds: 150),
                            width: 28,
                            height: 28,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: selected == item.$1
                                  ? const Color(0xFF3C5874)
                                  : Colors.transparent,
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Icon(item.$3, size: 18),
                          ),
                          title: Text(item.$2,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: selected == item.$1
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                              )),
                          trailing: selected == item.$1
                              ? const Icon(Icons.chevron_right, size: 17)
                              : null,
                          onTap: () {
                            closeDrawer?.call();
                            onNavigate(item.$1);
                          },
                        ),
                    ],
                  ],
                ),
              ),
              const Divider(height: 1, color: _railLine),
              ListTile(
                leading: const _SectionIcon(Icons.person_outline, dark: true),
                title: Text(ownerName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        color: Colors.white, fontWeight: FontWeight.w600)),
                subtitle: const Text('Owner account',
                    style: TextStyle(color: _railMuted)),
                onTap: () {
                  closeDrawer?.call();
                  onNavigate(23);
                },
                trailing: IconButton(
                  tooltip: 'Sign out',
                  icon: const Icon(Icons.logout, color: _railText),
                  onPressed: onLogout,
                ),
              ),
            ],
          ),
        ),
      );

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, constraints) {
          final compact = constraints.maxWidth < 860;
          return Scaffold(
            backgroundColor: _canvas,
            appBar: compact
                ? AppBar(
                    backgroundColor: _rail,
                    foregroundColor: Colors.white,
                    title: Row(children: [
                      Icon(_destination.$3, size: 20),
                      const SizedBox(width: 10),
                      Expanded(
                          child: Text(_title,
                              maxLines: 1, overflow: TextOverflow.ellipsis)),
                    ]),
                  )
                : null,
            drawer: compact
                ? Drawer(
                    child: Builder(
                        builder: (context) => _sidebar(
                            context, Scaffold.of(context).closeDrawer)),
                  )
                : null,
            body: Row(
              children: [
                if (!compact) ...[
                  SizedBox(width: 258, child: _sidebar(context, null)),
                  const VerticalDivider(width: 1, thickness: 1, color: _line),
                ],
                Expanded(
                  child: SafeArea(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (!compact) ...[
                          ColoredBox(
                            color: Colors.white,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 24, vertical: 18),
                              child: Row(children: [
                                _SectionIcon(_destination.$3),
                                const SizedBox(width: 12),
                                Expanded(
                                    child: Text(_title,
                                        style: const TextStyle(
                                            color: _ink,
                                            fontSize: 22,
                                            fontWeight: FontWeight.w700))),
                              ]),
                            ),
                          ),
                          const Divider(height: 1, color: _line),
                        ],
                        Expanded(
                            child: _PageEntrance(
                                key: ValueKey(selected), child: page)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      );
}

class SuperAdminConfiguration extends StatelessWidget {
  const SuperAdminConfiguration({super.key, required this.onNavigate});

  final ValueChanged<int> onNavigate;

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(24),
        children: [
          Align(
            alignment: Alignment.topLeft,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 760),
              child: Card(
                margin: EdgeInsets.zero,
                clipBehavior: Clip.antiAlias,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var index = 0;
                        index < _configurationPages.length;
                        index++) ...[
                      if (index > 0) const Divider(height: 1, color: _line),
                      ListTile(
                        leading: _SectionIcon(_configurationPages[index].$3),
                        contentPadding: const EdgeInsets.symmetric(
                            horizontal: 18, vertical: 5),
                        title: Text(_configurationPages[index].$2),
                        subtitle: Text(_configurationPages[index].$4),
                        trailing: const Icon(Icons.chevron_right, size: 20),
                        onTap: () => onNavigate(_configurationPages[index].$1),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      );
}

class SuperAdminOverview extends StatelessWidget {
  const SuperAdminOverview({
    super.key,
    required this.month,
    required this.data,
    required this.onRefresh,
    required this.onNavigate,
  });

  final DateTime month;
  final Future<Map<String, dynamic>> data;
  final VoidCallback onRefresh;
  final ValueChanged<int> onNavigate;

  Widget _panel(String title, IconData icon, List<Widget> rows) => Card(
        margin: EdgeInsets.zero,
        elevation: 0,
        color: Colors.white,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(6)),
          side: BorderSide(color: _line),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
              child: Row(children: [
                _SectionIcon(icon),
                const SizedBox(width: 10),
                Expanded(
                    child: Text(title,
                        style: const TextStyle(
                            color: _ink,
                            fontSize: 16,
                            fontWeight: FontWeight.w700))),
              ]),
            ),
            for (final row in rows) ...[
              const Divider(height: 1, color: _line),
              row,
            ],
          ],
        ),
      );

  Widget _link(_Page item) => ListTile(
        dense: true,
        leading: Icon(item.$3, size: 19, color: _accent),
        title: Text(item.$2),
        trailing: const Icon(Icons.chevron_right, size: 18),
        onTap: () => onNavigate(item.$1),
      );

  Widget _counts() => FutureBuilder<Map<String, dynamic>>(
        future: data,
        builder: (context, snapshot) {
          final result = snapshot.data;
          if (snapshot.connectionState != ConnectionState.done) {
            return const LinearProgressIndicator();
          }
          if (result == null) {
            return const Card(
                child: ListTile(
              leading: Icon(Icons.info_outline),
              title: Text('Could not load payroll status'),
              subtitle: Text('Use Refresh to try again.'),
            ));
          }
          final metrics = [
            for (final (label, key, page, icon) in const [
              ('Employee records', 'employees', 1, Icons.groups_outlined),
              (
                'Payroll records this month',
                'payroll',
                2,
                Icons.payments_outlined
              ),
              ('Branches', 'branches', 27, Icons.business_outlined),
            ])
              Card(
                margin: EdgeInsets.zero,
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  contentPadding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                  leading: _SectionIcon(icon),
                  title: Text('${(result[key] as List).length}',
                      style: const TextStyle(
                          color: _ink,
                          fontSize: 25,
                          fontWeight: FontWeight.w700)),
                  subtitle: Text(label),
                  trailing: const Icon(Icons.chevron_right, size: 18),
                  onTap: () => onNavigate(page),
                ),
              ),
          ];
          return LayoutBuilder(builder: (context, constraints) {
            final width = constraints.maxWidth >= 760
                ? (constraints.maxWidth - 25) / 3
                : constraints.maxWidth;
            return Wrap(
              spacing: 12,
              runSpacing: 10,
              children: [
                for (final metric in metrics)
                  SizedBox(width: width, child: metric)
              ],
            );
          });
        },
      );

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(24),
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            runSpacing: 10,
            spacing: 12,
            children: [
              Text(DateFormat('MMMM yyyy').format(month),
                  style: const TextStyle(
                      color: _ink, fontSize: 27, fontWeight: FontWeight.w700)),
              Wrap(
                  spacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    IconButton(
                        tooltip: 'Refresh payroll overview',
                        icon: const Icon(Icons.refresh),
                        onPressed: onRefresh),
                    FilledButton.icon(
                      key: const ValueKey('open-owner-configuration'),
                      style: FilledButton.styleFrom(
                          backgroundColor: _accent,
                          foregroundColor: Colors.white),
                      onPressed: () => onNavigate(superAdminConfigurationPage),
                      icon: const Icon(Icons.settings_outlined),
                      label: const Text(_configurationTitle),
                    ),
                  ]),
            ],
          ),
          const SizedBox(height: 18),
          _counts(),
          const SizedBox(height: 18),
          LayoutBuilder(builder: (context, constraints) {
            final workflow =
                _panel('Run monthly payroll', Icons.fact_check_outlined, [
              _link((3, 'Review attendance', Icons.fact_check_outlined)),
              _link((11, 'Review overtime requests', Icons.more_time_outlined)),
              _link((22, 'Generate payroll', Icons.calculate_outlined)),
              _link((
                2,
                'Review payroll and publish payslips',
                Icons.payments_outlined
              )),
              _link((21, 'Correct a payment', Icons.edit_outlined)),
              _link((20, 'Review salary report', Icons.table_chart_outlined)),
              _link(
                  (12, 'Open employee payslips', Icons.receipt_long_outlined)),
              _link((
                8,
                'Export the RHB bank file',
                Icons.account_balance_outlined
              )),
            ]);
            final details = _panel(
                'Manage the system', Icons.admin_panel_settings_outlined, [
              _link((
                24,
                'Manage administrators',
                Icons.manage_accounts_outlined
              )),
              _link((1, 'Manage employees', Icons.groups_outlined)),
              _link((30, 'Check an employee’s rules', Icons.search)),
              _link((31, 'Change overtime rates', Icons.more_time_outlined)),
              _link((
                32,
                'Change recurring allowances',
                Icons.account_balance_wallet_outlined
              )),
              _link((33, 'Change payroll cutoffs', Icons.tune_outlined)),
              _link((17, 'Manage branch passwords', Icons.key_outlined)),
              _link((9, 'Review branch activity', Icons.history)),
            ]);
            if (constraints.maxWidth < 680) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [workflow, const SizedBox(height: 16), details],
              );
            }
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(flex: 3, child: workflow),
                const SizedBox(width: 16),
                Expanded(flex: 2, child: details),
              ],
            );
          }),
        ],
      );
}
