class AuthUser {
  AuthUser({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.facilityId,
    required this.facilityName,
    required this.wardIds,
    required this.wardNames,
    required this.languagePref,
    required this.mustChangePassword,
    required this.roles,
    required this.permissions,
    this.avatarUrl,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final int? facilityId;
  final String? facilityName;
  final List<int> wardIds;
  final List<String> wardNames;
  final String languagePref;
  final bool mustChangePassword;
  final List<String> roles;
  final List<String> permissions;
  final String? avatarUrl;

  bool get isMother => roles.contains('mother');
  bool get isCaregiver => roles.contains('caregiver');

  /// Matches the API rule for `/children/mine/:id` edits; the API still
  /// checks that the child is in the caregiver's wards.
  bool get canEditChildRecords =>
      isCaregiver ||
      permissions.contains('user:manage') ||
      permissions.contains('patient:read_facility') ||
      permissions.contains('patient:read_all');
  bool get canCreateEncounter => permissions.contains('encounter:create');
  bool get canReadPatients =>
      permissions.contains('patient:create') ||
      permissions.contains('patient:read_linked') ||
      permissions.contains('user:manage');
  bool get canMessage => permissions.contains('message:use');
  bool get canReportIncident => permissions.contains('incident:create');
  bool get canCreateCareTips =>
      permissions.contains('care_tip:create') ||
      permissions.contains('care_tip:manage') ||
      isCaregiver;
  bool get canViewOutbreaks =>
      permissions.contains('pilot:read') || isMother || isCaregiver;
  bool get canViewChildren =>
      permissions.contains('baby_clinic:read') ||
      permissions.contains('profile:read_own') ||
      isMother ||
      isCaregiver;

  String get roleLabel {
    const labels = {
      'mother': 'Mother',
      'caregiver': 'Caregiver',
      'employee_staff': 'CHW / Staff',
      'nurse_doctor': 'Nurse / Doctor',
      'admin': 'Admin',
    };
    return roles.map((role) => labels[role] ?? role).join(', ');
  }

  String get wardLabel {
    if (wardNames.isNotEmpty) return wardNames.join(', ');
    if (wardIds.isNotEmpty) return '${wardIds.length} ward(s)';
    return '';
  }

  factory AuthUser.fromJson(Map<String, dynamic> json) {
    return AuthUser(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      facilityId: (json['facilityId'] as num?)?.toInt(),
      facilityName: json['facilityName'] as String?,
      wardIds: (json['wardIds'] as List<dynamic>? ?? const [])
          .map((value) => (value as num).toInt())
          .toList(),
      wardNames: (json['wardNames'] as List<dynamic>? ?? const [])
          .map((value) => value.toString())
          .where((value) => value.isNotEmpty)
          .toList(),
      languagePref: json['languagePref'] as String? ?? 'en',
      mustChangePassword: json['mustChangePassword'] as bool? ?? false,
      avatarUrl: json['avatarUrl']?.toString(),
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((value) => value.toString())
          .toList(),
      permissions: (json['permissions'] as List<dynamic>? ?? const [])
          .map((value) => value.toString())
          .toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'fullName': fullName,
        'phone': phone,
        'email': email,
        'facilityId': facilityId,
        'facilityName': facilityName,
        'wardIds': wardIds,
        'wardNames': wardNames,
        'languagePref': languagePref,
        'mustChangePassword': mustChangePassword,
        'avatarUrl': avatarUrl,
        'roles': roles,
        'permissions': permissions,
      };
}
