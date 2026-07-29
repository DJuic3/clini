class RiskResult {
  RiskResult({
    required this.riskLevel,
    required this.score,
    required this.recommendedAction,
    required this.rationale,
    required this.protocolSnippets,
  });

  final String riskLevel;
  final num score;
  final String recommendedAction;
  final String rationale;
  final List<String> protocolSnippets;

  factory RiskResult.fromJson(Map<String, dynamic> json) {
    return RiskResult(
      riskLevel: json['riskLevel'] as String? ?? 'low',
      score: json['score'] as num? ?? 0,
      recommendedAction: json['recommendedAction'] as String? ?? 'home_care',
      rationale: json['rationale'] as String? ?? '',
      protocolSnippets: (json['protocolSnippets'] as List<dynamic>? ?? const [])
          .map((value) => value.toString())
          .toList(),
    );
  }
}
