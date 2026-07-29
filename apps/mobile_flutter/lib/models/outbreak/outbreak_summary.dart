class OutbreakSignal {
  OutbreakSignal({
    required this.id,
    required this.diseaseName,
    required this.diseaseCode,
    required this.category,
    required this.level,
    required this.recentCases7d,
    required this.recentChildren7d,
    required this.recentCases3d,
    required this.baselineWeekly,
    required this.plainReason,
    required this.advice,
    this.diseaseId,
    this.facilityName,
    this.wardName,
    this.ratio,
  });

  final String id;
  final int? diseaseId;
  final String diseaseName;
  final String diseaseCode;
  final String category;
  final String level;
  final String? facilityName;
  final String? wardName;
  final int recentCases7d;
  final int recentChildren7d;
  final int recentCases3d;
  final num baselineWeekly;
  final num? ratio;
  final String plainReason;
  final String advice;

  bool get isWarning => level != 'normal';

  String get levelLabel {
    switch (level) {
      case 'critical':
        return 'Urgent';
      case 'alert':
        return 'Rising';
      case 'watch':
        return 'Watch';
      default:
        return 'Usual';
    }
  }

  String get locationLabel {
    final parts = <String>[
      if (facilityName != null && facilityName!.trim().isNotEmpty)
        facilityName!.trim(),
      if (wardName != null && wardName!.trim().isNotEmpty) wardName!.trim(),
    ];
    return parts.isEmpty ? 'All areas' : parts.join(' · ');
  }

  factory OutbreakSignal.fromJson(Map<String, dynamic> json) {
    return OutbreakSignal(
      id: json['id']?.toString() ?? '',
      diseaseId: (json['diseaseId'] as num?)?.toInt(),
      diseaseName: json['diseaseName'] as String? ?? 'Disease',
      diseaseCode: json['diseaseCode'] as String? ?? '',
      category: json['category'] as String? ?? '',
      level: json['level'] as String? ?? 'normal',
      facilityName: json['facilityName'] as String?,
      wardName: json['wardName'] as String?,
      recentCases7d: (json['recentCases7d'] as num?)?.toInt() ?? 0,
      recentChildren7d: (json['recentChildren7d'] as num?)?.toInt() ?? 0,
      recentCases3d: (json['recentCases3d'] as num?)?.toInt() ?? 0,
      baselineWeekly: json['baselineWeekly'] as num? ?? 0,
      ratio: json['ratio'] as num?,
      plainReason: json['plainReason'] as String? ?? '',
      advice: json['advice'] as String? ?? '',
    );
  }
}

class OutbreakSummary {
  OutbreakSummary({
    required this.generatedAt,
    required this.modelName,
    required this.modelVersion,
    required this.modelExplanation,
    required this.assessmentsInWindow,
    required this.clustersWatched,
    required this.watch,
    required this.alert,
    required this.critical,
    required this.signals,
    required this.alerts,
    this.scopeLabel,
    this.scopeLevel,
  });

  final String? generatedAt;
  final String modelName;
  final String modelVersion;
  final String modelExplanation;
  final int assessmentsInWindow;
  final int clustersWatched;
  final int watch;
  final int alert;
  final int critical;
  final List<OutbreakSignal> signals;
  final List<OutbreakSignal> alerts;
  final String? scopeLabel;
  final String? scopeLevel;

  int get warningCount => critical + alert + watch;

  factory OutbreakSummary.fromJson(Map<String, dynamic> json) {
    final model = json['model'] as Map<String, dynamic>? ?? const {};
    final totals = json['totals'] as Map<String, dynamic>? ?? const {};
    final scope = json['scope'] as Map<String, dynamic>? ?? const {};
    return OutbreakSummary(
      generatedAt: json['generatedAt']?.toString(),
      modelName: model['name'] as String? ?? 'outbreak',
      modelVersion: model['versionLabel'] as String? ?? '',
      modelExplanation: model['explanation'] as String? ?? '',
      assessmentsInWindow: (totals['assessmentsInWindow'] as num?)?.toInt() ?? 0,
      clustersWatched: (totals['clustersWatched'] as num?)?.toInt() ?? 0,
      watch: (totals['watch'] as num?)?.toInt() ?? 0,
      alert: (totals['alert'] as num?)?.toInt() ?? 0,
      critical: (totals['critical'] as num?)?.toInt() ?? 0,
      signals: (json['signals'] as List<dynamic>? ?? const [])
          .map((row) => OutbreakSignal.fromJson(Map<String, dynamic>.from(row as Map)))
          .toList(),
      alerts: (json['alerts'] as List<dynamic>? ?? const [])
          .map((row) => OutbreakSignal.fromJson(Map<String, dynamic>.from(row as Map)))
          .toList(),
      scopeLabel: scope['label']?.toString(),
      scopeLevel: scope['level']?.toString(),
    );
  }
}
