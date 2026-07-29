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
