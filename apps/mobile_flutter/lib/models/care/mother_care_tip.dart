class MotherCareTip {
  MotherCareTip({
    required this.id,
    required this.title,
    required this.summary,
    required this.body,
    required this.category,
    required this.audience,
    required this.imageUrl,
    required this.publishedAt,
  });

  final int id;
  final String title;
  final String? summary;
  final String body;
  final String category;
  final String audience;
  final String? imageUrl;
  final String? publishedAt;

  factory MotherCareTip.fromJson(Map<String, dynamic> json) {
    return MotherCareTip(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String? ?? '',
      summary: json['summary'] as String?,
      body: json['body'] as String? ?? '',
      category: json['category'] as String? ?? 'other',
      audience: json['audience'] as String? ?? 'mother',
      imageUrl: json['imageUrl'] as String?,
      publishedAt: json['publishedAt']?.toString(),
    );
  }
}
