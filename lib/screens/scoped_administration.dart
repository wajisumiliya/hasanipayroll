import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../services/app_service.dart';
import '../services/neon_api.dart';
import 'admin_dashboard.dart';
import 'login_screen.dart';

const _base = '/api/administration';

class ScopedAdministration extends StatefulWidget {
  const ScopedAdministration({super.key, required this.user});
  final app_user user;

  @override
  State<ScopedAdministration> createState() => _ScopedAdministrationState();
}

class _ScopedAdministrationState extends State<ScopedAdministration> {
  late final _capabilities =
      NeonApi.jsonRequest('$_base/capabilities', method: 'GET');

  void _open(String title, Widget page) => Navigator.of(context).push(
        MaterialPageRoute<void>(
            builder: (_) =>
                Scaffold(appBar: AppBar(title: Text(title)), body: page)),
      );

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(
          title: const Text('Hasani Payroll Administration'),
          actions: [
            IconButton(
              tooltip: 'Sign out',
              icon: const Icon(Icons.logout),
              onPressed: () async {
                await AppService.instance.logout();
                if (mounted) {
                  Navigator.of(context).pushAndRemoveUntil(
                    MaterialPageRoute<void>(
                        builder: (_) => const LoginScreen()),
                    (_) => false,
                  );
                }
              },
            ),
          ],
        ),
        body: FutureBuilder<Map<String, dynamic>>(
          future: _capabilities,
          builder: (context, snapshot) {
            final capability = snapshot.data;
            if (snapshot.hasError)
              return Center(child: Text('${snapshot.error}'));
            if (capability == null)
              return const Center(child: CircularProgressIndicator());
            final scope = capability['scope'] as Map?;
            final permissions =
                (scope?['permissions'] as List? ?? []).whereType<String>();
            final delegations =
                (capability['delegations'] as List? ?? []).whereType<String>();
            final pages = <String, Widget>{
              if (scope == null) 'Payroll operations': const AdminDashboard(),
              if (permissions.contains('branch_management'))
                'Branch Management':
                    const AdministrationRecords(resource: 'branches'),
              if (permissions.contains('attendance_review'))
                'Attendance Review':
                    const AdministrationRecords(resource: 'attendance-review'),
              if (permissions.contains('payroll_review'))
                'Payroll Review':
                    const AdministrationRecords(resource: 'payroll-review'),
              if (delegations.contains('access_settings'))
                'Login and Access Control':
                    const DelegatedSettings(group: 'access_settings'),
              if (delegations.contains('payroll_controls'))
                'Payroll Controls':
                    const DelegatedSettings(group: 'payroll_controls'),
            };
            return ListView(
              padding: const EdgeInsets.all(20),
              children: [
                for (final entry in pages.entries)
                  Card(
                      child: ListTile(
                    title: Text(entry.key),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () {
                      if (entry.value is AdminDashboard) {
                        Navigator.of(context).push(MaterialPageRoute<void>(
                            builder: (_) => entry.value));
                      } else {
                        _open(entry.key, entry.value);
                      }
                    },
                  )),
              ],
            );
          },
        ),
      );
}

class AdministrationRecords extends StatefulWidget {
  const AdministrationRecords({super.key, required this.resource});
  final String resource;

  @override
  State<AdministrationRecords> createState() => _AdministrationRecordsState();
}

class _AdministrationRecordsState extends State<AdministrationRecords> {
  var _month = DateTime.now().toUtc().add(const Duration(hours: 8));
  late var _records = _load();
  bool get _branches => widget.resource == 'branches';

  Future<Map<String, dynamic>> _load() => NeonApi.jsonRequest(
        '$_base/${widget.resource}${_branches ? '' : '?month=${DateFormat('yyyy-MM').format(_month)}'}',
        method: 'GET',
      );

