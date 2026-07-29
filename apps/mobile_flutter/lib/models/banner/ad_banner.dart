class AdBanner {
  AdBanner({
    required this.id,
    required this.title,
    required this.body,
    required this.imageUrl,
    required this.linkUrl,
    required this.ctaLabel,
  });

  final int id;
  final String title;
  final String? body;
  final String? imageUrl;
  final String? linkUrl;
  final String? ctaLabel;

  factory AdBanner.fromJson(Map<String, dynamic> json) {
    return AdBanner(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String? ?? '',
      body: json['body'] as String?,
      imageUrl: json['imageUrl'] as String?,
      linkUrl: json['linkUrl'] as String?,
      ctaLabel: json['ctaLabel'] as String?,
    );
  }
}
