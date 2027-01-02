import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:printing/printing.dart';

import '../services/neon_api.dart';

class SecureDocumentEmailReport extends StatefulWidget {
  const SecureDocumentEmailReport({super.key});

  @override
  State<SecureDocumentEmailReport> createState() =>
      _SecureDocumentEmailReportState();
}

class _SecureDocumentEmailReportState extends State<SecureDocumentEmailReport> {
  static const _base = '/api/admin/secure-document-email';
  Map<String, dynamic> _data = {};
  bool _loading = true;
  String _message = '';
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() => _loading = true);
    try {
      final result = await NeonApi.jsonRequest('$_base/status', method: 'GET');
      if (mounted) setState(() => _data = result);
    } catch (_) {
      if (mounted) {
        setState(() => _message = 'Unable to load document delivery history.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _review(Map<String, dynamic> row) async {
    setState(() {
      _loading = true;
      _message = '';
    });
    try {
      final result = await NeonApi.jsonRequest('$_base/review', body: {
        'id': row['id'],
      });
      final bytes = base64Decode(result['preview_pdf'] as String);
      if (!mounted) return;
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(result['source_changed'] == true
              ? 'Review updated published document'
              : 'Review published document'),
          content: SizedBox(
            width: 760,
            height: 520,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${result['employee_id']} · ${result['period']}',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
                Text('Recipient: ${result['recipient']}'),
                const Text(
                  'Private administrator preview. Compare with the approved '
                  'payroll record. The emailed PDF will require the '
                  'registered identity password.',
                ),
                const SizedBox(height: 12),
                Expanded(
                  child: PdfPreview(
                    build: (_) async => bytes,
                    allowPrinting: false,
                    allowSharing: false,
                    canChangePageFormat: false,
                    canChangeOrientation: false,
                    canDebug: false,
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Approve reviewed PDF and retry'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      await NeonApi.jsonRequest('$_base/review-retry', body: {
        'id': row['id'],
        'revision': result['revision'],
        'confirmed': true,
      });
      if (mounted) setState(() => _message = 'Reviewed document queued.');
    } catch (error) {
      if (mounted) setState(() => _message = error.toString());
    } finally {
      if (mounted) await _refresh();
    }
  }

  @override
  Widget build(BuildContext context) {
    final ready = _data['schema_ready'] == true;
    final enabled = _data['enabled'] == true;
    final rows = (_data['rows'] as List? ?? const [])
        .whereType<Map>()
        .map((row) => Map<String, dynamic>.from(row))
        .where((row) => _filter == 'all' || row['kind'] == _filter)
        .toList();
    final counts = _data['counts'] as Map? ?? const {};
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            const Icon(Icons.lock_outline, color: Color(0xFF14283F)),
            const SizedBox(width: 8),
            const Expanded(
              child: Text(
                'Secure document delivery',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
            ),
            IconButton(
              onPressed: _loading ? null : _refresh,
              icon: const Icon(Icons.refresh),
              tooltip: 'Refresh document deliveries',
            ),
          ],
        ),
        Text(
          !ready
              ? 'Private delivery migration not installed.'
              : !enabled
                  ? 'Automatic delivery disabled.'
                  : _data['bulk'] == true
                      ? 'Automatic delivery enabled.'
                      : 'Restricted to one authorized pilot recipient.',
        ),
        const SizedBox(height: 8),
        const Text(
          'Queued means accepted by Brevo, not confirmed delivered. '
          'Unknown outcomes cannot be retried.',
        ),
        if (_loading) const LinearProgressIndicator(),
        if (_message.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Text(_message),
          ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final status in [
              'pending',
              'queued',
              'blocked',
              'failed',
              'unknown',
            ])
              Chip(label: Text('$status: ${counts[status] ?? 0}')),
          ],
        ),
        const SizedBox(height: 8),
        DropdownButton<String>(
          value: _filter,
          onChanged: (value) => setState(() => _filter = value ?? 'all'),
          items: const [
            DropdownMenuItem(value: 'all', child: Text('All documents')),
            DropdownMenuItem(value: 'payslip', child: Text('Payslips')),
            DropdownMenuItem(value: 'ea', child: Text('EA forms')),
          ],
        ),
        if (!_loading && rows.isEmpty)
          const Padding(
            padding: EdgeInsets.all(16),
            child: Text('No document deliveries recorded.'),
          ),
        for (final row in rows)
          Card(
            child: ListTile(
              leading: const Icon(Icons.description_outlined),
              title: Text(
                '${row['employee_id']} · '
                '${row['kind'] == 'ea' ? 'EA form' : 'Payslip'} ${row['period']}',
              ),
              subtitle: Text(
                '${row['status']} · ${row['attempts']} attempt(s)'
                '${row['outcome_code'] == null ? '' : ' · ${row['outcome_code']}'}',
              ),
              trailing: enabled && ['blocked', 'failed'].contains(row['status'])
                  ? TextButton(
                      onPressed: _loading ? null : () => _review(row),
                      child: const Text('Review & retry'),
                    )
                  : null,
            ),
          ),
      ],
    );
  }
}
