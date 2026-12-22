import '../models/payroll.dart';

class AnnualSalaryMonth {
  const AnnualSalaryMonth(
      this.month, this.salary, this.allowance, this.increment,
      [this.record]);
  final PayrollRecord? record;

  List<double?> get reportAmounts => amountsWithEdits(const {});

  List<double?> amountsWithEdits(Map<int, double> edits) {
    final p = record;
    final values = <double?>[
      p?.salaryBase,
      p?.elaunKedatangan,
      p?.otherAllowance,
      p?.elaunMakanan,
      p?.overtime,
      p?.cutiUmum,
      null,
      p?.epfEmployer,
      p?.socsoEmployer,
      p?.eisEmployer,
      increment,
      null,
    ];
    if (p == null && edits.isEmpty) return values;
    for (final index in AnnualPayslipSummary.editableAmounts) {
      values[index] = edits[index] ?? values[index];
    }
    final gross = annualMoney(
        values.take(6).fold<double>(0.0, (total, v) => total + (v ?? 0)));
    values[6] = gross;
    values[11] = annualMoney(
        gross + (values[7] ?? 0) + (values[8] ?? 0) + (values[9] ?? 0));
    return values;
  }

  final int month;
  final double? salary, allowance, increment;
  double? get total =>
      salary == null ? null : annualMoney(salary! + allowance!);
}

double annualMoney(double amount) => (amount * 100).round() / 100;

class AnnualBenefit {
  const AnnualBenefit(this.date, this.particulars, this.amount,
      {this.exactDate = true});
  final DateTime date;
  final String particulars;
  final double amount;
  final bool exactDate;
  String get dateLabel {
    String two(int n) => n.toString().padLeft(2, '0');
    return exactDate
        ? '${two(date.day)}/${two(date.month)}/${date.year}'
        : '${two(date.month)}/${date.year}';
  }
}

class AnnualPayslipSummary {
  AnnualPayslipSummary(
      {required this.employeeId,
      required this.year,
      required List<PayrollRecord> records,
      this.monthEdits = const {},
      List<Map<String, dynamic>> welfare = const []}) {
    final history = records
        .where((p) =>
            p.employeeId.trim().toUpperCase() ==
                employeeId.trim().toUpperCase() &&
            p.period.year <= year)
        .toList()
      ..sort((a, b) => a.period.compareTo(b.period));
    final seen = <String>{};
    PayrollRecord? previous;
    final selected = <int, AnnualSalaryMonth>{};
    for (final p in history) {
      final key = '${p.period.year}-${p.period.month}';
      if (!seen.add(key)) {
        throw StateError('Duplicate payroll for $employeeId in $key.');
      }
      final allowance = allowances(p);
      if (p.period.year == year) {
        final increase = previous == null
            ? null
            : qualifyingIncrement(p.salaryBase +
                allowance -
                previous.salaryBase -
                allowances(previous));
        selected[p.period.month] = AnnualSalaryMonth(
            p.period.month, p.salaryBase, allowance, increase, p);
        if (p.bonus != 0) bonuses.add(p);
      }
      previous = p;
    }
    for (final row in welfare) {
      if ('${row['employee_id']}'.trim().toUpperCase() !=
          employeeId.trim().toUpperCase()) {
        continue;
      }
      final date = DateTime.parse('${row['payment_date']}');
      if (date.year != year) continue;
      final amount = double.parse('${row['amount']}');
      if (!amount.isFinite || amount < 0) {
        throw StateError('Invalid welfare amount.');
      }
      benefits.add(AnnualBenefit(date, '${row['particulars']}', amount));
    }
    for (final bonus in bonuses) {
      benefits.add(AnnualBenefit(bonus.period, 'Payroll bonus', bonus.bonus,
          exactDate: false));
    }
    benefits.sort((a, b) => a.date.compareTo(b.date));
    months = List.generate(12,
        (i) => selected[i + 1] ?? AnnualSalaryMonth(i + 1, null, null, null));
  }
  final String employeeId;
  final Map<int, Map<int, double>> monthEdits;
  final int year;
  late final List<AnnualSalaryMonth> months;
  final List<PayrollRecord> bonuses = [];
  final List<AnnualBenefit> benefits = [];

  /// Display only RM50 steps through RM1,000. Tolerate binary arithmetic
  /// noise, but do not round an irregular currency increase into eligibility.
  static double? qualifyingIncrement(double increase) {
    if (!increase.isFinite) return null;
    final steps = (increase / 50).round();
    if (steps < 1 || steps > 20 || (increase - steps * 50).abs() > 1e-7) {
      return null;
    }
    return steps * 50.0;
  }

  static double allowances(PayrollRecord p) =>
      annualMoney(p.totalAllowance + p.housingAllowance + p.travelAllowance);
  static const monthNames = [
    'JANUARY',
    'FEBRUARY',
    'MARCH',
    'APRIL',
    'MAY',
    'JUNE',
    'JULY',
    'AUGUST',
    'SEPTEMBER',
    'OCTOBER',
    'NOVEMBER',
    'DECEMBER'
  ];
  static const editableAmounts = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10];

  List<double?> reportAmounts(AnnualSalaryMonth month) =>
      month.amountsWithEdits(monthEdits[month.month] ?? const {});

  List<double> get annualTotals {
    final totals = List.filled(salaryHeaders.length - 2, 0.0);
    for (final month in months) {
      final values = reportAmounts(month);
      for (var i = 0; i < values.length; i++) {
        totals[i] += values[i] ?? 0;
      }
    }
    return totals.map(annualMoney).toList();
  }

  static const salaryHeaders = [
    'S.No',
    'Month',
    'Basic',
    'Elaun\nKedatangan',
    'Elaun',
    'Elaun\nMakanan',
    'Overtime',
    'Cuti Umum',
    'Gross Pay',
    'EPF\nEmployer',
    'SOCSO\nEmployer',
    'EIS\nEmployer',
    'Increment',
    'Net Pay',
  ];
  static const boldSalaryColumns = {8, 12, 13};

  static const bonusHeaders = [
    'NO',
    'DATE',
    'PARTICULAR',
    'TOTAL AMOUNT\n(RM)'
  ];
  static const explanation =
      'All amounts in RM. Elaun = Elaun Perkhidmatan + Elaun Kerajinan. '
      'Increment compares salary plus allowances against the previous saved payroll and shows qualifying RM50 steps. '
      'Gross Pay is Basic plus the listed allowances, overtime and Cuti Umum. '
      'Net Pay adds employer EPF, SOCSO and EIS to Gross Pay. '
      'A dash indicates no saved payroll for that month.';
}
