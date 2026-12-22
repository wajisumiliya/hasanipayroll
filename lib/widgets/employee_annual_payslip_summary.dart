import 'annual_payslip_form.dart';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:file_saver/file_saver.dart';
import 'package:printing/printing.dart';
import 'package:pdf/pdf.dart';
import '../models/payroll.dart';
import '../services/annual_payslip_summary.dart';
import '../services/annual_payslip_export.dart';

class EmployeeAnnualPayslipSummary extends StatefulWidget {
  const EmployeeAnnualPayslipSummary(
      {super.key,
      required this.employees,
      required this.records,
      required this.onRefresh,
      this.branches = const {},
      this.loadWelfare,
      this.importWelfare});
  final List<Employee> employees;
  final Map<String, String> branches;
  final List<PayrollRecord> records;
  final VoidCallback onRefresh;
  final Future<List<Map<String, dynamic>>> Function()? loadWelfare;
  final Future<Map<String, dynamic>> Function(Uint8List bytes, bool commit)?
      importWelfare;
  @override
  State<EmployeeAnnualPayslipSummary> createState() =>
      _EmployeeAnnualPayslipSummaryState();
}

class _EmployeeAnnualPayslipSummaryState
    extends State<EmployeeAnnualPayslipSummary> {
  String? employeeId;
  int year = DateTime.now().year;
  bool exporting = false, loadingWelfare = false, importing = false;
  String? welfareError;
  List<Map<String, dynamic>> welfare = [];
  @override
  void initState() {
    super.initState();
    reloadWelfare();
  }

  Future<void> reloadWelfare() async {
    if (widget.loadWelfare == null) return;
    setState(() {
      loadingWelfare = true;
      welfareError = null;
    });
    try {
      final entries = await widget.loadWelfare!();
      if (mounted) setState(() => welfare = entries);
    } catch (_) {
      if (mounted) {
        setState(() =>
            welfareError = 'Unable to load welfare. Refresh before exporting.');
      }
    } finally {
      if (mounted) setState(() => loadingWelfare = false);
    }
  }

  Future<void> importFile() async {
    setState(() => importing = true);
    try {
      final picked = await FilePicker.platform.pickFiles(
          type: FileType.custom, allowedExtensions: ['xlsx'], withData: true);
      if (picked == null) return;
      final bytes = picked.files.single.bytes;
      if (bytes == null || bytes.length > 1024 * 1024) {
        throw StateError('Select an Excel workbook up to 1 MB.');
      }
      final preview = await widget.importWelfare!(bytes, false);
      if (!mounted) return;
      final pending = preview['pending'] as List? ?? [];
      final ready = (preview['ready'] as num).toInt();
      final confirmed = await showDialog<bool>(
          context: context,
          builder: (context) => AlertDialog(
                title: const Text('Review welfare import'),
                content: SizedBox(
                    width: 620,
                    child: SingleChildScrollView(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                          Text(
                              '$ready matched entries ready. ${pending.length} rows remain pending.'),
                          const SizedBox(height: 12),
                          const Text(
                              'Existing identical entries are skipped. Payroll amounts are not changed.'),
                          for (final row in pending)
                            Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(
                                    "Row ${row['row']}: ${row['name']} (${row['employee_id']}) — ${(row['reasons'] as List).join('; ')}")),
                        ]))),
                actions: [
                  TextButton(
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Cancel')),
                  FilledButton(
                      onPressed: ready == 0
                          ? null
                          : () => Navigator.pop(context, true),
                      child: Text('Import $ready matched entries'))
                ],
              ));
      if (confirmed != true) return;
      final result = await widget.importWelfare!(bytes, true);
      await reloadWelfare();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(
                "Imported ${result['imported']}; already saved ${result['already_imported']}; pending ${(result['pending'] as List).length}.")));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Unable to import welfare: $error')));
      }
    } finally {
      if (mounted) setState(() => importing = false);
    }
  }

  Future<void> export(
      AnnualPayslipSummary summary, String name, bool pdf) async {
    setState(() => exporting = true);
    try {
      final filename = 'Annual_Salary_${summary.employeeId}_${summary.year}';
      if (pdf) {
        final bytes = await AnnualPayslipExport.pdf(summary, name);
        await Printing.layoutPdf(
            name: '$filename.pdf',
            format: PdfPageFormat.a4.landscape,
            onLayout: (_) async => bytes);
      } else {
        await FileSaver.instance.saveFile(
            name: filename,
            bytes: AnnualPayslipExport.excel(summary, name),
            ext: 'xlsx',
            mimeType: MimeType.microsoftExcel);
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text('Unable to export annual summary: $error')));
      }
    } finally {
      if (mounted) setState(() => exporting = false);
    }
  }

  final _reportEdits = <(String, int), Map<int, Map<int, double>>>{};

  Future<void> _editReportMonth(AnnualPayslipSummary summary) async {
    final month = await showDialog<AnnualSalaryMonth>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('Choose a month to edit'),
        children: [
          for (final month in summary.months)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, month),
              child: Text(AnnualPayslipSummary.monthNames[month.month - 1]),
            ),
        ],
      ),
    );
    if (month == null || !mounted) return;

    final form = GlobalKey<FormState>();
    final edits = {...?summary.monthEdits[month.month]};
    final base = month.reportAmounts;
    final current = summary.reportAmounts(month);
    final result = await showDialog<Map<int, double>>(
      context: context,
      builder: (context) => AlertDialog(
        scrollable: true,
        title: Text(
            'Edit ${AnnualPayslipSummary.monthNames[month.month - 1]} ${summary.year}'),
        content: SizedBox(
          width: 420,
          child: Form(
            key: form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                    'Edits apply to this report and its exports while this screen is open.'),
                for (final index in AnnualPayslipSummary.editableAmounts)
                  TextFormField(
                    initialValue: current[index]?.toStringAsFixed(2) ?? '',
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(
                      labelText: AnnualPayslipSummary.salaryHeaders[index + 2]
                          .replaceAll('\n', ' '),
                      suffixText: 'RM',
                    ),
                    validator: (input) {
                      final text = input?.trim() ?? '';
                      if (text.isEmpty) return null;
                      final value = double.tryParse(text.replaceAll(',', ''));
                      return value == null ||
                              !value.isFinite ||
                              value < 0 ||
                              value > 9999999999.99
                          ? 'Enter a valid non-negative amount.'
                          : null;
                    },
                    onSaved: (input) {
                      final value = double.tryParse(
                          (input ?? '').replaceAll(',', '').trim());
                      if (value == null || annualMoney(value) == base[index]) {
                        edits.remove(index);
                      } else {
                        edits[index] = annualMoney(value);
                      }
                    },
                  ),
              ],
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: edits.isEmpty
                ? null
                : () => Navigator.pop(context, <int, double>{}),
            child: const Text('Reset month'),
          ),
          FilledButton(
            onPressed: () {
              final state = form.currentState!;
              if (!state.validate()) return;
              state.save();
              Navigator.pop(context, edits);
            },
            child: const Text('Apply'),
          ),
        ],
      ),
    );
    if (!mounted || result == null) return;
    setState(() {
      final key = (summary.employeeId, summary.year);
      final months = _reportEdits.putIfAbsent(key, () => {});
      if (result.isEmpty) {
        months.remove(month.month);
      } else {
        months[month.month] = result;
      }
    });
  }

  bool _canPrint(Employee employee) =>
      employee.isActive &&
      employee.employmentStatus.trim().toLowerCase() == 'active';

  Future<void> printBranch(List<Employee> employees) async {
    final byBranch = <String, List<Employee>>{};
    for (final employee in employees) {
      final branchId = employee.branchId.trim().toUpperCase();
      if (branchId.isNotEmpty && _canPrint(employee)) {
        (byBranch[branchId] ??= []).add(employee);
      }
    }
    if (byBranch.isEmpty) return;
    final branchNames = {
      for (final entry in widget.branches.entries)
        entry.key.trim().toUpperCase(): entry.value,
    };
    String label(String branch) => branchNames[branch] ?? branch;
    final branches = byBranch.keys.toList()
      ..sort((a, b) => label(a).compareTo(label(b)));
    final reportYear = year;
    final branch = await showDialog<String>(
      context: context,
      builder: (dialogContext) => SimpleDialog(
        title: Text('Print branch reports · $reportYear'),
        children: [
          for (final id in branches)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialogContext, id),
              child: Text(
                  '${label(id)} · ${byBranch[id]!.length} active employees'),
            ),
        ],
      ),
    );
    if (!mounted || branch == null || exporting) return;
    setState(() => exporting = true);
    try {
      final recordsByEmployee = <String, List<PayrollRecord>>{};
      for (final record in widget.records) {
        final id = record.employeeId.trim().toUpperCase();
        (recordsByEmployee[id] ??= []).add(record);
      }
      final bytes = await AnnualPayslipExport.bulkPdf([
        for (final employee in byBranch[branch]!)
          (
            summary: AnnualPayslipSummary(
              employeeId: employee.employeeId,
              year: reportYear,
              records:
                  recordsByEmployee[employee.employeeId.trim().toUpperCase()] ??
                      [],
              welfare: welfare,
              monthEdits:
                  _reportEdits[(employee.employeeId, reportYear)] ?? const {},
            ),
            name: employee.name,
          ),
      ], branch: label(branch));
      if (!mounted) return;
      final fileBranch = branch.replaceAll(RegExp(r'[^A-Z0-9_-]'), '_');
      await Printing.layoutPdf(
        name: 'Annual_Salary_${fileBranch}_$reportYear.pdf',
        format: PdfPageFormat.a4.landscape,
        onLayout: (_) async => bytes,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Unable to print branch reports: $error')),
        );
      }
    } finally {
      if (mounted) setState(() => exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final employees = [...widget.employees]
      ..sort((a, b) => a.name.compareTo(b.name));
    final employee =
        employees.where((e) => e.employeeId == employeeId).firstOrNull;
    final years = <int>{
      DateTime.now().year,
      year,
      for (final entry in welfare)
        if (employee == null ||
            '${entry['employee_id']}'.toUpperCase() ==
                employee.employeeId.toUpperCase())
          DateTime.parse('${entry['payment_date']}').year,
      for (final p in widget.records)
        if (employee == null ||
            p.employeeId.trim().toUpperCase() ==
                employee.employeeId.trim().toUpperCase())
          p.period.year,
    }.toList()
      ..sort((a, b) => b.compareTo(a));
    AnnualPayslipSummary? summary;
    String? error;
    if (employee != null) {
      try {
        summary = AnnualPayslipSummary(
            employeeId: employee.employeeId,
            year: year,
            records: widget.records,
            welfare: welfare,
            monthEdits: _reportEdits[(employee.employeeId, year)] ?? const {});
      } catch (e) {
        error = 'Unable to show annual summary: $e';
      }
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Wrap(
          spacing: 12,
          runSpacing: 12,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            SizedBox(
                width: 360,
                child: DropdownButtonFormField<String>(
                  key: ValueKey(employee?.employeeId),
                  initialValue: employee?.employeeId,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Choose employee',
                      border: OutlineInputBorder()),
                  items: [
                    for (final e in employees)
                      DropdownMenuItem(
                          value: e.employeeId,
                          child: Text('${e.name} (${e.employeeId})',
                              overflow: TextOverflow.ellipsis))
                  ],
                  onChanged: (value) => setState(() => employeeId = value),
                )),
            SizedBox(
                width: 150,
                child: DropdownButtonFormField<int>(
                  key: ValueKey(year),
                  initialValue: year,
                  decoration: const InputDecoration(
                      labelText: 'Year', border: OutlineInputBorder()),
                  items: [
                    for (final y in years)
                      DropdownMenuItem(value: y, child: Text('$y'))
                  ],
                  onChanged: (value) {
                    if (value != null) setState(() => year = value);
                  },
                )),
            OutlinedButton.icon(
                onPressed: () {
                  widget.onRefresh();
                  reloadWelfare();
                },
                icon: const Icon(Icons.refresh),
                label: const Text('Refresh')),
            if (widget.importWelfare != null)
              OutlinedButton.icon(
                  onPressed: importing ? null : importFile,
                  icon: const Icon(Icons.upload_file),
                  label: Text(
                      importing ? 'Importing...' : 'Import Welfare Excel')),
            OutlinedButton.icon(
                onPressed: summary == null || exporting
                    ? null
                    : () => _editReportMonth(summary!),
                icon: const Icon(Icons.edit_outlined),
                label: const Text('Edit report month')),
            OutlinedButton.icon(
                onPressed: summary == null ||
                        employee == null ||
                        !_canPrint(employee) ||
                        exporting ||
                        loadingWelfare ||
                        welfareError != null
                    ? null
                    : () => export(summary!, employee!.name, true),
                icon: const Icon(Icons.picture_as_pdf_outlined),
                label: const Text('Print / Save PDF')),
            OutlinedButton.icon(
                onPressed: exporting ||
                        loadingWelfare ||
                        welfareError != null ||
                        !employees.any(
                            (e) => _canPrint(e) && e.branchId.trim().isNotEmpty)
                    ? null
                    : () => printBranch(employees),
                icon: const Icon(Icons.print_outlined),
                label: const Text('Print Branch PDF')),
            OutlinedButton.icon(
                onPressed: summary == null ||
                        exporting ||
                        loadingWelfare ||
                        welfareError != null
                    ? null
                    : () => export(summary!, employee!.name, false),
                icon: const Icon(Icons.table_view),
                label: const Text('Export Excel')),
          ]),
      if (loadingWelfare)
        const Padding(
            padding: EdgeInsets.only(top: 12),
            child: LinearProgressIndicator()),
      if (welfareError != null)
        Text(welfareError!, style: const TextStyle(color: Colors.red)),
      const SizedBox(height: 20),
      if (error != null)
        Text(error, style: const TextStyle(color: Colors.red))
      else if (summary == null)
        const Padding(
            padding: EdgeInsets.all(24),
            child: Text(
                'Choose an employee and year to view the annual payslip summary.'))
      else ...[
        AnnualPayslipForm(
          summary: summary,
          name: employee!.name,
          branch: employee.branchId,
        ),
        const SizedBox(height: 12),
        const Text(AnnualPayslipSummary.explanation,
            style: TextStyle(fontSize: 12, color: Colors.black54)),
      ],
    ]);
  }
}
