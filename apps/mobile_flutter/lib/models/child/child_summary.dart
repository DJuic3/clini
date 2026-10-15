class ChildSummary {
  ChildSummary({
    required this.id,
    required this.fullName,
    required this.sex,
    required this.dateOfBirth,
    required this.ageYears,
    required this.facilityName,
    this.wardName,
    required this.activeRiskFlags,
    this.guardianNames,
    this.systemChildId,
  });

  final int id;
  final String fullName;
  final String? sex;
  final String? dateOfBirth;
  final num? ageYears;
  final String? facilityName;
  final String? wardName;
  final String? activeRiskFlags;
  final String? guardianNames;
  final String? systemChildId;

  bool get hasRiskFlags =>
      activeRiskFlags != null && activeRiskFlags!.trim().isNotEmpty;

  factory ChildSummary.fromJson(Map<String, dynamic> json) {
    return ChildSummary(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      sex: json['sex'] as String?,
      dateOfBirth: json['dateOfBirth']?.toString(),
      ageYears: json['ageYears'] as num?,
      facilityName: json['facilityName'] as String?,
      wardName: json['wardName'] as String?,
      activeRiskFlags: json['activeRiskFlags'] as String?,
      guardianNames: json['guardianNames'] as String?,
      systemChildId: json['systemChildId']?.toString(),
    );
  }
}