  Future<void> _chooseMonth() async {
    final chosen = await showDatePicker(
      context: context,
      initialDate: _month,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099, 12, 31),
      helpText: 'Choose a day in the review month',
    );
    if (chosen != null && mounted)
      setState(() {
        _month = chosen;
        _records = _load();
      });
  }

  Future<void> _editBranch(Map<String, dynamic> row) async {
    var name = row['name'] as String;
    var location = row['location'] as String;
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Edit branch details'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextFormField(
              initialValue: name,
              onChanged: (value) => name = value,
              decoration: const InputDecoration(labelText: 'Branch name')),
          const SizedBox(height: 10),
          TextFormField(
              initialValue: location,
              onChanged: (value) => location = value,
              decoration: const InputDecoration(labelText: 'Location')),
        ]),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Save')),
        ],
      ),
    );
    if (saved != true || !mounted) return;
    try {
      await NeonApi.jsonRequest(
          '$_base/branches/${Uri.encodeComponent(row['id'] as String)}',
          method: 'PATCH',
          body: {'name': name, 'location': location});
      if (mounted) setState(() => _records = _load());
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _records,
        builder: (context, snapshot) {
          final data = snapshot.data;
          final rows =
              (data?[_branches ? 'branches' : 'records'] as List? ?? [])
                  .whereType<Map<String, dynamic>>();
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Wrap(spacing: 8, children: [
                if (!_branches)
                  OutlinedButton.icon(
                      onPressed: _chooseMonth,
                      icon: const Icon(Icons.calendar_month),
                      label: Text(DateFormat('MMMM yyyy').format(_month))),
                OutlinedButton.icon(
                    onPressed: () => setState(() => _records = _load()),
                    icon: const Icon(Icons.refresh),
                    label: const Text('Refresh')),
              ]),
              const SizedBox(height: 12),
              if (snapshot.connectionState != ConnectionState.done)
                const LinearProgressIndicator(),
              if (snapshot.hasError) Text('${snapshot.error}'),
              if (data != null && rows.isEmpty)
                const Text('No records for this selection.'),
              if (data?['truncated'] == true)
                const Text('Showing the first 500 records.'),
              for (final row in rows)
                Card(
                    child: ListTile(
                  title: Text(_branches
                      ? '${row['name']} · ${row['id']}'
                      : '${row['employee_id']} · ${row['date']}'),
                  subtitle: Text(_branches
                      ? '${row['location']}'
                      : [
                          if (row['branch_id'] != null) '${row['branch_id']}',
                          if (row.containsKey('is_submitted')) ...[
                            '${row['status']}',
                            row['is_submitted'] == true ? 'Submitted' : 'Draft',
                          ],
                          if (row.containsKey('is_published'))
                            row['is_published'] == true
                                ? 'Published'
                                : 'Unpublished',
                        ].join(' · ')),
                  trailing: _branches ? const Icon(Icons.edit_outlined) : null,
                  onTap: _branches ? () => _editBranch(row) : null,
                )),
            ],
          );
        },
      );
}

class DelegatedSettings extends StatefulWidget {
  const DelegatedSettings({super.key, required this.group});
  final String group;

  @override
  State<DelegatedSettings> createState() => _DelegatedSettingsState();
}

class _DelegatedSettingsState extends State<DelegatedSettings> {
  static const _labels = {
    'branch_login': (
      'Branch login',
      'Allow branch accounts to start a new session.'
    ),
    'employee_login': (
      'Employee login',
      'Allow employee accounts to start a new session.'
    ),
    'payroll_generation': (
      'Create payroll records',
      'Allow new payroll rows to be created.'
    ),
    'payslip_publishing': ('Publish payslips', 'Allow new payslip releases.'),
  };
  Map<String, bool> _changed = {};
  bool _saving = false;
  String get _endpoint => '$_base/settings?group=${widget.group}';
  late var _settings = NeonApi.jsonRequest(_endpoint, method: 'GET');

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await NeonApi.jsonRequest(_endpoint,
          method: 'PATCH', body: {'settings': _changed});
      if (mounted)
        setState(() {
          _changed = {};
          _settings = NeonApi.jsonRequest(_endpoint, method: 'GET');
        });
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('$error')));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
        future: _settings,
        builder: (context, snapshot) {
          if (snapshot.hasError)
            return Center(child: Text('${snapshot.error}'));
          final data = snapshot.data;
          if (data == null)
            return const Center(child: CircularProgressIndicator());
          final rows =
              (data['settings'] as List).whereType<Map<String, dynamic>>();
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              for (final row in rows)
                if (_labels.containsKey(row['key']))
                  Card(
                      child: SwitchListTile(
                    title: Text(_labels[row['key']]!.$1),
                    subtitle: Text(_labels[row['key']]!.$2),
                    value: _changed[row['key']] ?? (row['enabled'] == true),
                    onChanged: _saving
                        ? null
                        : (value) => setState(() {
                              final key = row['key'] as String;
                              if (value == row['enabled']) {
                                _changed.remove(key);
                              } else {
                                _changed[key] = value;
                              }
                            }),
                  )),
              Align(
                alignment: Alignment.centerLeft,
                child: FilledButton(
                    onPressed: _saving || _changed.isEmpty ? null : _save,
                    child: Text(_saving ? 'Saving…' : 'Save changes')),
              ),
            ],
          );
        },
      );
}
