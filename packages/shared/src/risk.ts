import type { RiskResult, SymptomPayload } from './types';

const MODEL_VERSION = 'v0.1-rules';

/** Lightweight rule-based risk model for offline / low-compute environments. */
export function assessRisk(symptoms: SymptomPayload): RiskResult {
  const maternalDanger =
    !!symptoms.severeHeadache ||
    !!symptoms.blurredVision ||
    !!symptoms.convulsions ||
    !!symptoms.vaginalBleeding ||
    !!symptoms.severeAbdominalPain ||
    !!symptoms.reducedFetalMovement;

  const isUnderFiveChild =
    typeof symptoms.ageYears === 'number' && symptoms.ageYears <= 5;

  const childDanger =
    !!symptoms.unableToFeed ||
    !!symptoms.vomitingEverything ||
    !!symptoms.convulsions ||
    !!symptoms.lethargy ||
    !!symptoms.chestIndrawing;

  const mediumFlags =
    !!symptoms.fever ||
    !!symptoms.rapidBreathing ||
    !!symptoms.diarrhea ||
    (typeof symptoms.gestationalWeeks === 'number' &&
      symptoms.gestationalWeeks < 37 &&
      !!symptoms.isPregnant);

  let riskLevel: RiskResult['riskLevel'] = 'low';
  let score = 0.15;
  let recommendedAction: RiskResult['recommendedAction'] = 'home_care';
  let rationale = 'No major danger signs reported. Continue routine care and monitoring.';
  const protocolSnippets: string[] = [];

  if (maternalDanger || childDanger) {
    riskLevel = 'high';
    score = 0.92;
    recommendedAction = 'refer';
    rationale =
      'One or more danger signs present. Urgent referral to the nearest facility is recommended.';
    protocolSnippets.push(
      maternalDanger
        ? 'Maternal danger signs require urgent facility referral per MOHCC guidance.'
        : isUnderFiveChild
          ? 'Under-5 IMNCI danger signs require urgent referral.'
          : 'Under-5 child danger signs require urgent referral when present.',
    );
  } else if (mediumFlags) {
    riskLevel = 'medium';
    score = 0.55;
    recommendedAction = 'observe';
    rationale =
      'Some concerning symptoms present. Observe closely and seek care if symptoms worsen.';
    protocolSnippets.push(
      isUnderFiveChild
        ? 'For children under 5, monitor fever, feeding, breathing, diarrhoea, and dehydration signs. Return or refer if danger signs develop.'
        : 'Monitor fever, feeding, and breathing. Return or refer if danger signs develop.',
    );
  } else {
    protocolSnippets.push(
      isUnderFiveChild
        ? 'Provide under-5 home-care advice: fluids/continued feeding, fever care, and clear return precautions.'
        : 'Provide home-care advice and schedule follow-up per national protocol.',
    );
  }

  return {
    riskLevel,
    score,
    recommendedAction,
    rationale,
    protocolSnippets,
    modelVersion: MODEL_VERSION,
  };
}
