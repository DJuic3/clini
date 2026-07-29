class Campaign {
  Campaign({
    required this.id,
    required this.title,
    required this.summary,
    required this.category,
    required this.imageUrl,
    required this.location,
    required this.linkUrl,
    required this.ctaLabel,
    required this.startsAt,
    required this.endsAt,
  });

  final int id;
  final String title;
  final String? summary;
  final String category;
  final String? imageUrl;
  final String? location;
  final String? linkUrl;
  final String? ctaLabel;
  final String? startsAt;
  final String? endsAt;

  factory Campaign.fromJson(Map<String, dynamic> json) {
    return Campaign(
      id: (json['id'] as num).toInt(),
      title: json['title'] as String? ?? '',
      summary: json['summary'] as String?,
      category: json['category'] as String? ?? 'other',
      imageUrl: json['imageUrl'] as String?,
      location: json['location'] as String?,
      linkUrl: json['linkUrl'] as String?,
      ctaLabel: json['ctaLabel'] as String?,
      startsAt: json['startsAt']?.toString(),
      endsAt: json['endsAt']?.toString(),
    );
  }
}
