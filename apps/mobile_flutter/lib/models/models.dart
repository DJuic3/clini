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

  bool get isMother => roles.contains('mother');
  bool get isCaregiver => roles.contains('caregiver');
  bool get canCreateEncounter => permissions.contains('encounter:create');
  bool get canReadPatients =>
      permissions.contains('patient:create') ||
      permissions.contains('patient:read_linked') ||
      permissions.contains('user:manage');
  bool get canMessage => permissions.contains('message:use');
  bool get canReportIncident => permissions.contains('incident:create');
  bool get canViewChildren =>
      permissions.contains('baby_clinic:read') ||
      permissions.contains('profile:read_own') ||
      isMother;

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
        'roles': roles,
        'permissions': permissions,
      };
}

class LoginResponse {
  LoginResponse({required this.token, required this.user});

  final String token;
  final AuthUser user;

  factory LoginResponse.fromJson(Map<String, dynamic> json) {
    return LoginResponse(
      token: json['token'] as String,
      user: AuthUser.fromJson(json['user'] as Map<String, dynamic>),
    );
  }
}

class RiskResult {
  RiskResult({
    required this.riskLevel,
    required this.score,
    required this.recommendedAction,
    required this.rationale,
    required this.protocolSnippets,
  });

  final String riskLevel;
  final num score;
  final String recommendedAction;
  final String rationale;
  final List<String> protocolSnippets;

  factory RiskResult.fromJson(Map<String, dynamic> json) {
    return RiskResult(
      riskLevel: json['riskLevel'] as String? ?? 'low',
      score: json['score'] as num? ?? 0,
      recommendedAction: json['recommendedAction'] as String? ?? 'home_care',
      rationale: json['rationale'] as String? ?? '',
      protocolSnippets: (json['protocolSnippets'] as List<dynamic>? ?? const [])
          .map((value) => value.toString())
          .toList(),
    );
  }
}

class TriageResult {
  TriageResult({
    required this.encounterId,
    required this.referralId,
    required this.risk,
  });

  final int encounterId;
  final int? referralId;
  final RiskResult risk;

  factory TriageResult.fromJson(Map<String, dynamic> json) {
    return TriageResult(
      encounterId: (json['encounterId'] as num).toInt(),
      referralId: (json['referralId'] as num?)?.toInt(),
      risk: RiskResult.fromJson(json['risk'] as Map<String, dynamic>),
    );
  }
}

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

class ChildSummary {
  ChildSummary({
    required this.id,
    required this.fullName,
    required this.sex,
    required this.dateOfBirth,
    required this.ageYears,
    required this.facilityName,
    required this.activeRiskFlags,
  });

  final int id;
  final String fullName;
  final String? sex;
  final String? dateOfBirth;
  final num? ageYears;
  final String? facilityName;
  final String? activeRiskFlags;

  factory ChildSummary.fromJson(Map<String, dynamic> json) {
    return ChildSummary(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      sex: json['sex'] as String?,
      dateOfBirth: json['dateOfBirth']?.toString(),
      ageYears: json['ageYears'] as num?,
      facilityName: json['facilityName'] as String?,
      activeRiskFlags: json['activeRiskFlags'] as String?,
    );
  }
}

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
    required this.immunizations,
    required this.growth,
    required this.appointments,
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
  final List<Map<String, dynamic>> immunizations;
  final List<Map<String, dynamic>> growth;
  final List<Map<String, dynamic>> appointments;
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
      immunizations: maps('immunizations'),
      growth: maps('growth'),
      appointments: maps('appointments'),
      riskFlags: maps('riskFlags'),
    );
  }
}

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
          (json['encounterType'] ?? json['encounter_type'] ?? 'general').toString(),
      patientName:
          (json['patientName'] ?? json['patient_name'] ?? 'You').toString(),
      riskLevel: (json['riskLevel'] ?? json['risk_level'])?.toString(),
      startedAt: (json['startedAt'] ?? json['started_at'])?.toString(),
    );
  }
}

