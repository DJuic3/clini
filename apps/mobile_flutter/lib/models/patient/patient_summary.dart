class PatientSummary {
  PatientSummary({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.facilityName,
    required this.wardName,
    this.languagePref,
    this.isActive,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final String? facilityName;
  final String? wardName;
  final String? languagePref;
  final bool? isActive;

  factory PatientSummary.fromJson(Map<String, dynamic> json) {
    return PatientSummary(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      facilityName: json['facilityName'] as String?,
      wardName: json['wardName'] as String?,
      languagePref: json['languagePref'] as String?,
      isActive: json['isActive'] as bool?,
    );
  }
}

class PatientChildSummary {
  PatientChildSummary({
    required this.id,
    required this.displayName,
    this.sex,
    this.dateOfBirth,
    this.activeRiskFlags,
    this.riskLevel,
  });

  final String id;
  final String displayName;
  final String? sex;
  final String? dateOfBirth;
  final String? activeRiskFlags;
  final String? riskLevel;

  factory PatientChildSummary.fromJson(Map<String, dynamic> json) {
    return PatientChildSummary(
      id: json['id']?.toString() ?? '',
      displayName: json['displayName'] as String? ??
          json['fullName'] as String? ??
          'Child',
      sex: json['sex'] as String?,
      dateOfBirth: json['dateOfBirth']?.toString(),
      activeRiskFlags: json['activeRiskFlags'] as String?,
      riskLevel: json['riskLevel'] as String?,
    );
  }

  int? get profileId {
    if (id.startsWith('profile-')) {
      return int.tryParse(id.substring('profile-'.length));
    }
    return int.tryParse(id);
  }
}

class PatientHealthRecord {
  PatientHealthRecord({
    required this.id,
    required this.encounterType,
    required this.status,
    this.symptomSummary,
    this.riskLevel,
    this.recommendedAction,
    this.startedAt,
  });

  final int id;
  final String encounterType;
  final String status;
  final String? symptomSummary;
  final String? riskLevel;
  final String? recommendedAction;
  final String? startedAt;

  factory PatientHealthRecord.fromJson(Map<String, dynamic> json) {
    return PatientHealthRecord(
      id: (json['id'] as num?)?.toInt() ?? 0,
      encounterType: json['encounterType'] as String? ?? 'general',
      status: json['status'] as String? ?? '',
      symptomSummary: json['symptomSummary'] as String?,
      riskLevel: json['riskLevel'] as String?,
      recommendedAction: json['recommendedAction'] as String?,
      startedAt: json['startedAt']?.toString(),
    );
  }
}

class PatientHealthSummary {
  PatientHealthSummary({
    required this.healthRecords,
    required this.children,
  });

  final List<PatientHealthRecord> healthRecords;
  final List<PatientChildSummary> children;

  factory PatientHealthSummary.fromJson(Map<String, dynamic> json) {
    return PatientHealthSummary(
      healthRecords: (json['healthRecords'] as List<dynamic>? ?? const [])
          .map((row) => PatientHealthRecord.fromJson(row as Map<String, dynamic>))
          .toList(),
      children: (json['children'] as List<dynamic>? ?? const [])
          .map((row) => PatientChildSummary.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}
