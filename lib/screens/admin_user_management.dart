import 'package:flutter/material.dart';

import '../services/neon_api.dart';

class AdminUserManagement extends StatefulWidget {
  const AdminUserManagement({super.key});

  @override
  State<AdminUserManagement> createState() => _AdminUserManagementState();
}

class _AdminUserManagementState extends State<AdminUserManagement> {
  static const _endpoint = '/api/administration/admins';
  late var _accounts = _load();
  bool _saving = false;

  Future<List<Map<String, dynamic>>> _load() async {
    final response = await NeonApi.jsonRequest(_endpoint, method: 'GET');
    return (response['admins'] as List).cast<Map<String, dynamic>>();
  }

  void _reload() => setState(() => _accounts = _load());

  Future<void> _save(String path, String method,
      [Map<String, dynamic>? body]) async {
    if (_saving) return;
    setState(() => _saving = true);
    try {
      await NeonApi.jsonRequest(path, method: method, body: body);
      if (mounted) _reload();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('$error')));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _syncIam() async {
    if (_saving) return;
    final controller = TextEditingController();
    final code = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Synchronize IAM roster'),
        content: TextField(
            controller: controller,
            obscureText: true,
            decoration: const InputDecoration(
                labelText: 'Single-use IAM sync code (not password)')),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, controller.text.trim()),
              child: const Text('Synchronize')),
        ],
      ),
    );
    controller.dispose();
    if (code == null || !mounted) return;
    if (!RegExp(r'^[a-f0-9]{64}$').hasMatch(code)) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Invalid IAM sync code.')));
      return;
    }
    setState(() => _saving = true);
    try {
      await NeonApi.jsonRequest('/api/administration/iam-sync',
          body: {'ticket': code});
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('IAM roster synchronized.')));
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
            content: Text('IAM sync unavailable or not authorized.')));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _edit([Map<String, dynamic>? account]) async {
    final values = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _AdminEditor(account: account),
    );
    if (values == null || !mounted) return;
    if (account == null) {
      await _save(_endpoint, 'POST', values);
    } else {
      await _save(
          '$_endpoint/${Uri.encodeComponent(account['username'] as String)}',
          'PATCH',
          values);
    }
  }

  Future<void> _revoke(String username) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('Revoke active sessions for $username?'),
        content: const Text('This administrator will need to sign in again.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Revoke sessions')),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await _save('$_endpoint/${Uri.encodeComponent(username)}/revoke', 'POST');
    }
  }

  Future<void> _scope(Map<String, dynamic> account) async {
    final username = account['username'] as String;
    try {
      final result = await NeonApi.jsonRequest('/api/administration/branches',
          method: 'GET');
      if (!mounted) return;
      final branches =
          (result['branches'] as List).cast<Map<String, dynamic>>();
      final original = account['operational_scope'] as Map?;
      var restricted = original != null;
      var allBranches = original?['branch_ids'] == null;
      final selected = {
        ...(original?['branch_ids'] as List? ?? []).whereType<String>()
      };
      final permissions = {
        ...(original?['permissions'] as List? ?? []).whereType<String>()
      };
      const options = {
        'branch_management': 'Branch Management',
        'attendance_review': 'Attendance Review',
        'payroll_review': 'Payroll Review',
      };
      final saved = await showDialog<bool>(
        context: context,
        builder: (context) => StatefulBuilder(
            builder: (context, update) => AlertDialog(
                  title: Text('Operational access for $username'),
                  content: SizedBox(
                      width: 450,
                      child: SingleChildScrollView(
                        child:
                            Column(mainAxisSize: MainAxisSize.min, children: [
                          SwitchListTile(
                            title: const Text('Restrict operational access'),
                            subtitle: const Text(
                                'Restrict this administrator to the selected tools and branches.'),
                            value: restricted,
                            onChanged: (value) =>
                                update(() => restricted = value),
                          ),
                          if (restricted) ...[
                            for (final option in options.entries)
                              CheckboxListTile(
                                title: Text(option.value),
                                value: permissions.contains(option.key),
                                onChanged: (value) => update(() {
                                  if (value == true) {
                                    permissions.add(option.key);
                                  } else {
                                    permissions.remove(option.key);
                                  }
                                }),
                              ),
                            SwitchListTile(
                              title: const Text('Allow all branches'),
                              value: allBranches,
                              onChanged: (value) =>
                                  update(() => allBranches = value),
                            ),
                            if (!allBranches)
                              for (final branch in branches)
                                CheckboxListTile(
                                  title: Text(
                                      '${branch['name']} · ${branch['id']}'),
                                  value: selected.contains(branch['id']),
                                  onChanged: (value) => update(() {
                                    final id = branch['id'] as String;
                                    if (value == true) {
                                      selected.add(id);
                                    } else {
                                      selected.remove(id);
                                    }
                                  }),
                                ),
                          ],
                        ]),
                      )),
                  actions: [
                    TextButton(
                        onPressed: () => Navigator.pop(context),
                        child: const Text('Cancel')),
                    FilledButton(
                      onPressed: restricted &&
                              (permissions.isEmpty ||
                                  (!allBranches && selected.isEmpty))
                          ? null
                          : () => Navigator.pop(context, true),
                      child: const Text('Save'),
                    ),
                  ],
                )),
      );
      if (saved == true && mounted) {
        await _save(
            '$_endpoint/${Uri.encodeComponent(username)}/scope', 'PATCH', {
          'scope': restricted
              ? {
                  'permissions': permissions.toList(),
                  'branch_ids': allBranches ? null : selected.toList(),
                }
              : null,
        });
      }
    } catch (error) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text('$error')));
    }
  }

  Future<void> _delegations(Map<String, dynamic> account) async {
    final username = account['username'] as String;
    final selected = {
      ...(account['delegations'] as List? ?? []).whereType<String>()
    };
    const options = {
      'access_settings': 'Login and access settings',
      'payroll_controls': 'Payroll controls'
    };
    final saved = await showDialog<bool>(
      context: context,
      builder: (context) => StatefulBuilder(
          builder: (context, update) => AlertDialog(
                title: Text('Configuration permissions for $username'),
                content: SizedBox(
                    width: 420,
                    child: Column(mainAxisSize: MainAxisSize.min, children: [
                      for (final option in options.entries)
                        SwitchListTile(
                          title: Text(option.value),
                          value: selected.contains(option.key),
                          onChanged: (value) => update(() {
                            if (value) {
                              selected.add(option.key);
                            } else {
                              selected.remove(option.key);
                            }
                          }),
                        ),
                    ])),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Cancel')),
                  FilledButton(
                      onPressed: () => Navigator.pop(context, true),
                      child: const Text('Save')),
                ],
              )),
    );
    if (saved == true && mounted) {
      await _save(
          '$_endpoint/${Uri.encodeComponent(username)}/delegations', 'PATCH', {
        'delegations': selected.toList(),
      });
    }
  }

  @override
  Widget build(BuildContext context) =>
      FutureBuilder<List<Map<String, dynamic>>>(
        future: _accounts,
        builder: (context, snapshot) => ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Wrap(
              spacing: 10,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                    onPressed: _saving ? null : _syncIam,
                    icon: const Icon(Icons.sync),
                    label: const Text('Synchronize IAM roster')),
                OutlinedButton.icon(
                    onPressed: _saving ? null : _reload,
                    icon: const Icon(Icons.refresh),
                    label: const Text('Refresh')),
                FilledButton.icon(
                    onPressed: _saving ? null : () => _edit(),
                    icon: const Icon(Icons.add),
                    label: const Text('Add')),
              ],
            ),
            const SizedBox(height: 12),
            if (_saving || snapshot.connectionState != ConnectionState.done)
              const LinearProgressIndicator(),
            if (snapshot.hasError)
              Card(
                  child: ListTile(
                leading: const Icon(Icons.error_outline),
                title: const Text('Could not load administrators'),
                subtitle: Text('${snapshot.error}'),
              )),
            if (snapshot.data?.isEmpty == true)
              const Card(
                  child: ListTile(
                leading: Icon(Icons.inbox_outlined),
                title: Text('No administrators to display'),
              )),
            for (final account in snapshot.data ?? <Map<String, dynamic>>[])
              Card(
                  child: ListTile(
                leading: const Icon(Icons.manage_accounts_outlined),
                title:
                    Text("${account['display_name']} (${account['username']})"),
                subtitle: Text(
                    "${account['is_active'] == true ? 'Active' : 'Inactive'} · Last sign-in ${account['last_login'] ?? 'not recorded'}"),
                onTap: _saving ? null : () => _edit(account),
                trailing: PopupMenuButton<String>(
                  enabled: !_saving,
                  onSelected: (option) {
                    if (option == 'scope') {
                      _scope(account);
                    } else if (option == 'delegations') {
                      _delegations(account);
                    } else {
                      _revoke(account['username'] as String);
                    }
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(
                        value: 'scope', child: Text('Operational access')),
                    PopupMenuItem(
                        value: 'delegations',
                        child: Text('Configuration permissions')),
                    PopupMenuItem(
                        value: 'revoke', child: Text('Revoke sessions')),
                  ],
                ),
              )),
          ],
        ),
      );
}

