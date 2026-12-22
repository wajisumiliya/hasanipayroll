import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../services/neon_api.dart';

enum OwnerPayrollRulesMode { overtime, allowances, policy, inspect }

class OwnerPayrollRules extends StatefulWidget {
  const OwnerPayrollRules({super.key, required this.mode});
  final OwnerPayrollRulesMode mode;

  @override
  State<OwnerPayrollRules> createState() => _OwnerPayrollRulesState();
}

class _OwnerPayrollRulesState extends State<OwnerPayrollRules> {
  static const _endpoint = '/api/administration/payroll-rules';
  static const _overtime = 'normal_overtime_multiplier';
  static const _labels = {
    _overtime: 'Normal overtime multiplier',
    'overtime_cutoff': 'Daily overtime payout cutoff',
    'shortage_waiver': 'Monthly short-hours waiver',
    'elaun_kedatangan': 'Attendance allowance',
    'elaun_perkhidmatan': 'Service allowance',
    'elaun_kerajinan': 'Diligence allowance',
    'elaun_makanan': 'Meal allowance',
  };
  static const _defaults = {
    _overtime: '1.5×',
    'overtime_cutoff': 'RM 5.00',
    'shortage_waiver': 'RM 10.00',
  };

  final _form = GlobalKey<FormState>();
  final _value = TextEditingController();
  final _reason = TextEditingController();
  late String _setting = _keys.first;
  final _today = DateTime.now().toUtc().add(const Duration(hours: 8));
  late DateTime _month = DateTime(_today.year, _today.month);
  String? _employee;
  String? _employeeLabel;
  bool _individual = false;
  bool _inherit = false;
  bool _busy = false;
  Map<String, dynamic>? _effective;
  late Future<Map<String, dynamic>> _history = _loadHistory();

  bool get _inspect => widget.mode == OwnerPayrollRulesMode.inspect;
  List<String> get _keys {
    switch (widget.mode) {
      case OwnerPayrollRulesMode.overtime:
        return [_overtime];
      case OwnerPayrollRulesMode.allowances:
        return _labels.keys.where((key) => key.startsWith('elaun_')).toList();
      case OwnerPayrollRulesMode.policy:
        return ['overtime_cutoff', 'shortage_waiver'];
      case OwnerPayrollRulesMode.inspect:
        return _labels.keys.toList();
    }
  }

  Future<Map<String, dynamic>> _loadHistory() => NeonApi.jsonRequest(
        '$_endpoint?setting=$_setting',
        method: 'GET',
      );

  @override
  void dispose() {
    _value.dispose();
    _reason.dispose();
    super.dispose();
  }

  String _errorMessage(Object? error) =>
      error is StateError ? error.message : '$error';

  void _message(String message) => ScaffoldMessenger.of(context)
      .showSnackBar(SnackBar(content: Text(message)));