class CarePartner {
  CarePartner({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.role,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String role;

  factory CarePartner.fromJson(Map<String, dynamic> json) {
    return CarePartner(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      role: json['role'] as String? ?? '',
    );
  }
}

class CareConversation {
  CareConversation({
    required this.id,
    required this.partnerName,
    required this.lastBody,
    required this.lastMessageAt,
  });

  final int id;
  final String partnerName;
  final String? lastBody;
  final String? lastMessageAt;

  factory CareConversation.fromJson(Map<String, dynamic> json) {
    return CareConversation(
      id: (json['id'] as num).toInt(),
      partnerName: json['partnerName'] as String? ?? 'Care partner',
      lastBody: json['lastBody'] as String?,
      lastMessageAt: json['lastMessageAt']?.toString(),
    );
  }
}

class CareMessage {
  CareMessage({
    required this.id,
    required this.senderName,
    required this.body,
    required this.createdAt,
    required this.mine,
    this.messageType = 'text',
    this.durationMs,
    this.hasMedia = false,
    this.mediaMime,
    this.mediaName,
  });

  final int id;
  final String senderName;
  final String body;
  final String? createdAt;
  final bool mine;
  final String messageType;
  final int? durationMs;
  final bool hasMedia;
  final String? mediaMime;
  final String? mediaName;

  bool get isVoice => messageType == 'voice' && hasMedia;
  bool get isImage => messageType == 'image' && hasMedia;
  bool get isFile => messageType == 'file' && hasMedia;

  factory CareMessage.fromJson(Map<String, dynamic> json) {
    return CareMessage(
      id: (json['id'] as num).toInt(),
      senderName: json['senderName'] as String? ?? '',
      body: json['body'] as String? ?? '',
      createdAt: json['createdAt']?.toString(),
      mine: json['mine'] as bool? ?? false,
      messageType: json['messageType'] as String? ?? 'text',
      durationMs: (json['durationMs'] as num?)?.toInt(),
      hasMedia: json['hasMedia'] as bool? ?? false,
      mediaMime: json['mediaMime'] as String?,
      mediaName: json['mediaName'] as String?,
    );
  }
}

class AppNotification {
  AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.message,
    required this.severity,
    required this.readAt,
    required this.createdAt,
    this.resourceType,
    this.resourceId,
  });

  final String id;
  final String type;
  final String title;
  final String? message;
  final String severity;
  final String? readAt;
  final String? createdAt;
  final String? resourceType;
  final int? resourceId;

  bool get isUnread => readAt == null || readAt!.isEmpty;

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: json['id']?.toString() ?? '',
      type: json['type']?.toString() ?? '',
      title: json['title']?.toString() ?? 'Notification',
      message: json['message']?.toString(),
      severity: json['severity']?.toString() ?? 'info',
      readAt: json['readAt']?.toString(),
      createdAt: json['createdAt']?.toString(),
      resourceType: json['resourceType']?.toString(),
      resourceId: json['resourceId'] == null
          ? null
          : (json['resourceId'] as num?)?.toInt(),
    );
  }
}

class AdBanner {
  AdBanner({
    required this.id,
    required this.title,
    required this.body,
    required this.imageUrl,
    required this.linkUrl,
    required this.ctaLabel,
  });

  final int id;
  final String title;
  final String? body;
  final String? imageUrl;
  final String? linkUrl;
  final String? ctaLabel;

  factory AdBanner.fromJson(Map<String, dynamic> json) {
    return AdBanner(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String? ?? '',
      body: json['body'] as String?,
      imageUrl: json['imageUrl'] as String?,
      linkUrl: json['linkUrl'] as String?,
      ctaLabel: json['ctaLabel'] as String?,
    );
  }
}

