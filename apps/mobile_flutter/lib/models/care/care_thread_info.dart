class CareThreadInfo {
  CareThreadInfo({
    required this.id,
    required this.partnerUserId,
    required this.partnerName,
    required this.partnerRole,
    this.partnerPhone,
    this.partnerEmail,
    this.partnerFacilityName,
    this.partnerWardName,
    this.partnerLanguagePref,
    this.partnerIsActive,
    this.motherUserId,
    this.caregiverUserId,
    this.motherName,
    this.caregiverName,
    this.motherPhone,
    this.motherEmail,
    this.motherFacilityName,
    this.motherWardName,
    this.motherLanguagePref,
    this.motherIsActive,
    this.caregiverPhone,
    this.caregiverEmail,
    this.caregiverFacilityName,
    this.caregiverWardName,
    this.caregiverLanguagePref,
    this.caregiverIsActive,
  });

  final int id;
  final int partnerUserId;
  final String partnerName;
  final String partnerRole;
  final String? partnerPhone;
  final String? partnerEmail;
  final String? partnerFacilityName;
  final String? partnerWardName;
  final String? partnerLanguagePref;
  final bool? partnerIsActive;
  final int? motherUserId;
  final int? caregiverUserId;
  final String? motherName;
  final String? caregiverName;
  final String? motherPhone;
  final String? motherEmail;
  final String? motherFacilityName;
  final String? motherWardName;
  final String? motherLanguagePref;
  final bool? motherIsActive;
  final String? caregiverPhone;
  final String? caregiverEmail;
  final String? caregiverFacilityName;
  final String? caregiverWardName;
  final String? caregiverLanguagePref;
  final bool? caregiverIsActive;

  bool get hasContactDetails {
    final phone = partnerPhone?.trim() ?? '';
    final email = partnerEmail?.trim() ?? '';
    return phone.isNotEmpty || email.isNotEmpty;
  }

  String get roleLabel {
    switch (partnerRole) {
      case 'mother':
        return 'Mother';
      case 'caregiver':
        return 'Caregiver';
      default:
        return partnerRole.isEmpty
            ? 'Care partner'
            : '${partnerRole[0].toUpperCase()}${partnerRole.substring(1)}';
    }
  }

  String get statusLabel {
    if (partnerIsActive == null) return 'Unknown';
    return partnerIsActive! ? 'Active' : 'Inactive';
  }

  String get languageLabel {
    switch ((partnerLanguagePref ?? '').toLowerCase().trim()) {
      case 'en':
      case 'english':
        return 'English';
      case 'sn':
      case 'shona':
        return 'Shona';
      case 'nd':
      case 'ndebele':
        return 'Ndebele';
      case '':
        return 'Not set';
      default:
        return partnerLanguagePref!.trim();
    }
  }

  CareThreadInfo forViewer(int currentUserId) {
    final motherId = motherUserId;
    final caregiverId = caregiverUserId;
    final iAmCaregiver = currentUserId > 0 && caregiverId == currentUserId;

    late int resolvedId;
    late String resolvedName;
    late String resolvedRole;
    String? phone;
    String? email;
    String? facility;
    String? ward;
    String? language;
    bool? active;

    if (iAmCaregiver) {
      resolvedId = partnerUserId > 0 ? partnerUserId : (motherId ?? 0);
      resolvedName = _firstNonEmpty([partnerName, motherName]) ?? 'Care partner';
      resolvedRole = partnerRole.isNotEmpty ? partnerRole : 'mother';
      phone = _prefer(partnerPhone, motherPhone);
      email = _prefer(partnerEmail, motherEmail);
      facility = _prefer(partnerFacilityName, motherFacilityName);
      ward = _prefer(partnerWardName, motherWardName);
      language = _prefer(partnerLanguagePref, motherLanguagePref);
      active = partnerIsActive ?? motherIsActive;
    } else {
      resolvedId = partnerUserId > 0 ? partnerUserId : (caregiverId ?? 0);
      resolvedName =
          _firstNonEmpty([partnerName, caregiverName]) ?? 'Care partner';
      resolvedRole = partnerRole.isNotEmpty ? partnerRole : 'caregiver';
      phone = _prefer(partnerPhone, caregiverPhone);
      email = _prefer(partnerEmail, caregiverEmail);
      facility = _prefer(partnerFacilityName, caregiverFacilityName);
      ward = _prefer(partnerWardName, caregiverWardName);
      language = _prefer(partnerLanguagePref, caregiverLanguagePref);
      active = partnerIsActive ?? caregiverIsActive;
    }

    return CareThreadInfo(
      id: id,
      partnerUserId: resolvedId,
      partnerName: resolvedName,
      partnerRole: resolvedRole,
      partnerPhone: phone,
      partnerEmail: email,
      partnerFacilityName: facility,
      partnerWardName: ward,
      partnerLanguagePref: language,
      partnerIsActive: active,
      motherUserId: motherUserId,
      caregiverUserId: caregiverUserId,
      motherName: motherName,
      caregiverName: caregiverName,
      motherPhone: motherPhone,
      motherEmail: motherEmail,
      motherFacilityName: motherFacilityName,
      motherWardName: motherWardName,
      motherLanguagePref: motherLanguagePref,
      motherIsActive: motherIsActive,
      caregiverPhone: caregiverPhone,
      caregiverEmail: caregiverEmail,
      caregiverFacilityName: caregiverFacilityName,
      caregiverWardName: caregiverWardName,
      caregiverLanguagePref: caregiverLanguagePref,
      caregiverIsActive: caregiverIsActive,
    );
  }

  CareThreadInfo withPartnerDetails({
    String? phone,
    String? email,
    String? role,
    int? userId,
    String? name,
    String? facilityName,
    String? wardName,
    String? languagePref,
    bool? isActive,
  }) {
    return CareThreadInfo(
      id: id,
      partnerUserId: userId ?? partnerUserId,
      partnerName:
          (name != null && name.trim().isNotEmpty) ? name.trim() : partnerName,
      partnerRole: (role != null && role.isNotEmpty) ? role : partnerRole,
      partnerPhone: _prefer(phone, partnerPhone),
      partnerEmail: _prefer(email, partnerEmail),
      partnerFacilityName: _prefer(facilityName, partnerFacilityName),
      partnerWardName: _prefer(wardName, partnerWardName),
      partnerLanguagePref: _prefer(languagePref, partnerLanguagePref),
      // Prefer an explicit value from partners over an unknown (null) status.
      partnerIsActive: isActive ?? partnerIsActive,
      motherUserId: motherUserId,
      caregiverUserId: caregiverUserId,
      motherName: motherName,
      caregiverName: caregiverName,
      motherPhone: motherPhone,
      motherEmail: motherEmail,
      motherFacilityName: motherFacilityName,
      motherWardName: motherWardName,
      motherLanguagePref: motherLanguagePref,
      motherIsActive: motherIsActive,
      caregiverPhone: caregiverPhone,
      caregiverEmail: caregiverEmail,
      caregiverFacilityName: caregiverFacilityName,
      caregiverWardName: caregiverWardName,
      caregiverLanguagePref: caregiverLanguagePref,
      caregiverIsActive: caregiverIsActive,
    );
  }

  static String? _prefer(String? primary, String? fallback) {
    final a = primary?.trim();
    if (a != null && a.isNotEmpty) return a;
    final b = fallback?.trim();
    if (b != null && b.isNotEmpty) return b;
    return null;
  }

  static String? _firstNonEmpty(List<String?> values) {
    for (final value in values) {
      final text = value?.trim();
      if (text != null && text.isNotEmpty && text != 'Care partner') {
        return text;
      }
    }
    for (final value in values) {
      final text = value?.trim();
      if (text != null && text.isNotEmpty) return text;
    }
    return null;
  }

  static String? _str(dynamic value) {
    if (value == null) return null;
    final text = value.toString().trim();
    return text.isEmpty ? null : text;
  }

  static bool? _bool(dynamic value) {
    if (value == null) return null;
    if (value is bool) return value;
    if (value is num) return value != 0;
    final text = value.toString().toLowerCase();
    if (text == 'true' || text == '1') return true;
    if (text == 'false' || text == '0') return false;
    return null;
  }

  factory CareThreadInfo.fromJson(Map<String, dynamic> json) {
    return CareThreadInfo(
      id: (json['id'] as num?)?.toInt() ?? 0,
      partnerUserId: (json['partnerUserId'] as num?)?.toInt() ?? 0,
      partnerName: _str(json['partnerName']) ?? 'Care partner',
      partnerRole: _str(json['partnerRole']) ?? '',
      partnerPhone: _str(json['partnerPhone']),
      partnerEmail: _str(json['partnerEmail']),
      partnerFacilityName: _str(json['partnerFacilityName']),
      partnerWardName: _str(json['partnerWardName']),
      partnerLanguagePref: _str(json['partnerLanguagePref']),
      partnerIsActive: _bool(json['partnerIsActive']),
      motherUserId: (json['motherUserId'] as num?)?.toInt(),
      caregiverUserId: (json['caregiverUserId'] as num?)?.toInt(),
      motherName: _str(json['motherName']),
      caregiverName: _str(json['caregiverName']),
      motherPhone: _str(json['motherPhone']),
      motherEmail: _str(json['motherEmail']),
      motherFacilityName: _str(json['motherFacilityName']),
      motherWardName: _str(json['motherWardName']),
      motherLanguagePref: _str(json['motherLanguagePref']),
      motherIsActive: _bool(json['motherIsActive']),
      caregiverPhone: _str(json['caregiverPhone']),
      caregiverEmail: _str(json['caregiverEmail']),
      caregiverFacilityName: _str(json['caregiverFacilityName']),
      caregiverWardName: _str(json['caregiverWardName']),
      caregiverLanguagePref: _str(json['caregiverLanguagePref']),
      caregiverIsActive: _bool(json['caregiverIsActive']),
    );
  }
}
