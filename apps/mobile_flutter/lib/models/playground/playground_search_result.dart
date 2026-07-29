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

class PlaygroundSearchResult {
  PlaygroundSearchResult({
    required this.query,
    required this.answer,
    required this.sources,
    required this.provider,
  });

  final String query;
  final String answer;
  final List<PlaygroundSource> sources;
  final String provider;

  factory PlaygroundSearchResult.fromJson(Map<String, dynamic> json) {
    return PlaygroundSearchResult(
      query: json['query']?.toString() ?? '',
      answer: json['answer']?.toString() ?? '',
      provider: json['provider']?.toString() ?? '',
      sources: (json['sources'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((row) => PlaygroundSource.fromJson(
                Map<String, dynamic>.from(row),
              ))
          .toList(),
    );
  }
}
