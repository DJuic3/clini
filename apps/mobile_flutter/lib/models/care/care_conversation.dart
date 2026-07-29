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
