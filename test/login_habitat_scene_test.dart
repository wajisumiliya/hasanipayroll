import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/services.dart';
import 'package:hasani_payroll_portal/services/login_habitat_scene.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('branch photos rotate at the hour and stay paired with their label', () {
    final photos = branchLoginPhotos([
      'assets/login_malaysia_desktop/branch_Sungai_Petani.jpg',
      'assets/login_malaysia_desktop/branch_Gurun.webp',
      'assets/login_malaysia_desktop/sabah.webp',
    ]);
    expect(photos.map((photo) => photo.value), ['Gurun', 'Sungai Petani']);
    final before = DateTime.parse('2026-12-14T15:59:59Z');
    final midnight = DateTime.parse('2026-12-14T16:00:00Z');
    expect(branchLoginScene(before, photos),
        isNot(branchLoginScene(midnight, photos)));
    expect(branchLoginScene(midnight, photos),
        branchLoginScene(midnight.add(const Duration(minutes: 59)), photos));
  });

  test(
      'all seven mountain and waterfall images are included in the application asset bundle',
      () async {
    for (var weekday = 1; weekday <= 7; weekday++) {
      final data =
          await rootBundle.load(LoginHabitatScene(weekday, 'morning').asset);
      expect(data.lengthInBytes, greaterThan(8));
      expect(data.getUint16(0), 0xffd8); // JPEG signature
    }
  });

  test(
      'Malaysia weekday and all four daily boundaries are independent of device timezone',
      () {
    final cases = {
      '2026-10-22T21:59:59Z': 'night', // Friday 05:59:59 MYT
      '2026-10-22T22:00:00Z': 'morning',
      '2026-10-23T03:59:59Z': 'morning',
      '2026-10-23T04:00:00Z': 'afternoon',
      '2026-10-23T08:59:59Z': 'afternoon',
      '2026-10-23T09:00:00Z': 'evening',
      '2026-10-23T11:59:59Z': 'evening',
      '2026-10-23T12:00:00Z': 'night',
    };
    for (final entry in cases.entries) {
      final scene = loginHabitatScene(instant: DateTime.parse(entry.key));
      expect(scene.period, entry.value);
      expect(scene.weekday, DateTime.friday);
    }
    expect(
        loginHabitatScene(instant: DateTime.parse('2026-10-23T16:00:00Z'))
            .weekday,
        DateTime.saturday);
  });

  test(
      'the seven days select seven unique scenes consistently throughout each day',
      () {
    final assets = <String>{};
    for (var day = 0; day < 7; day++) {
      for (final utcHour in [0, 5, 10, 13]) {
        final scene = loginHabitatScene(
            instant: DateTime.utc(2026, 10, 19 + day, utcHour));
        assets.add(scene.asset);
      }
    }
    expect(assets.length, 7);
    expect(assets, contains('assets/login_mountains/friday.jpg'));
    expect(assets, contains('assets/login_mountains/sunday.jpg'));
  });
  test('scene switches at Malaysia midnight, independent of device timezone',
      () {
    expect(
        loginHabitatScene(instant: DateTime.parse('2026-11-30T15:59:59Z'))
            .asset,
        'assets/login_mountains/monday.jpg');
    expect(
        loginHabitatScene(instant: DateTime.parse('2026-11-30T16:00:00Z'))
            .asset,
        'assets/login_mountains/tuesday.jpg');
  });
}
