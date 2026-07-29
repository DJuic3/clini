class PlaygroundSource {
  PlaygroundSource({
    required this.title,
    required this.url,
    required this.snippet,
  });

  final String title;
  final String url;
  final String snippet;

  factory PlaygroundSource.fromJson(Map<String, dynamic> json) {
    return PlaygroundSource(
      title: json['title']?.toString() ?? 'Source',
      url: json['url']?.toString() ?? '',
      snippet: json['snippet']?.toString() ?? '',
    );
  }
}

class PlaygroundSection {
  PlaygroundSection({
    required this.key,
    required this.title,
    required this.body,
  });

  final String key;
  final String title;
  final String body;

  factory PlaygroundSection.fromJson(Map<String, dynamic> json) {
    return PlaygroundSection(
      key: json['key']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      body: json['body']?.toString() ?? '',
    );
  }
}

class PlaygroundSearchResult {
  PlaygroundSearchResult({
    required this.query,
    required this.answer,
    required this.sections,
    required this.sources,
    required this.provider,
  });

  final String query;
  final String answer;
  final List<PlaygroundSection> sections;
  final List<PlaygroundSource> sources;
  final String provider;

  factory PlaygroundSearchResult.fromJson(Map<String, dynamic> json) {
    return PlaygroundSearchResult(
      query: json['query']?.toString() ?? '',
      answer: json['answer']?.toString() ?? '',
      provider: json['provider']?.toString() ?? '',
      sections: (json['sections'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((row) => PlaygroundSection.fromJson(
                Map<String, dynamic>.from(row),
              ))
          .where((section) => section.body.trim().isNotEmpty)
          .toList(),
      sources: (json['sources'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((row) => PlaygroundSource.fromJson(
                Map<String, dynamic>.from(row),
              ))
          .toList(),
    );
  }
}