  Future<void> _chooseMonth() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _month,
      firstDate: DateTime(2000),
      lastDate: DateTime(2099, 12, 31),
      helpText: 'Choose a day in the payroll month',
    );
    if (date != null && mounted)
      setState(() {
        _month = date;
        _effective = null;
      });
  }

  Future<void> _chooseEmployee() async {
    final selected = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => const _PayrollRuleEmployeePicker(),
    );
    if (selected == null || !mounted) return;
    setState(() {
      _employee = selected['employee_id'] as String;
      _employeeLabel = '${selected['name']} · $_employee';
      _effective = null;
    });
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      await NeonApi.jsonRequest(_endpoint, body: {
        'setting': _setting,
        'month': DateFormat('yyyy-MM').format(_month),
        'employee_id': _individual ? _employee : null,
        'value': _inherit ? null : double.parse(_value.text.trim()),
        'reason': _reason.text.trim(),
      });
      if (!mounted) return;
      _reason.clear();
      setState(() => _history = _loadHistory());
      _message(
          'Payroll rule saved for ${DateFormat('MMMM yyyy').format(_month)}.');
    } catch (error) {
      if (mounted) _message(_errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _check() async {
    setState(() => _busy = true);
    try {
      final response = await NeonApi.jsonRequest('$_endpoint/effective', body: {
        'month': DateFormat('yyyy-MM').format(_month),
        'employee_ids': [if (_employee != null) _employee],
      });
      if (mounted) setState(() => _effective = response);
    } catch (error) {
      if (mounted) _message(_errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _format(String key, Object value) {
    final number = double.tryParse('$value');
    if (number == null) return '$value';
    return key == _overtime
        ? '${NumberFormat('0.0###').format(number)}×'
        : 'RM ${NumberFormat('#,##0.00').format(number)}';
  }

  Widget _dateButton() => OutlinedButton.icon(
        onPressed: _busy ? null : _chooseMonth,
        icon: const Icon(Icons.calendar_month_outlined),
        label: Text(DateFormat('MMMM yyyy').format(_month)),
      );

  Widget _employeeButton() => OutlinedButton.icon(
        onPressed: _busy ? null : _chooseEmployee,
        icon: const Icon(Icons.search),
        label: Text(_employeeLabel ?? 'Find an employee'),
      );

  Widget _inspectPanel() {
    final data = _effective;
    final company = data?['company'] as Map? ?? const {};
    final employee =
        (data?['employees'] as Map?)?[_employee] as Map? ?? const {};
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const Text(
          'Choose a payroll month and employee to check which rules will apply.'),
      const SizedBox(height: 10),
      Wrap(spacing: 8, runSpacing: 8, children: [
        _dateButton(),
        _employeeButton(),
        FilledButton(
            onPressed: _busy ? null : _check, child: const Text('Show rules')),
      ]),
      if (data != null) ...[
        const SizedBox(height: 16),
        for (final entry in _labels.entries)
          Card(
              child: ListTile(
            title: Text(entry.value),
            subtitle: Text(employee.containsKey(entry.key)
                ? 'Employee rule'
                : company.containsKey(entry.key)
                    ? 'Company rule'
                    : 'Existing default'),
            trailing: Text(employee.containsKey(entry.key) ||
                    company.containsKey(entry.key)
                ? _format(entry.key,
                    (employee[entry.key] ?? company[entry.key]) as Object)
                : _defaults[entry.key] ?? 'Salary default'),
          )),
      ],
    ]);
  }

  Widget _schedulePanel() => Form(
        key: _form,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text(
              'Changes apply when payroll is generated for the effective month or later. Saved payroll stays as it is.'),
          const SizedBox(height: 16),
          DropdownButtonFormField<String>(
            initialValue: _setting,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Payroll setting'),
            items: [
              for (final key in _keys)
                DropdownMenuItem(value: key, child: Text(_labels[key]!))
            ],
            onChanged: _busy
                ? null
                : (key) {
                    if (key != null)
                      setState(() {
                        _setting = key;
                        _value.clear();
                        _history = _loadHistory();
                      });
                  },
          ),
          const SizedBox(height: 12),
          if (widget.mode != OwnerPayrollRulesMode.policy)
            Wrap(spacing: 8, runSpacing: 8, children: [
              ChoiceChip(
                  label: const Text('Company default'),
                  selected: !_individual,
                  onSelected: _busy
                      ? null
                      : (_) => setState(() => _individual = false)),
              ChoiceChip(
                  label: const Text('One employee'),
                  selected: _individual,
                  onSelected:
                      _busy ? null : (_) => setState(() => _individual = true)),
              if (_individual) _employeeButton(),
            ]),
          const SizedBox(height: 8),
          _dateButton(),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(_individual
                ? 'Use the company or salary default'
                : 'Restore the existing default'),
            value: _inherit,
            onChanged:
                _busy ? null : (value) => setState(() => _inherit = value),
          ),
          if (!_inherit)
            TextFormField(
              controller: _value,
              enabled: !_busy,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: InputDecoration(
                  labelText:
                      _setting == _overtime ? 'Multiplier' : 'Amount in RM',
                  hintText: _defaults[_setting]),
              validator: (value) {
                final number = double.tryParse(value?.trim() ?? '');
                return number == null || !number.isFinite || number < 0
                    ? 'Enter a non-negative number.'
                    : null;
              },
            ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _reason,
            enabled: !_busy,
            maxLength: 400,
            decoration:
                const InputDecoration(labelText: 'Reason for the change'),
            validator: (value) =>
                value?.trim().isNotEmpty == true ? null : 'Enter a reason.',
          ),
          FilledButton(
              onPressed:
                  _busy || (_individual && _employee == null) ? null : _save,
              child: Text(_busy ? 'Saving…' : 'Save payroll rule')),
          const SizedBox(height: 24),
          Text('Rule history', style: Theme.of(context).textTheme.titleMedium),
          FutureBuilder<Map<String, dynamic>>(
            future: _history,
            builder: (context, snapshot) {
              if (snapshot.connectionState != ConnectionState.done)
                return const LinearProgressIndicator();
              if (snapshot.hasError) {
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(_errorMessage(snapshot.error)),
                  trailing: TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() => _history = _loadHistory()),
                    child: const Text('Retry'),
                  ),
                );
              }
              final rows = (snapshot.data?['history'] as List? ?? []);
              return Column(children: [
                if (rows.isEmpty)
                  const ListTile(
                      title: Text('No changes recorded for this setting.')),
                for (final row in rows)
                  ListTile(
                    title: Text(
                        "${row['employee_name'] ?? row['employee_id'] ?? 'Company default'} · ${row['effective_month']}"),
                    subtitle: Text("${row['reason']} · ${row['created_by']}"),
                    trailing: Text(row['value'] == null
                        ? 'Default'
                        : _format(_setting, row['value'])),
                  ),
              ]);
            },
          ),
        ]),
      );

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(24),
        children: [
          Align(
              alignment: Alignment.topLeft,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 760),
                child: Card(
                    child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: _inspect ? _inspectPanel() : _schedulePanel(),
                )),
              )),
        ],
      );
}

