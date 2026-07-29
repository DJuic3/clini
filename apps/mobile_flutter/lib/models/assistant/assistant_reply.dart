class AssistantReply {
  AssistantReply({
    required this.question,
    required this.answer,
    required this.nextAction,
    required this.redFlags,
    this.possibleProblem,
    this.urgency,
    this.detectedSymptoms = const [],
    this.disclaimer,
    this.matchedId,
    this.score = 0,
  });

  final String question;
  final String answer;
  final String nextAction;
  final List<String> redFlags;
  final String? possibleProblem;
  final String? urgency;
  final List<String> detectedSymptoms;
  final String? disclaimer;
  final String? matchedId;
  final num score;

  factory AssistantReply.fromJson(Map<String, dynamic> json) {
    return AssistantReply(
      question: (json['description'] ?? json['question'])?.toString() ?? '',
      answer: (json['guidance'] ?? json['answer'])?.toString() ?? '',
      nextAction: (json['whatToDo'] ?? json['nextAction'])?.toString() ?? '',
      redFlags: (json['redFlags'] as List<dynamic>? ?? const [])
          .map((item) => item.toString())
          .where((item) => item.trim().isNotEmpty)
          .toList(),
      possibleProblem: json['possibleProblem']?.toString(),
      urgency: json['urgency']?.toString(),
      detectedSymptoms: (json['detectedSymptoms'] as List<dynamic>? ?? const [])
          .map((item) => item.toString())
          .where((item) => item.trim().isNotEmpty)
          .toList(),
      disclaimer: json['disclaimer']?.toString(),
      matchedId: json['matchedId']?.toString(),
      score: (json['score'] as num?) ?? 0,
    );
  }
}
