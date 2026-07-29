class PatientSummary {
  PatientSummary({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.facilityName,
    required this.wardName,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final String? facilityName;
  final String? wardName;

  factory PatientSummary.fromJson(Map<String, dynamic> json) {
    return PatientSummary(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      facilityName: json['facilityName'] as String?,
      wardName: json['wardName'] as String?,
    );
  }
}
