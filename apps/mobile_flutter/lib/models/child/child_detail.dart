class ChildDetail {
  ChildDetail({
    required this.id,
    required this.fullName,
    required this.sex,
    required this.dateOfBirth,
    required this.ageYears,
    required this.facilityName,
    required this.currentAddress,
    required this.notes,
    required this.guardians,
    required this.upcoming,
    required this.immunizations,
    required this.growth,
    required this.appointments,
    required this.clinicVisits,
    required this.riskFlags,
  });

  final int id;
  final String fullName;
  final String? sex;
  final String? dateOfBirth;
  final num? ageYears;
  final String? facilityName;
  final String? currentAddress;
  final String? notes;
  final List<Map<String, dynamic>> guardians;
  final List<Map<String, dynamic>> upcoming;
  final List<Map<String, dynamic>> immunizations;
  final List<Map<String, dynamic>> growth;
  final List<Map<String, dynamic>> appointments;
  final List<Map<String, dynamic>> clinicVisits;
  final List<Map<String, dynamic>> riskFlags;

  factory ChildDetail.fromJson(Map<String, dynamic> json) {
    List<Map<String, dynamic>> maps(String key) =>
        (json[key] as List<dynamic>? ?? const [])
            .map((row) => Map<String, dynamic>.from(row as Map))
            .toList();

    return ChildDetail(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      sex: json['sex'] as String?,
      dateOfBirth: json['dateOfBirth']?.toString(),
      ageYears: json['ageYears'] as num?,
      facilityName: json['facilityName'] as String?,
      currentAddress: json['currentAddress'] as String?,
      notes: json['notes'] as String?,
      guardians: maps('guardians'),
      upcoming: maps('upcoming'),
      immunizations: maps('immunizations'),
      growth: maps('growth'),
      appointments: maps('appointments'),
      clinicVisits: maps('clinicVisits'),
      riskFlags: maps('riskFlags'),
    );
  }
}
