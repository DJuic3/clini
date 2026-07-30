class CareIncident {
  CareIncident({
    required this.id,
    required this.category,
    required this.severity,
    required this.status,
    required this.title,
    this.description,
    this.motherUserId,
    this.motherName,
    this.motherPhone,
    this.childName,
    this.facilityName,
    this.caregiverName,
    this.createdByName,
    this.occurredAt,
    this.ambulanceRequestedAt,
    this.responseNotes,
  });

  final int id;
  final String category;
  final String severity;
  final String status;
  final String title;
  final String? description;
  final int? motherUserId;
  final String? motherName;
  final String? motherPhone;
  final String? childName;
  final String? facilityName;
  final String? caregiverName;
  final String? createdByName;
  final String? occurredAt;
  final String? ambulanceRequestedAt;
  final String? responseNotes;

  bool get isSos {
    final titleLower = title.toLowerCase();
    return category == 'assistance_request' &&
        (titleLower.contains('sos') || severity == 'critical');
  }

  String get categoryLabel {
    switch (category) {
      case 'assistance_request':
        return isSos ? 'SOS emergency' : 'Assistance request';
      case 'domestic_abuse':
        return 'Safety report';
      case 'pregnancy_complication':
        return 'Pregnancy complication';
      case 'sickness':
        return 'Sickness';
      case 'child_health':
        return 'Child health';
      default:
        return category.replaceAll('_', ' ');
    }
  }

  String get severityLabel {
    switch (severity) {
      case 'critical':
        return 'Critical';
      case 'high':
        return 'High';
      case 'medium':
        return 'Medium';
      case 'low':
        return 'Low';
      default:
        return severity;
    }
  }

  String get statusLabel {
    switch (status) {
      case 'open':
        return 'Open';
      case 'monitoring':
        return 'Monitoring';
      case 'resolved':
        return 'Resolved';
      case 'closed':
        return 'Closed';
      default:
        return status;
    }
  }

  factory CareIncident.fromJson(Map<String, dynamic> json) {
    String? str(dynamic value) {
      if (value == null) return null;
      final text = value.toString().trim();
      return text.isEmpty ? null : text;
    }

    return CareIncident(
      id: (json['id'] as num?)?.toInt() ?? 0,
      category: str(json['category']) ?? 'other',
      severity: str(json['severity']) ?? 'medium',
      status: str(json['status']) ?? 'open',
      title: str(json['title']) ?? 'Incident',
      description: str(json['description']),
      motherUserId: (json['mother_user_id'] as num?)?.toInt() ??
          (json['motherUserId'] as num?)?.toInt(),
      motherName: str(json['mother_name']) ?? str(json['motherName']),
      motherPhone: str(json['mother_phone']) ?? str(json['motherPhone']),
      childName: str(json['child_name']) ?? str(json['childName']),
      facilityName: str(json['facility_name']) ?? str(json['facilityName']),
      caregiverName: str(json['caregiver_name']) ?? str(json['caregiverName']),
      createdByName: str(json['created_by_name']) ?? str(json['createdByName']),
      occurredAt: str(json['occurred_at']) ?? str(json['occurredAt']),
      ambulanceRequestedAt: str(json['ambulance_requested_at']) ??
          str(json['ambulanceRequestedAt']),
      responseNotes: str(json['response_notes']) ?? str(json['responseNotes']),
    );
  }
}
