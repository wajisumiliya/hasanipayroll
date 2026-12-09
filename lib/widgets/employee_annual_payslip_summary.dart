import 'annual_payslip_form.dart';
import 'dart:async';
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
      this.loadExtraAllowances,
      this.importWelfare});
  final List<Employee> employees;
  final Map<String, String> branches;
  final List<PayrollRecord> records;
  final VoidCallback onRefresh;
  final Future<List<Map<String, dynamic>>> Function()? loadWelfare;
  final Future<Map<String, double>> Function()? loadExtraAllowances;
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
  Map<String, double> extraAllowances = {};

  double extraAllowanceFor(Employee employee) =>
      extraAllowances[employee.employeeId.trim().toUpperCase()] ?? 0;
  @override
  void initState() {
    super.initState();
    reloadWelfare();
  }

  Future<void> reloadWelfare() async {
    if (widget.loadWelfare == null && widget.loadExtraAllowances == null) return;
    setState(() {
      loadingWelfare = true;
      welfareError = null;
    });
    try {
      final (entries, allowances) = await (
        widget.loadWelfare?.call() ?? Future.value(welfare),
        widget.loadExtraAllowances?.call() ?? Future.value(extraAllowances),
      ).wait;
      if (mounted) {
        setState(() {
          welfare = entries;
          extraAllowances = allowances;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() =>
            welfareError = 'Unable to load annual report details. Refresh before exporting.');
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
              child: Text('${label(id)} · ${byBranch[id]!.length} active employees'),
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
              records: recordsByEmployee[employee.employeeId.trim().toUpperCase()] ?? [],
              welfare: welfare,
              extraAllowance: extraAllowanceFor(employee),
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
            extraAllowance: extraAllowanceFor(employee));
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
                        !employees.any((e) =>
                            _canPrint(e) && e.branchId.trim().isNotEmpty)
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
