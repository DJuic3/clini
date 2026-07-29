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