class _PayrollRuleEmployeePicker extends StatefulWidget {
  const _PayrollRuleEmployeePicker();

  @override
  State<_PayrollRuleEmployeePicker> createState() =>
      _PayrollRuleEmployeePickerState();
}

class _PayrollRuleEmployeePickerState
    extends State<_PayrollRuleEmployeePicker> {
  late var _result = _search('');

  Future<Map<String, dynamic>> _search(String value) => NeonApi.jsonRequest(
        '/api/administration/payroll-rules/employees?search=${Uri.encodeQueryComponent(value.trim())}',
        method: 'GET',
      );

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Find an employee'),
        content: SizedBox(
            width: 430,
            height: 390,
            child: Column(children: [
              TextField(
                autofocus: true,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(
                    labelText: 'Name or employee ID',
                    suffixIcon: Icon(Icons.search)),
                onSubmitted: (value) =>
                    setState(() => _result = _search(value)),
              ),
              const SizedBox(height: 8),
              Expanded(
                  child: FutureBuilder<Map<String, dynamic>>(
                future: _result,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (snapshot.hasError)
                    return Center(child: Text('${snapshot.error}'));
                  final rows = (snapshot.data?['employees'] as List? ?? []);
                  if (rows.isEmpty)
                    return const Center(
                        child: Text('No employees match your search.'));
                  return ListView(children: [
                    for (final row in rows)
                      ListTile(
                        title: Text("${row['name']}"),
                        subtitle: Text("${row['employee_id']}"),
                        onTap: () => Navigator.pop(context, row),
                      ),
                  ]);
                },
              )),
            ])),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'))
        ],
      );
}
