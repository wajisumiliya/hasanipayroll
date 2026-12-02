import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

typedef _Page = (int id, String label, IconData icon);

const _ink = Color(0xFF202925);
const _accent = Color(0xFF235B44);
const _canvas = Color(0xFFF7F7F3);
const _rail = Color(0xFFF0F2ED);
const _line = Color(0xFFDCE1DA);
const superAdminConfigurationPage = 34;
const _configurationTitle = 'Customize Configuration';

const _configurationPages = <(int, String, IconData, String)>[
  (31, 'Overtime Rules', Icons.more_time_outlined, 'Set the company rate or a rate for one employee.'),
  (32, 'Recurring Allowances', Icons.account_balance_wallet_outlined, 'Set attendance, service, diligence, and meal allowances.'),
  (33, 'Payroll Configuration', Icons.tune_outlined, 'Change the overtime payout cutoff and short-hours waiver.'),
  (30, 'Check Payroll Rules', Icons.search, 'See what applies to an employee in a selected month.'),
  (26, 'Payroll Controls', Icons.fact_check_outlined, 'Control payroll creation and payslip publishing.'),
  (25, 'Login and Access Control', Icons.lock_outline, 'Manage branch and employee sign-in.'),
  (24, 'Admin User Management', Icons.manage_accounts_outlined, 'Set administrator access and configuration permissions.'),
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
    (17, 'Branch Passwords', Icons.key_outlined),
    (9, 'Branch Activity Logs', Icons.history),
    (7, 'Payroll Settings', Icons.settings_outlined),
    (6, 'Reports', Icons.bar_chart_outlined),
  ],
  'Account': [(23, 'My Profile', Icons.person_outline)],
};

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

  String get _title => _sections.values.expand((items) => items)
      .firstWhere((item) => item.$1 == selected,
        orElse: () => (0, 'System Dashboard', Icons.dashboard_outlined)).$2;

  Widget _sidebar(VoidCallback? closeDrawer) => Material(
    color: _rail,
    child: SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(
            padding: EdgeInsets.fromLTRB(20, 20, 16, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Hasani Payroll', style: TextStyle(
                  color: _ink, fontSize: 19, fontWeight: FontWeight.w700)),
                Text('Super Admin console'),
              ],
            ),
          ),
          const Divider(height: 1, color: _line),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 12),
              children: [
                for (final section in _sections.entries) ...[
                  Padding(
                    padding: const EdgeInsets.fromLTRB(10, 14, 10, 4),
                    child: Text(section.key, style: const TextStyle(
                      color: _accent, fontSize: 12, fontWeight: FontWeight.w700)),
                  ),
                  for (final item in section.value)
                    ListTile(
                      dense: true,
                      contentPadding: const EdgeInsets.symmetric(horizontal: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
                      selected: selected == item.$1,
                      selectedTileColor: const Color(0xFFDDE9DF),
                      selectedColor: _accent,
                      leading: Icon(item.$3, size: 19),
                      title: Text(item.$2),
                      onTap: () {
                        closeDrawer?.call();
                        onNavigate(item.$1);
                      },
                    ),
                ],
              ],
            ),
          ),
          const Divider(height: 1, color: _line),
          ListTile(
            leading: const Icon(Icons.person_outline),
            title: Text(ownerName, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: const Text('Owner account'),
            onTap: () {
              closeDrawer?.call();
              onNavigate(23);
            },
            trailing: IconButton(
              tooltip: 'Sign out',
              icon: const Icon(Icons.logout),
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
        appBar: compact ? AppBar(
          backgroundColor: _rail,
          foregroundColor: _ink,
          title: Text(_title),
        ) : null,
        drawer: compact ? Drawer(
          child: Builder(builder: (context) => _sidebar(Scaffold.of(context).closeDrawer)),
        ) : null,
        body: Row(
          children: [
            if (!compact) ...[
              SizedBox(width: 248, child: _sidebar(null)),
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
                          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 18),
                          child: Text(_title, style: const TextStyle(
                            color: _ink, fontSize: 23, fontWeight: FontWeight.w700)),
                        ),
                      ),
                      const Divider(height: 1, color: _line),
                    ],
                    Expanded(child: page),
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
                for (var index = 0; index < _configurationPages.length; index++) ...[
                  if (index > 0) const Divider(height: 1, color: _line),
                  ListTile(
                    leading: Icon(_configurationPages[index].$3, color: _accent),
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

  Widget _panel(String title, List<Widget> rows) => Card(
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
          child: Text(title, style: const TextStyle(
            color: _ink, fontSize: 16, fontWeight: FontWeight.w700)),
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
      return _panel('At a glance', [
        if (snapshot.connectionState != ConnectionState.done)
          const LinearProgressIndicator()
        else if (result == null)
          const ListTile(title: Text('Could not load payroll status'), subtitle: Text('Use Refresh to try again.'))
        else ...[
          for (final (label, key, page) in const [
            ('Employee records', 'employees', 1),
            ('Payroll records this month', 'payroll', 2),
            ('Branches', 'branches', 9),
          ])
            ListTile(
              title: Text(label),
              trailing: Text('${(result[key] as List).length}', style: const TextStyle(
                color: _ink, fontSize: 19, fontWeight: FontWeight.w700)),
              onTap: () => onNavigate(page),
            ),
        ],
      ]);
    },
  );

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(24),
    children: [
      Row(children: [
        Expanded(child: Text(DateFormat('MMMM yyyy').format(month), style: const TextStyle(
          color: _ink, fontSize: 26, fontWeight: FontWeight.w700))),
        IconButton(tooltip: 'Refresh payroll overview', icon: const Icon(Icons.refresh), onPressed: onRefresh),
      ]),
      const SizedBox(height: 12),
      Align(
        alignment: Alignment.centerLeft,
        child: FilledButton.icon(
          key: const ValueKey('open-owner-configuration'),
          onPressed: () => onNavigate(superAdminConfigurationPage),
          icon: const Icon(Icons.settings_outlined),
          label: const Text(_configurationTitle),
        ),
      ),
      const SizedBox(height: 16),
      LayoutBuilder(builder: (context, constraints) {
        final workflow = _panel('Run monthly payroll', [
          _link((3, 'Review attendance', Icons.fact_check_outlined)),
          _link((11, 'Review overtime requests', Icons.more_time_outlined)),
          _link((22, 'Generate payroll', Icons.calculate_outlined)),
          _link((2, 'Review payroll and publish payslips', Icons.payments_outlined)),
          _link((21, 'Correct a payment', Icons.edit_outlined)),
          _link((20, 'Review salary report', Icons.table_chart_outlined)),
          _link((12, 'Open employee payslips', Icons.receipt_long_outlined)),
          _link((8, 'Export the RHB bank file', Icons.account_balance_outlined)),
        ]);
        final details = Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _counts(),
            const SizedBox(height: 16),
            _panel('Manage the system', [
              _link((24, 'Manage administrators', Icons.manage_accounts_outlined)),
              _link((1, 'Manage employees', Icons.groups_outlined)),
              _link((30, 'Check an employee’s rules', Icons.search)),
              _link((31, 'Change overtime rates', Icons.more_time_outlined)),
              _link((32, 'Change recurring allowances', Icons.account_balance_wallet_outlined)),
              _link((33, 'Change payroll cutoffs', Icons.tune_outlined)),
              _link((17, 'Manage branch passwords', Icons.key_outlined)),
              _link((9, 'Review branch activity', Icons.history)),
            ]),
          ],
        );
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
