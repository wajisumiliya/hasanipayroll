/// Malaysia has a fixed UTC+8 offset and does not observe daylight saving time.
DateTime malaysiaTime(DateTime instant) =>
    instant.toUtc().add(const Duration(hours: 8));

const _malaysianLoginScenes = {
  'kuala_lumpur': 'Petronas Twin Towers, Kuala Lumpur',
  'penang': 'George Town, Penang',
  'kedah': 'Paddy fields, Kedah',
  'melaka': 'Historic waterfront, Melaka',
  'putrajaya': 'Putra Mosque, Putrajaya',
  'sabah': 'Mount Kinabalu, Sabah',
  'sarawak': 'Kuching waterfront, Sarawak',
};

MapEntry<String, String> malaysianLoginScene(int weekday) =>
    _malaysianLoginScenes.entries.elementAt(weekday - DateTime.monday);

/// Uses the same hourly slot across devices and continues through midnight.
MapEntry<String, String>? branchLoginScene(
  DateTime instant,
  List<MapEntry<String, String>> branches,
) {
  if (branches.isEmpty) return null;
  final hour = malaysiaTime(instant).millisecondsSinceEpoch ~/
      Duration.millisecondsPerHour;
  return branches[hour % branches.length];
}

List<MapEntry<String, String>> branchLoginPhotos(Iterable<String> assets) {
  final pattern = RegExp(
    r'^assets/login_malaysia_desktop/branch_(.+)\.(?:webp|jpe?g|png)$',
    caseSensitive: false,
  );
  final paths = assets.where(pattern.hasMatch).toList()..sort();
  return [
    for (final path in paths)
      MapEntry(path, pattern.firstMatch(path)!.group(1)!.replaceAll('_', ' ')),
  ];
}

String? branchPortalPhoto(String branchName) {
  final key = branchName.toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
  final photo = switch (key) {
    'ALORSETAR' => 'Alor_Setar',
    'AMANJAYA' => 'Amanjaya',
    'ASTANA' => 'Astana',
    'EDAR' || 'SPEDAR' || 'SUNGAIPETANI' => 'Edar',
    'GURUN' => 'Gurun',
    'JITRA' => 'Jitra',
    'KULIM' => 'Kulim',
    'LANGKAWI' => 'Langkawi',
    'PERAI' || 'PRAI' => 'Perai',
    _ => null,
  };
  return photo == null
      ? null
      : 'assets/login_malaysia_desktop/branch_$photo.webp';
}

class LoginHabitatScene {
  const LoginHabitatScene(this.weekday, this.period);
  final int weekday;
  final String period;
  static const days = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
  ];
  String get asset => 'assets/login_mountains/${days[weekday - 1]}.jpg';
}

LoginHabitatScene loginHabitatScene({
  required DateTime instant,
  int? previewWeekday,
}) {
  final local = malaysiaTime(instant);
  final period = local.hour < 6 || local.hour >= 20
      ? 'night'
      : local.hour < 12
          ? 'morning'
          : local.hour < 17
              ? 'afternoon'
              : 'evening';
  return LoginHabitatScene(previewWeekday ?? local.weekday, period);
}
