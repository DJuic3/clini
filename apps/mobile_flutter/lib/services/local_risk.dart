import '../models/triage/risk_result.dart';

/// Offline copy of packages/shared RiskEngine rules (v0.1-rules).
RiskResult assessRiskLocally(Map<String, dynamic> symptoms) {
  bool flag(String key) => symptoms[key] == true;

  final maternalDanger = flag('severeHeadache') ||
      flag('blurredVision') ||
      flag('convulsions') ||
      flag('vaginalBleeding') ||
      flag('severeAbdominalPain') ||
      flag('reducedFetalMovement');

  final ageYears = symptoms['ageYears'];
  final isUnderFiveChild = ageYears is num && ageYears <= 5;

  final childDanger = flag('unableToFeed') ||
      flag('vomitingEverything') ||
      flag('convulsions') ||
      flag('lethargy') ||
      flag('chestIndrawing');

  final gestWeeks = symptoms['gestationalWeeks'];
  final mediumFlags = flag('fever') ||
      flag('rapidBreathing') ||
      flag('diarrhea') ||
      (gestWeeks is num && gestWeeks < 37 && flag('isPregnant'));

  if (maternalDanger || childDanger) {
    return RiskResult(
      riskLevel: 'high',
      score: 0.92,
      recommendedAction: 'refer',
      rationale:
          'One or more danger signs present. Urgent referral to the nearest facility is recommended.',
      protocolSnippets: [
        maternalDanger
            ? 'Maternal danger signs require urgent facility referral per MOHCC guidance.'
            : isUnderFiveChild
                ? 'Under-5 IMNCI danger signs require urgent referral.'
                : 'Under-5 child danger signs require urgent referral when present.',
        'Saved on this phone while offline — will sync when you have internet.',
      ],
    );
  }

  if (mediumFlags) {
    return RiskResult(
      riskLevel: 'medium',
      score: 0.55,
      recommendedAction: 'observe',
      rationale:
          'Some concerning symptoms present. Observe closely and seek care if symptoms worsen.',
      protocolSnippets: [
        isUnderFiveChild
            ? 'For children under 5, monitor fever, feeding, breathing, diarrhoea, and dehydration signs. Return or refer if danger signs develop.'
            : 'Monitor fever, feeding, and breathing. Return or refer if danger signs develop.',
        'Saved on this phone while offline — will sync when you have internet.',
      ],
    );
  }

  return RiskResult(
    riskLevel: 'low',
    score: 0.15,
    recommendedAction: 'home_care',
    rationale:
        'No major danger signs reported. Continue routine care and monitoring.',
    protocolSnippets: [
      isUnderFiveChild
          ? 'Provide under-5 home-care advice: fluids/continued feeding, fever care, and clear return precautions.'
          : 'Provide home-care advice and schedule follow-up per national protocol.',
      'Saved on this phone while offline — will sync when you have internet.',
    ],
  );
}