class Campaign {
  Campaign({
    required this.id,
    required this.title,
    required this.summary,
    required this.category,
    required this.imageUrl,
    required this.location,
    required this.linkUrl,
    required this.ctaLabel,
    required this.startsAt,
    required this.endsAt,
  });

  final int id;
  final String title;
  final String? summary;
  final String category;
  final String? imageUrl;
  final String? location;
  final String? linkUrl;
  final String? ctaLabel;
  final String? startsAt;
  final String? endsAt;

  factory Campaign.fromJson(Map<String, dynamic> json) {
    return Campaign(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String? ?? '',
      summary: json['summary'] as String?,
      category: json['category'] as String? ?? 'other',
      imageUrl: json['imageUrl'] as String?,
      location: json['location'] as String?,
      linkUrl: json['linkUrl'] as String?,
      ctaLabel: json['ctaLabel'] as String?,
      startsAt: json['startsAt']?.toString(),
      endsAt: json['endsAt']?.toString(),
    );
  }
}

class WardMember {
  WardMember({
    required this.id,
    required this.fullName,
    required this.phone,
    required this.email,
    required this.roleLabel,
  });

  final int id;
  final String fullName;
  final String? phone;
  final String? email;
  final String roleLabel;

  factory WardMember.fromJson(Map<String, dynamic> json) {
    return WardMember(
      id: (json['id'] as num).toInt(),
      fullName: json['fullName'] as String? ?? '',
      phone: json['phone'] as String?,
      email: json['email'] as String?,
      roleLabel: json['roleLabel'] as String? ?? 'Member',
    );
  }
}

class WardActivity {
  WardActivity({
    required this.id,
    required this.type,
    required this.title,
    required this.summary,
    required this.category,
    required this.location,
    required this.startsAt,
    required this.linkUrl,
    required this.severity,
    required this.status,
    required this.createdAt,
  });

  final String id;
  final String type;
  final String title;
  final String? summary;
  final String? category;
  final String? location;
  final String? startsAt;
  final String? linkUrl;
  final String? severity;
  final String? status;
  final String? createdAt;

  factory WardActivity.fromJson(Map<String, dynamic> json) {
    return WardActivity(
      id: json['id']?.toString() ?? '',
      type: json['type']?.toString() ?? 'activity',
      title: json['title'] as String? ?? '',
      summary: json['summary'] as String?,
      category: json['category']?.toString(),
      location: json['location'] as String?,
      startsAt: json['startsAt']?.toString(),
      linkUrl: json['linkUrl'] as String?,
      severity: json['severity']?.toString(),
      status: json['status']?.toString(),
      createdAt: json['createdAt']?.toString(),
    );
  }
}

class WardOverview {
  WardOverview({
    required this.id,
    required this.name,
    required this.code,
    required this.description,
    required this.facilityName,
    required this.caregivers,
    required this.staff,
    required this.mothers,
    required this.activities,
  });

  final int id;
  final String name;
  final String? code;
  final String? description;
  final String? facilityName;
  final List<WardMember> caregivers;
  final List<WardMember> staff;
  final List<WardMember> mothers;
  final List<WardActivity> activities;

  factory WardOverview.fromJson(Map<String, dynamic> json) {
    final ward = json['ward'] as Map<String, dynamic>? ?? const {};
    return WardOverview(
      id: (ward['id'] as num?)?.toInt() ?? 0,
      name: ward['name'] as String? ?? 'Ward',
      code: ward['code'] as String?,
      description: ward['description'] as String?,
      facilityName: ward['facilityName'] as String?,
      caregivers: (json['caregivers'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      staff: (json['staff'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      mothers: (json['mothers'] as List<dynamic>? ?? const [])
          .map((row) => WardMember.fromJson(row as Map<String, dynamic>))
          .toList(),
      activities: (json['activities'] as List<dynamic>? ?? const [])
          .map((row) => WardActivity.fromJson(row as Map<String, dynamic>))
          .toList(),
    );
  }
}
