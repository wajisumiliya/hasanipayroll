class AttendanceSubmissionCheckpoint {
  AttendanceSubmissionCheckpoint.fromJson(Map<String, dynamic> data)
      : start = DateTime.parse(data['start'] as String),
        end = DateTime.parse(data['end'] as String),
        submittedDays = data['submittedDays'] as int,
        totalDays = data['totalDays'] as int;

  final DateTime start, end;
  final int submittedDays, totalDays;

  bool get isSubmitted => submittedDays == totalDays;
}

class EmployeeAttendanceSummary {
  EmployeeAttendanceSummary.fromJson(Map<String, dynamic> data)
      : branch = data['branch'] as String,
        monthStart = DateTime.parse(data['monthStart'] as String),
        through = DateTime.tryParse(data['through'] as String? ?? ''),
        checkpoints = (data['checkpoints'] as List)
            .map((row) => AttendanceSubmissionCheckpoint.fromJson(
                Map<String, dynamic>.from(row as Map)))
            .toList(growable: false),
        totals = Map<String, int>.from(data['totals'] as Map),
        hasIncompleteTiming = data['hasIncompleteTiming'] == true;

  final String branch;
  final DateTime monthStart;
  final DateTime? through;
  final List<AttendanceSubmissionCheckpoint> checkpoints;
  final Map<String, int> totals;
  final bool hasIncompleteTiming;

  int get workingMinutes => totals['workingMinutes']!;
  int get breakMinutes => totals['breakMinutes']!;
  int get lateMinutes => totals['lateMinutes']!;
  int get approvedOtMinutes => totals['approvedOtMinutes']!;
  int get excessBreakMinutes => totals['excessBreakMinutes']!;
  int get offDays => totals['offDays']!;

  AttendanceSubmissionCheckpoint? get nextCheckpoint =>
      checkpoints.where((checkpoint) => !checkpoint.isSubmitted).firstOrNull;
}
