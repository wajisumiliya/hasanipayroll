import 'package:flutter/material.dart';
import '../services/login_habitat_scene.dart';
import 'animated_waterfall_scene.dart';
import 'employee_photo.dart';

const branchNatureInk = Color(0xFF102B50);
const branchNatureBlue = Color(0xFF1764D5);

class BranchNatureSurface extends StatelessWidget {
  const BranchNatureSurface(
      {super.key,
      required this.child,
      this.padding = const EdgeInsets.all(20)});
  final Widget child;
  final EdgeInsetsGeometry padding;
  @override
  Widget build(BuildContext context) => Container(
      padding: padding,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFAFFFFFF), Color(0xF0F0F8FF)]),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFD6E7F5)),
        boxShadow: const [
          BoxShadow(
              color: Color(0x0B123D70), blurRadius: 18, offset: Offset(0, 6))
        ],
      ),
      child: child);
}

class BranchNatureBanner extends StatelessWidget {
  const BranchNatureBanner(
      {super.key, required this.branchName, required this.now});
  final String branchName;
  final DateTime now;
  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: Stack(children: [
          Positioned.fill(
              child: AnimatedWaterfallScene(
                  scene: loginHabitatScene(instant: now),
                  alignment: const Alignment(0, -.25))),
          const Positioned.fill(
              child: DecoratedBox(
                  decoration: BoxDecoration(
                      gradient: LinearGradient(
                          colors: [Color(0xCC0A2444), Color(0x220A2444)])))),
          Container(
            width: double.infinity,
            constraints: const BoxConstraints(minHeight: 156),
            padding: const EdgeInsets.all(24),
            child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Text('BRANCH PORTAL',
                      style: TextStyle(
                          color: Color(0xFFB9E4FF),
                          fontSize: 11,
                          letterSpacing: 2,
                          fontWeight: FontWeight.w800)),
                  const SizedBox(height: 8),
                  Text('Welcome to $branchName',
                      style: const TextStyle(
                          color: Colors.white,
                          fontSize: 25,
                          fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  const Text(
                      'Your team, attendance and branch operations at a glance.',
                      style: TextStyle(color: Colors.white, fontSize: 13)),
                ]),
          ),
        ]),
      );
}

class BranchNatureMetric extends StatelessWidget {
  const BranchNatureMetric(
      {super.key,
      required this.icon,
      required this.value,
      required this.label,
      required this.color});
  final IconData icon;
  final String value, label;
  final Color color;
  @override
  Widget build(BuildContext context) => BranchNatureSurface(
      padding: const EdgeInsets.all(16),
      child: Row(children: [
        Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
                color: color.withValues(alpha: .09),
                borderRadius: BorderRadius.circular(12)),
            child: Icon(icon, color: color, size: 24)),
        const SizedBox(width: 12),
        Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label,
              style: const TextStyle(color: Color(0xFF546B85), fontSize: 12)),
          const SizedBox(height: 5),
          Text(value,
              style: const TextStyle(
                  color: branchNatureInk,
                  fontSize: 24,
                  fontWeight: FontWeight.w800)),
        ])),
      ]));
}

/// Presentation only: employee selection, permissions and mutations stay in the portal.
class BranchStaffEntry {
  const BranchStaffEntry(
      {required this.name,
      required this.id,
      required this.department,
      required this.status,
      required this.statusColor,
      this.photoUrl,
      required this.onView,
      this.onEdit});
  final String name, id, department, status;
  final String? photoUrl;
  final Color statusColor;
  final VoidCallback onView;
  final VoidCallback? onEdit;
}

class BranchStaffTable extends StatelessWidget {
  const BranchStaffTable(
      {super.key, required this.entries, this.attendance = false});
  final List<BranchStaffEntry> entries;
  final bool attendance;

