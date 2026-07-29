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