class _AdminEditor extends StatefulWidget {
  const _AdminEditor({required this.account});

  final Map<String, dynamic>? account;

  @override
  State<_AdminEditor> createState() => _AdminEditorState();
}

class _AdminEditorState extends State<_AdminEditor> {
  final _form = GlobalKey<FormState>();
  late final _username =
      TextEditingController(text: widget.account?['username']?.toString());
  late final _name =
      TextEditingController(text: widget.account?['display_name']?.toString());
  late final _email =
      TextEditingController(text: widget.account?['email']?.toString());
  final _password = TextEditingController();
  late bool _active = widget.account?['is_active'] != false;

  @override
  void dispose() {
    _username.dispose();
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_form.currentState!.validate()) return;
    Navigator.pop(context, {
      'username': _username.text.trim(),
      'display_name': _name.text.trim(),
      'email': _email.text.trim(),
      'password': _password.text,
      'is_active': _active,
    });
  }

  @override
  Widget build(BuildContext context) {
    final creating = widget.account == null;
    return AlertDialog(
      title: Text(creating ? 'Create administrator' : 'Edit administrator'),
      content: SizedBox(
        width: 420,
        child: SingleChildScrollView(
          child: Form(
            key: _form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (creating)
                  TextFormField(
                    controller: _username,
                    decoration: const InputDecoration(labelText: 'Username'),
                    validator: (value) =>
                        RegExp(r'^[a-zA-Z][a-zA-Z0-9_.-]{3,39}$')
                                .hasMatch(value?.trim() ?? '')
                            ? null
                            : 'Enter a valid username.',
                  ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Display name'),
                  validator: (value) => value?.trim().isNotEmpty == true
                      ? null
                      : 'Enter a display name.',
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email'),
                  validator: (value) => value?.contains('@') == true
                      ? null
                      : 'Enter a valid email.',
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: _password,
                  obscureText: true,
                  decoration: InputDecoration(
                      labelText: creating
                          ? 'Temporary password'
                          : 'New temporary password (optional)'),
                  validator: (value) => (!creating && (value ?? '').isEmpty) ||
                          (value ?? '').length >= 16
                      ? null
                      : 'Use at least 16 characters.',
                ),
                SwitchListTile(
                  title: const Text('Active'),
                  value: _active,
                  onChanged: (value) => setState(() => _active = value),
                ),
              ],
            ),
          ),
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel')),
        FilledButton(onPressed: _submit, child: const Text('Save')),
      ],
    );
  }
}