  Widget _status(BranchStaffEntry e) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
          color: e.statusColor.withValues(alpha: .09),
          borderRadius: BorderRadius.circular(30)),
      child: Text(e.status,
          style: TextStyle(
              color: e.statusColor,
              fontSize: 12,
              fontWeight: FontWeight.w700)));
  Widget _actions(BranchStaffEntry e) =>
      Wrap(spacing: 4, runSpacing: 4, children: [
        TextButton.icon(
            onPressed: e.onView,
            icon: Icon(
                attendance
                    ? Icons.event_available_outlined
                    : Icons.visibility_outlined,
                size: 17),
            label: Text(attendance ? 'View attendance' : 'View')),
        if (e.onEdit != null)
          TextButton.icon(
              onPressed: e.onEdit,
              icon: const Icon(Icons.edit_outlined, size: 17),
              label: const Text('Edit')),
      ]);
  Widget _photo(BranchStaffEntry e) =>
      EmployeePhoto(name: e.name, photoUrl: e.photoUrl, radius: 19);
  @override
  Widget build(BuildContext context) =>
      LayoutBuilder(builder: (context, constraints) {
        if (constraints.maxWidth < 820) {
          return Column(children: [
            for (final e in entries)
              Container(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  decoration: const BoxDecoration(
                      border:
                          Border(bottom: BorderSide(color: Color(0xFFE4EDF6)))),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(children: [
                          _photo(e),
                          const SizedBox(width: 12),
                          Expanded(
                              child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                Text(e.name,
                                    style: const TextStyle(
                                        color: branchNatureInk,
                                        fontWeight: FontWeight.w700)),
                                const SizedBox(height: 4),
                                Text(
                                    [e.id, e.department]
                                        .where((s) => s.isNotEmpty)
                                        .join(' · '),
                                    style: const TextStyle(
                                        fontSize: 12,
                                        color: Color(0xFF546B85))),
                              ]))
                        ]),
                        const SizedBox(height: 10),
                        Wrap(
                            spacing: 12,
                            runSpacing: 8,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [_status(e), _actions(e)]),
                      ]))
          ]);
        }
        Widget cell(Widget child, int flex) => Expanded(
            flex: flex,
            child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                child: child));
        Widget label(String text) => Text(text,
            style: const TextStyle(
                color: branchNatureInk,
                fontSize: 12,
                fontWeight: FontWeight.w800));
        return Column(children: [
          Container(
              padding: const EdgeInsets.symmetric(vertical: 13),
              decoration: BoxDecoration(
                  color: const Color(0xFFEAF3FD),
                  borderRadius: BorderRadius.circular(10)),
              child: Row(children: [
                cell(label('Employee'), 4),
                cell(label('Employee ID'), 2),
                cell(label('Department'), 2),
                cell(label('Status'), 2),
                cell(label('Actions'), 3),
              ])),
          for (final e in entries)
            Container(
                padding: const EdgeInsets.symmetric(vertical: 14),
                decoration: const BoxDecoration(
                    border:
                        Border(bottom: BorderSide(color: Color(0xFFE4EDF6)))),
                child: Row(children: [
                  cell(
                      Row(children: [
                        _photo(e),
                        const SizedBox(width: 10),
                        Expanded(
                            child: Text(e.name,
                                style: const TextStyle(
                                    color: branchNatureInk,
                                    fontWeight: FontWeight.w600)))
                      ]),
                      4),
                  cell(Text(e.id), 2),
                  cell(Text(e.department.isEmpty ? '—' : e.department), 2),
                  cell(
                      Align(alignment: Alignment.centerLeft, child: _status(e)),
                      2),
                  cell(_actions(e), 3),
                ])),
        ]);
      });
}

class BranchDailyReportLock extends StatelessWidget {
  const BranchDailyReportLock(
      {super.key,
      required this.branchName,
      required this.unlocking,
      required this.onUnlock});
  final String branchName;
  final bool unlocking;
  final VoidCallback onUnlock;
  @override
  Widget build(BuildContext context) =>
      ListView(padding: const EdgeInsets.all(24), children: [
        const Text('Daily Report',
            style: TextStyle(
                color: branchNatureInk,
                fontSize: 28,
                fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        Text(branchName, style: const TextStyle(color: Color(0xFF546B85))),
        const SizedBox(height: 50),
        Center(
            child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 500),
                child: BranchNatureSurface(
                    child: Column(children: [
                  const SizedBox(height: 10),
                  const Icon(Icons.lock_outline_rounded,
                      size: 52, color: branchNatureBlue),
                  const SizedBox(height: 20),
                  const Text('Daily Report is protected',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                          color: branchNatureInk,
                          fontSize: 23,
                          fontWeight: FontWeight.w800)),
                  const SizedBox(height: 10),
                  const Text('Unlock to view or submit your branch report.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Color(0xFF546B85))),
                  const SizedBox(height: 24),
                  FilledButton.icon(
                      onPressed: unlocking ? null : onUnlock,
                      icon: const Icon(Icons.lock_open_outlined),
                      label: Text(unlocking
                          ? 'Checking PIN...'
                          : 'Unlock Daily Report')),
                  const SizedBox(height: 14),
                  const Text('Branch access required',
                      style: TextStyle(color: Color(0xFF546B85), fontSize: 12)),
                  const SizedBox(height: 10),
                ])))),
      ]);
}
