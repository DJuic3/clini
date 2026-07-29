class EncounterSummary {
  EncounterSummary({
    required this.id,
    required this.encounterType,
    required this.patientName,
    required this.riskLevel,
    required this.startedAt,
  });

  final int id;
  final String encounterType;
  final String patientName;
  final String? riskLevel;
  final String? startedAt;

  factory EncounterSummary.fromJson(Map<String, dynamic> json) {
    return EncounterSummary(
      id: (json['id'] as num).toInt(),
      encounterType:
          (json['encounterType'] ?? json['encounter_type'] ?? 'general')
              .toString(),
      patientName:
          (json['patientName'] ?? json['patient_name'] ?? 'You').toString(),
      riskLevel: (json['riskLevel'] ?? json['risk_level'])?.toString(),
      startedAt: (json['startedAt'] ?? json['started_at'])?.toString(),
    );
  }
}
