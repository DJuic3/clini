class ChildScheduleItem {
  ChildScheduleItem({
    required this.id,
    required this.kind,
    required this.childId,
    required this.childName,
    required this.title,
    required this.subtitle,
    required this.status,
    required this.dueAt,
    required this.overdue,
    this.facilityName,
    this.notes,
    this.detailLabel,
    this.guidance,
  });

  final String id;
  final String kind;
  final int childId;
  final String childName;
  final String title;
  final String? subtitle;
  final String status;
  final String dueAt;
  final bool overdue;
  final String? facilityName;
  final String? notes;
  final String? detailLabel;
  final String? guidance;

  factory ChildScheduleItem.fromJson(Map<String, dynamic> json) {
    return ChildScheduleItem(
      id: json['id']?.toString() ?? '',
      kind: json['kind']?.toString() ?? 'appointment',
      childId: (json['childId'] as num?)?.toInt() ?? 0,
      childName: json['childName'] as String? ?? 'Child',
      title: json['title'] as String? ?? 'Visit',
      subtitle: json['subtitle'] as String?,
      status: json['status'] as String? ?? 'scheduled',
      dueAt: json['dueAt']?.toString() ?? '',
      overdue: json['overdue'] == true,
      facilityName: json['facilityName'] as String?,
      notes: json['notes'] as String?,
      detailLabel: json['detailLabel'] as String?,
      guidance: json['guidance'] as String?,
    );
  }

  String get kindLabel {
    switch (kind) {
      case 'immunization':
        return 'Immunization';
      case 'clinic_visit':
        return 'Clinic visit';
      default:
        return 'Appointment';
    }
  }

  String get statusLabel {
    switch (status) {
      case 'missed':
      case 'overdue':
        return 'Overdue';
      case 'scheduled':
        return overdue ? 'Overdue' : 'Scheduled';
      case 'rescheduled':
        return 'Rescheduled';
      case 'completed':
        return 'Completed';
      default:
        return status.isEmpty ? 'Scheduled' : status;
    }
  }

  String get dueLabel {
    final parsed = DateTime.tryParse(dueAt);
    if (parsed == null) {
      final raw = dueAt.split('T').first;
      return raw.isEmpty ? 'Date TBD' : raw;
    }
    final local = parsed.toLocal();
    final dd = local.day.toString().padLeft(2, '0');
    final mo = local.month.toString().padLeft(2, '0');
    return '$dd/$mo/${local.year}';
  }

  String get defaultGuidance {
    if ((guidance ?? '').trim().isNotEmpty) return guidance!.trim();
    if (kind == 'immunization') {
      return overdue
          ? 'This vaccine is overdue. Take your child to the clinic soon and bring the child health card.'
          : 'Bring your child health card on the due date.';
    }
    return overdue
        ? 'This visit is overdue. Please go to the clinic soon.'
        : 'Bring your child health card and arrive a little early if you can.';
  }
}
