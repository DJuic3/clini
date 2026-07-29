import 'risk_result.dart';

class TriageResult {
  TriageResult({
    required this.encounterId,
    required this.referralId,
    required this.risk,
  });

  final int encounterId;
  final int? referralId;
  final RiskResult risk;

  factory TriageResult.fromJson(Map<String, dynamic> json) {
    return TriageResult(
      encounterId: (json['encounterId'] as num).toInt(),
      referralId: (json['referralId'] as num?)?.toInt(),
      risk: RiskResult.fromJson(json['risk'] as Map<String, dynamic>),
    );
  }
}
