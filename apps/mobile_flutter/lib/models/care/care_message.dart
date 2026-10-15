class CareMessage {
  CareMessage({
    required this.id,
    required this.senderName,
    required this.body,
    required this.createdAt,
    required this.mine,
    this.senderUserId,
    this.sentByUserId,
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
  final int? senderUserId;

  /// Set when someone sent the message on behalf of [senderUserId].
  final int? sentByUserId;
  final String messageType;
  final int? durationMs;
  final bool hasMedia;
  final String? mediaMime;
  final String? mediaName;

  bool get isVoice => messageType == 'voice' && hasMedia;
  bool get isImage => messageType == 'image' && hasMedia;
  bool get isFile => messageType == 'file' && hasMedia;

  /// Whether this bubble belongs on the viewer's (right-hand) side.
  ///
  /// A thread has two sides: the mother, and her care team (the caregiver
  /// plus clinic staff replying from the admin site). Clinic replies count
  /// as the care team so a caregiver does not see every message on the left.
  bool isOnViewerSide({required int viewerId, int? motherUserId}) {
    if (mine || (sentByUserId != null && sentByUserId == viewerId)) {
      return true;
    }
    if (motherUserId == null || senderUserId == null || viewerId == 0) {
      return false;
    }
    final viewerIsMother = viewerId == motherUserId;
    final senderIsMother = senderUserId == motherUserId;
    return viewerIsMother == senderIsMother;
  }

  factory CareMessage.fromJson(Map<String, dynamic> json) {
    return CareMessage(
      id: (json['id'] as num).toInt(),
      senderName: json['senderName'] as String? ?? '',
      body: json['body'] as String? ?? '',
      createdAt: json['createdAt']?.toString(),
      mine: json['mine'] as bool? ?? false,
      senderUserId: (json['senderUserId'] as num?)?.toInt(),
      sentByUserId: (json['sentByUserId'] as num?)?.toInt(),
      messageType: json['messageType'] as String? ?? 'text',
      durationMs: (json['durationMs'] as num?)?.toInt(),
      hasMedia: json['hasMedia'] as bool? ?? false,
      mediaMime: json['mediaMime'] as String?,
      mediaName: json['mediaName'] as String?,
    );
  }
}
