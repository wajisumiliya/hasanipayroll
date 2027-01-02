import 'dart:math';
import 'package:flutter/material.dart';
import '../services/neon_api.dart';
import '../widgets/corporate_email_preview.dart';
import '../widgets/secure_document_email_report.dart';

const _navy = Color(0xFF14283F);
const _muted = Color(0xFF536477);
const _gold = Color(0xFFC29A54);

class CorporateEmailCentre extends StatefulWidget {
  const CorporateEmailCentre({super.key});
  @override
  State<CorporateEmailCentre> createState() => _CorporateEmailCentreState();
}

class _CorporateEmailCentreState extends State<CorporateEmailCentre> {
  static const _base = '/api/admin/corporate-email';
  Map<String, dynamic> _status = {};
  List<Map<String, dynamic>> _employees = [], _audit = [];
  final _selected = <String>{}, _queueSelected = <String>{};
  final _search = TextEditingController(), _branch = TextEditingController();
  final _reference = TextEditingController();
  String _category = 'test', _message = '', _statusFilter = 'all';
  bool _loading = true, _busy = false, _verifiedLoaded = false;
  DateTime? _scheduled;
  Map<String, dynamic>? _preview;
  bool get _schema => _status['schema_ready'] == true;
  bool get _enabled => _status['enabled'] == true;
  bool get _adminConfirmation =>
      ['smtp2go', 'brevo'].contains(_status['provider']);
  bool get _testMode => _status['test_mode'] != false;
  List<Map<String, dynamic>> _maps(dynamic value) => value is List
      ? value.whereType<Map>().map((r) => Map<String, dynamic>.from(r)).toList()
      : [];
  List<Map<String, dynamic>> get _templates => _maps(_status['templates']);
  List<Map<String, dynamic>> get _rows => _maps(_status['rows']);
  Map<String, dynamic> get _counts => _status['counts'] is Map
      ? Map<String, dynamic>.from(_status['counts'] as Map)
      : {};
  String _title(String id) => id == 'test'
      ? 'Connectivity test'
      : _templates
          .firstWhere((t) => t['id'] == id,
              orElse: () => {'title': id})['title']
          .toString();
  String _label(dynamic value) => value?.toString() ?? '—';

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    _search.dispose();
    _branch.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final result = await NeonApi.jsonRequest('$_base/status', method: 'GET');
      if (!mounted) return;
      setState(() {
        _status = result;
        _loading = false;
        _queueSelected.retainAll(_rows
            .where((r) => r['status'] == 'draft')
            .map((r) => r['id'].toString())
            .toSet());
      });
    } catch (_) {
      if (mounted)
        setState(() {
          _loading = false;
          _message =
              'Unable to load email management. Sign in with a full payroll administrator account.';
        });
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _message = '';
    });
    try {
      await action();
    } catch (error) {
      if (mounted)
        setState(
            () => _message = error.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _loadRecipients({bool verify = false}) => _run(() async {
        final query = Uri(queryParameters: {
          'search': _search.text.trim(),
          'branch': _branch.text.trim(),
          'verify': '$verify'
        }).query;
        final result = await NeonApi.jsonRequest('$_base/recipients?$query',
            method: 'GET');
        if (!mounted) return;
        setState(() {
          _employees = _maps(result['rows']);
          _verifiedLoaded = result['verification_available'] == true;
        });
      });
  Future<void> _confirmRecipient(
      Map<String, dynamic> employee, bool confirmed) async {
    if (!await _confirm(
        confirmed ? 'Confirm employee address' : 'Revoke confirmation',
        "${employee['name']} · ${employee['employee_id']}\n${employee['email']}\n\n${confirmed ? 'Confirm that this is the current employee email according to company records. No verification link is sent.' : 'Future sends to this employee will be blocked until reconfirmed.'}")) {
      return;
    }
    if (!mounted) return;
    await _run(() async {
      final result =
          await NeonApi.jsonRequest('$_base/recipient-confirmation', body: {
        'employee_id': employee['employee_id'],
        'expected_email': employee['email'],
        'confirmed': confirmed
      });
      if (mounted) {
        setState(() {
          employee['verification'] = result['verification'];
          _message = confirmed
              ? 'Address confirmed by administrator. No email sent.'
              : 'Address confirmation revoked.';
        });
      }
    });
  }

  Future<void> _loadAudit() => _run(() async {
        final result = await NeonApi.jsonRequest('$_base/audit', method: 'GET');
        if (mounted) setState(() => _audit = _maps(result['rows']));
      });
  Future<void> _preferences(Map<String, dynamic> employee) async {
    final types = _templates.where((t) => t['employee'] == true).toList();
    final chosen = (employee['enabled_types'] is List
            ? (employee['enabled_types'] as List).map((v) => v.toString())
            : <String>[])
        .toSet();
    final saved = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
            builder: (context, update) => AlertDialog(
                  title: Text('Email preferences · ${employee['employee_id']}'),
                  content: SizedBox(
                      width: 480,
                      child: SingleChildScrollView(
                          child:
                              Column(mainAxisSize: MainAxisSize.min, children: [
                        Text(
                            'Registered payroll email: ${_label(employee['email'])}'),
                        const Text(
                            'Edit the employee email in the existing employee profile. Enabling a category does not verify the address or authorize a send.'),
                        for (final t in types)
                          CheckboxListTile(
                              value: chosen.contains(t['id']),
                              title: Text(t['title'].toString()),
                              onChanged: (v) => update(() {
                                    if (v == true) {
                                      chosen.add(t['id'].toString());
                                    } else {
                                      chosen.remove(t['id']);
                                    }
                                  })),
                      ]))),
                  actions: [
                    TextButton(
                        onPressed: () => Navigator.pop(dialogContext, false),
                        child: const Text('Cancel')),
                    FilledButton(
                        onPressed: () => Navigator.pop(dialogContext, true),
                        child: const Text('Save preferences'))
                  ],
                )));
    if (saved != true || !mounted) return;
    await _run(() async {
      await NeonApi.jsonRequest('$_base/preferences', body: {
        'employee_id': employee['employee_id'],
        'enabled_types': chosen.toList()
      });
      if (!mounted) return;
      setState(() {
        employee['enabled_types'] = chosen.toList();
        _message = 'Preferences saved.';
      });
    });
  }

  String _uuid() {
    final random = Random.secure();
    final bytes = List.generate(16, (_) => random.nextInt(256));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
  }

  Future<bool> _confirm(String title, String detail) async =>
      await showDialog<bool>(
          context: context,
          builder: (dialogContext) =>
              AlertDialog(title: Text(title), content: Text(detail), actions: [
                TextButton(
                    onPressed: () => Navigator.pop(dialogContext, false),
                    child: const Text('Cancel')),
                FilledButton(
                    onPressed: () => Navigator.pop(dialogContext, true),
                    child: const Text('Confirm')),
              ])) ==
      true;

  Future<void> _showPreview() => _run(() async {
        final isEmployee = _templates.any(
          (t) => t['id'] == _category && t['employee'] == true,
        );
        final query = Uri(queryParameters: {
          'category': _category,
          if (isEmployee && _selected.isNotEmpty)
            'employee_id': _selected.first,
        }).query;
        final result =
            await NeonApi.jsonRequest('$_base/preview?$query', method: 'GET');
        if (mounted) setState(() => _preview = result);
      });
  Future<void> _previewRecord(String id) => _run(() async {
        final query = Uri(queryParameters: {'queue_id': id}).query;
        final result =
            await NeonApi.jsonRequest('$_base/preview?$query', method: 'GET');
        if (!mounted) return;
        await showDialog<void>(
            context: context,
            builder: (dialogContext) => AlertDialog(
                  title: const Text('Current email template'),
                  content: SizedBox(
                      width: 460,
                      child: SingleChildScrollView(
                          child: CorporateEmailPreview(preview: result))),
                  actions: [
                    TextButton(
                        onPressed: () => Navigator.pop(dialogContext),
                        child: const Text('Close'))
                  ],
                ));
      });
  Future<void> _createDraft() async {
    final category = _category, reference = _reference.text.trim();
    final employees = _selected.toList();
    final isTest = category == 'test';
    final isStaff =
        _templates.any((t) => t['id'] == category && t['staff'] == true);
    if (!isTest && (reference.isEmpty || (!isStaff && employees.isEmpty))) {
      setState(() => _message =
          'Provide the approved source event reference and select eligible employees.');
      return;
    }
    if (!await _confirm(
        'Create email draft',
        isTest
            ? 'Create a generic connectivity test to the server-configured administrator address? No email will be sent.'
            : 'Confirm the underlying event is accurate and authorized. Create draft(s) only for ${isStaff ? 'the configured management address' : '${employees.length} selected employees'}?'))
      return;
    if (!mounted) return;
    await _run(() async {
      final result = await NeonApi.jsonRequest('$_base/draft', body: {
        'category': category,
        'reference': isTest ? _uuid() : reference,
        'employee_ids': employees,
        'confirmed': true
      });
      await _refresh();
      if (mounted)
        setState(() => _message =
            'Created ${result['created']} draft(s); skipped ${result['skipped']}. Nothing sent.');
    });
  }

  Future<void> _approve(List<String> ids) async {
    final details = _rows
        .where((r) => ids.contains(r['id']))
        .map((r) => '${_title(r['category'].toString())}: ${r['recipient']}')
        .join('\n');
    if (!await _confirm('Approve email sending',
        'Review all recipients. The backend rechecks recipient confirmation and current preferences.\n\n$details'))
      return;
    if (!mounted) return;
    await _run(() async {
      await NeonApi.jsonRequest('$_base/approve', body: {
        'ids': ids,
        'confirmed': true,
        if (_scheduled != null)
          'scheduled_at': _scheduled!.toUtc().toIso8601String()
      });
      await _refresh();
      if (mounted)
        setState(() {
          _scheduled = null;
          _message =
              'Approved for queue processing. Delivery is not yet confirmed.';
        });
    });
  }

  Future<void> _cancel(String id) async {
    if (!await _confirm('Cancel queued email',
        'Cancel this item? In-flight or already processed messages cannot be recalled.'))
      return;
    if (!mounted) return;
    await _run(() async {
      await NeonApi.jsonRequest('$_base/cancel', body: {
        'ids': [id]
      });
      await _refresh();
    });
  }

  Future<void> _chooseSchedule() async {
    final today = DateTime.now();
    final date = await showDatePicker(
        context: context,
        firstDate: today,
        lastDate: today.add(const Duration(days: 30)),
        initialDate: today);
    if (date == null || !mounted) return;
    final time =
        await showTimePicker(context: context, initialTime: TimeOfDay.now());
    if (time != null && mounted)
      setState(() => _scheduled =
          DateTime(date.year, date.month, date.day, time.hour, time.minute));
  }

  Widget _panel(Widget child) => Card(
      elevation: 0,
      color: Colors.white,
      shape: RoundedRectangleBorder(
          side: const BorderSide(color: Color(0xFFDEE5ED)),
          borderRadius: BorderRadius.circular(12)),
      child: Padding(padding: const EdgeInsets.all(18), child: child));
  Widget _statusTag(String text, Color color) => Container(
      padding: const EdgeInsets.symmetric(vertical: 5, horizontal: 9),
      decoration: BoxDecoration(
          color: color.withValues(alpha: .10),
          borderRadius: BorderRadius.circular(6)),
      child: Text(text,
          style: TextStyle(
              color: color, fontWeight: FontWeight.w600, fontSize: 12)));
  Color _color(String status) {
    if (['delivered', 'verified', 'admin_confirmed'].contains(status))
      return const Color(0xFF19734E);
    if ([
      'unknown',
      'failed',
      'blocked',
      'bounced',
      'suppressed',
      'unverified',
      'admin_required',
      'duplicate',
      'invalid'
    ].contains(status)) return const Color(0xFFAD3E3E);
    if (['draft', 'approved', 'queued', 'retry', 'sending'].contains(status))
      return const Color(0xFF9A6A13);
    return _muted;
  }

  Widget _metric(String title, int amount, IconData icon) => SizedBox(
      width: 200,
      child: _panel(
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(icon, color: _gold, size: 20),
          const SizedBox(width: 8),
          Flexible(
              child: Text(title,
                  style: const TextStyle(color: _muted, fontSize: 13)))
        ]),
        const SizedBox(height: 10),
        Text('$amount',
            style: const TextStyle(
                fontSize: 30, fontWeight: FontWeight.w800, color: _navy)),
      ])));
  int _count(String key) => (_counts[key] as num?)?.toInt() ?? 0;
  Widget _overview() => ListView(padding: const EdgeInsets.all(20), children: [
        Wrap(spacing: 10, runSpacing: 10, children: [
          _metric('Awaiting approval', _count('draft'), Icons.edit_note),
          _metric('Approved / retry', _count('approved') + _count('retry'),
              Icons.schedule),
          _metric('Provider delivered', _count('delivered'),
              Icons.check_circle_outline),
          _metric('Provider queued', _count('queued'), Icons.outbox_outlined),
          _metric(
              'Needs attention',
              _count('failed') +
                  _count('blocked') +
                  _count('unknown') +
                  _count('bounced') +
                  _count('suppressed'),
              Icons.warning_amber),
        ]),
        const SizedBox(height: 12),
        _panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Expanded(
                child: Text('Email delivery records',
                    style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w700,
                        color: _navy))),
            IconButton(
                onPressed: _busy ? null : () => _run(_refresh),
                icon: const Icon(Icons.refresh),
                tooltip: 'Refresh delivery records')
          ]),
          const Text(
              'Provider queued is not delivery. Unknown outcomes require manual reconciliation, not automatic resending.',
              style: TextStyle(color: _muted)),
          const SizedBox(height: 12),
          Wrap(
              spacing: 10,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                DropdownButton<String>(
                    value: _statusFilter,
                    items: [
                      'all',
                      'draft',
                      'approved',
                      'sending',
                      'retry',
                      'delivered',
                      'queued',
                      'blocked',
                      'failed',
                      'unknown',
                      'bounced',
                      'suppressed',
                      'cancelled'
                    ]
                        .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                        .toList(),
                    onChanged: (v) =>
                        setState(() => _statusFilter = v ?? 'all')),
                OutlinedButton.icon(
                    onPressed:
                        _schema && !_busy && _status['event_staging'] == true
                            ? () => _run(() async {
                                  final r = await NeonApi.jsonRequest(
                                      '$_base/stage',
                                      body: {});
                                  await _refresh();
                                  if (mounted)
                                    setState(() => _message =
                                        'Staged ${r['created']} event draft(s).');
                                })
                            : null,
                    icon: const Icon(Icons.sync),
                    label: const Text('Stage new events')),
                OutlinedButton.icon(
                    onPressed: _schema && !_busy ? _chooseSchedule : null,
                    icon: const Icon(Icons.calendar_today),
                    label: Text(_scheduled == null
                        ? 'Schedule approval'
                        : _scheduled.toString().substring(0, 16))),
                if (_scheduled != null)
                  TextButton(
                      onPressed: () => setState(() => _scheduled = null),
                      child: const Text('Clear schedule')),
                FilledButton(
                    onPressed: _schema &&
                            _enabled &&
                            !_busy &&
                            _status['bulk_enabled'] == true &&
                            _queueSelected.isNotEmpty
                        ? () => _approve(_queueSelected.toList())
                        : null,
                    child: Text('Approve selected (${_queueSelected.length})')),
              ]),
          const SizedBox(height: 10),
          if (_rows.isEmpty)
            const Padding(
                padding: EdgeInsets.all(24),
                child: Text(
                    'No email records. Create a test draft or stage eligible events.')),
          SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                  columns: const [
                    DataColumn(label: Text('Select')),
                    DataColumn(label: Text('Notification')),
                    DataColumn(label: Text('Recipient')),
                    DataColumn(label: Text('Status')),
                    DataColumn(label: Text('Reference')),
                    DataColumn(label: Text('Actions')),
                  ],
                  rows: _rows
                      .where((r) =>
                          _statusFilter == 'all' ||
                          r['status'] == _statusFilter)
                      .map((r) {
                    final id = r['id'].toString(),
                        status = r['status'].toString();
                    return DataRow(cells: [
                      DataCell(Checkbox(
                          value: _queueSelected.contains(id),
                          onChanged: status == 'draft'
                              ? (v) => setState(() => v == true
                                  ? _queueSelected.add(id)
                                  : _queueSelected.remove(id))
                              : null)),
                      DataCell(Text(_title(r['category'].toString()))),
                      DataCell(Text(_label(r['recipient']))),
                      DataCell(_statusTag(status, _color(status))),
                      DataCell(Text(_label(r['reference']))),
                      DataCell(Row(children: [
                        TextButton(
                            onPressed: _busy ? null : () => _previewRecord(id),
                            child: const Text('Preview')),
                        if (status == 'draft')
                          TextButton(
                              onPressed: _busy || !_enabled
                                  ? null
                                  : () => _approve([id]),
                              child: const Text('Approve')),
                        if (['draft', 'approved', 'retry'].contains(status))
                          TextButton(
                              onPressed: _busy ? null : () => _cancel(id),
                              child: const Text('Cancel')),
                      ])),
                    ]);
                  }).toList())),
        ])),
      ]);
  Widget _recipients() =>
      ListView(padding: const EdgeInsets.all(20), children: [
        _panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Employee recipients',
              style: TextStyle(
                  fontSize: 19, fontWeight: FontWeight.w700, color: _navy)),
          const SizedBox(height: 6),
          Text(
              _adminConfirmation
                  ? 'Review and confirm employee addresses using company records. No verification link is sent to employees.'
                  : 'Select employees for a draft and manage notification preferences. Cloudflare must verify each destination on the free plan.',
              style: const TextStyle(color: _muted)),
          const SizedBox(height: 12),
          Wrap(
              spacing: 12,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                SizedBox(
                    width: 240,
                    child: TextField(
                        controller: _search,
                        decoration: const InputDecoration(
                            labelText: 'Name / employee ID / email',
                            prefixIcon: Icon(Icons.search)))),
                SizedBox(
                    width: 160,
                    child: TextField(
                        controller: _branch,
                        decoration:
                            const InputDecoration(labelText: 'Branch ID'))),
                OutlinedButton(
                    onPressed:
                        _schema && !_busy ? () => _loadRecipients() : null,
                    child: const Text('Search')),
                FilledButton(
                    onPressed: _schema && !_busy
                        ? () => _loadRecipients(verify: true)
                        : null,
                    child: Text(_adminConfirmation
                        ? 'Check confirmations'
                        : 'Check verification')),
              ]),
          const SizedBox(height: 10),
          Text(
              '${_selected.length} selected · ${_verifiedLoaded ? (_adminConfirmation ? 'Administrator confirmations loaded' : 'Live verification loaded') : 'Verification not checked / unavailable'}',
              style: const TextStyle(color: _muted)),
          TextButton(
              onPressed: _selected.isEmpty
                  ? null
                  : () => setState(() {
                        _selected.clear();
                        _preview = null;
                      }),
              child: const Text('Clear selected')),
          SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                  columns: const [
                    DataColumn(label: Text('Select')),
                    DataColumn(label: Text('Employee')),
                    DataColumn(label: Text('Branch')),
                    DataColumn(label: Text('Email')),
                    DataColumn(label: Text('Verification')),
                    DataColumn(label: Text('Preferences')),
                  ],
                  rows: _employees.map((r) {
                    final id = r['employee_id'].toString(),
                        v = r['verification'].toString();
                    return DataRow(cells: [
                      DataCell(Checkbox(
                          value: _selected.contains(id),
                          onChanged: r['is_active'] == true
                              ? (checked) => setState(() {
                                    if (checked == true &&
                                        _selected.length < 100) {
                                      _selected.add(id);
                                    } else {
                                      _selected.remove(id);
                                    }
                                    _preview = null;
                                  })
                              : null)),
                      DataCell(Text('$id · ${r['name']}')),
                      DataCell(Text(_label(r['branch_id']))),
                      DataCell(Text(_label(r['email']))),
                      DataCell(Row(children: [
                        _statusTag(
                            v == 'admin_confirmed'
                                ? 'Admin confirmed'
                                : v == 'admin_required'
                                    ? 'Confirm required'
                                    : v,
                            _color(v)),
                        if (_adminConfirmation &&
                            (v == 'admin_confirmed' ||
                                (v == 'admin_required' &&
                                    r['is_active'] == true)))
                          TextButton(
                              onPressed: _busy
                                  ? null
                                  : () => _confirmRecipient(
                                      r, v != 'admin_confirmed'),
                              child: Text(v == 'admin_confirmed'
                                  ? 'Revoke'
                                  : 'Confirm')),
                      ])),
                      DataCell(TextButton(
                          onPressed: _busy ? null : () => _preferences(r),
                          child: Text(
                              'Edit (${(r['enabled_types'] as List?)?.length ?? 0})'))),
                    ]);
                  }).toList())),
        ])),
      ]);
  Widget _compose() => ListView(padding: const EdgeInsets.all(20), children: [
        _panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Compose a secure email',
              style: TextStyle(
                  fontSize: 19, fontWeight: FontWeight.w700, color: _navy)),
          const SizedBox(height: 8),
          const Text(
              'Use fixed templates to keep confidential payroll details inside the authenticated portal. Released payslips are staged automatically; password recovery is separately gated.',
              style: TextStyle(color: _muted)),
          const SizedBox(height: 14),
          DropdownButton<String>(
              isExpanded: true,
              value: _category,
              items: [
                const DropdownMenuItem(
                    value: 'test', child: Text('Connectivity test')),
                for (final t in _templates
                    .where((t) => t['manual'] == true || t['staff'] == true))
                  DropdownMenuItem(
                      value: t['id'].toString(),
                      child: Text(t['title'].toString())),
              ],
              onChanged: (v) => setState(() {
                    _category = v ?? 'test';
                    _preview = null;
                  })),
          if (_category != 'test')
            TextField(
                controller: _reference,
                maxLength: 80,
                decoration: const InputDecoration(
                    labelText: 'Approved source event reference',
                    hintText: 'e.g. leave decision ref')),
          const SizedBox(height: 8),
          Text(_category == 'test'
              ? 'Recipient: administrator test address configured in Render'
              : 'Selected employees: ${_selected.length} (management templates use the configured administrator address)'),
          const SizedBox(height: 14),
          Wrap(spacing: 10, runSpacing: 8, children: [
            OutlinedButton.icon(
                onPressed: _busy ? null : _showPreview,
                icon: const Icon(Icons.preview),
                label: const Text('Preview template')),
            FilledButton.icon(
                onPressed: _schema && !_busy ? _createDraft : null,
                icon: const Icon(Icons.add),
                label: const Text('Create draft')),
          ]),
        ])),
        if (_preview != null) CorporateEmailPreview(preview: _preview!),
      ]);
  Widget _auditTab() => ListView(padding: const EdgeInsets.all(20), children: [
        _panel(Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            const Expanded(
                child: Text('Audit history',
                    style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w700,
                        color: _navy))),
            OutlinedButton(
                onPressed: _schema && !_busy ? _loadAudit : null,
                child: const Text('Load audit'))
          ]),
          const Text(
              'Last 200 recorded actions. Email content, credentials and verification codes are not logged.',
              style: TextStyle(color: _muted)),
          for (final row in _audit)
            ListTile(
                dense: true,
                title: Text('${row['action']} · ${row['actor']}'),
                subtitle:
                    Text('${row['occurred_at']} · ${_label(row['queue_id'])}')),
        ])),
      ]);
  @override
  Widget build(BuildContext context) => DefaultTabController(
      length: 5,
      child: Scaffold(
          backgroundColor: const Color(0xFFF1F4F8),
          appBar: AppBar(
              backgroundColor: _navy,
              foregroundColor: Colors.white,
              title: const Text('Corporate Email Centre'),
              actions: [
                IconButton(
                    onPressed: _busy ? null : () => _run(_refresh),
                    icon: const Icon(Icons.refresh),
                    tooltip: 'Refresh')
              ],
              bottom: const TabBar(
                  labelColor: Colors.white,
                  unselectedLabelColor: Color(0xFFCDD7E2),
                  indicatorColor: _gold,
                  isScrollable: true,
                  tabs: [
                    Tab(text: 'Overview'),
                    Tab(text: 'Recipients'),
                    Tab(text: 'Templates & compose'),
                    Tab(text: 'Audit'),
                    Tab(text: 'Document delivery'),
                  ])),
          body: _loading
              ? const Center(child: CircularProgressIndicator())
              : Column(children: [
                  Container(
                      width: double.infinity,
                      color: Colors.white,
                      padding: const EdgeInsets.symmetric(
                          horizontal: 20, vertical: 12),
                      child: Wrap(
                          spacing: 12,
                          runSpacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            const Icon(Icons.mail_outline, color: _navy),
                            const Text('payroll@hasanione.com',
                                style: TextStyle(
                                    fontWeight: FontWeight.w700, color: _navy)),
                            _statusTag(
                                _schema ? 'Schema ready' : 'Migration pending',
                                _schema
                                    ? const Color(0xFF19734E)
                                    : _color('draft')),
                            _statusTag(
                                _enabled
                                    ? 'Sending enabled'
                                    : 'Sending disabled',
                                _enabled
                                    ? const Color(0xFF19734E)
                                    : _color('draft')),
                            if (_adminConfirmation)
                              _statusTag(
                                  _status['provider'] == 'brevo'
                                      ? 'Brevo'
                                      : 'SMTP2GO',
                                  _muted),
                            _statusTag(_testMode ? 'Pilot only' : 'Live mode',
                                _color('draft')),
                            _statusTag(
                                _status['configured'] == true
                                    ? 'Provider configured'
                                    : 'Credentials pending',
                                _muted),
                          ])),
                  if (_busy) const LinearProgressIndicator(),
                  if (_message.isNotEmpty)
                    Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        color: const Color(0xFFFFF6DF),
                        child: Text(_message,
                            style: const TextStyle(color: _navy))),
                  Expanded(
                      child: TabBarView(children: [
                    _overview(),
                    _recipients(),
                    _compose(),
                    _auditTab(),
                    const SecureDocumentEmailReport()
                  ])),
                ])));
}
