class CarePartner {
  CarePartner({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.role,
    this.email,
    this.relationship,
    this.facilityName,
    this.wardName,
    this.languagePref,
    this.isActive,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final String? relationship;
  final String role;
  final String? facilityName;
  final String? wardName;
  final String? languagePref;
  final bool? isActive;

  factory CarePartner.fromJson(Map<String, dynamic> json) {
    return CarePartner(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      relationship: json['relationship'] as String?,
      role: json['role'] as String? ?? '',
      facilityName: json['facilityName'] as String?,
      wardName: json['wardName'] as String?,
      languagePref: json['languagePref']?.toString(),
      isActive: _readBool(json['isActive']),
    );
  }

  static bool? _readBool(dynamic value) {
    if (value == null) return null;
    if (value is bool) return value;
    if (value is num) return value != 0;
    final text = value.toString().toLowerCase().trim();
    if (text == 'true' || text == '1') return true;
    if (text == 'false' || text == '0') return false;
    return null;
  }
}
