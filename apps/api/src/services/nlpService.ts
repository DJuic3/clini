/**
 * Keyword symptom extraction (English + Shona) for voice / free-text triage.
 * Port of ml/nlp/intents.py — kept in sync for offline Python eval.
 */
import type { SymptomPayload } from '@clini_voice_ai/shared';

const SYMPTOM_KEYWORDS: Record<keyof SymptomPayload, string[] | undefined> = {
  ageYears: undefined,
  isPregnant: undefined,
  gestationalWeeks: undefined,
  gravida: undefined,
  para: undefined,
  otherSymptoms: undefined,
  severeHeadache: [
    'severe headache',
    'bad headache',
    'musoro unorwadza',
    'headache',
    'my head hurts',
    'head is painful',
  ],
  blurredVision: [
    'blurred vision',
    'blurry vision',
    'cannot see well',
    'kuona zvisina kujeka',
    'vision is blurry',
  ],
  convulsions: ['convulsions', 'kudetemba', 'fits', 'seizure', 'seizures'],
  vaginalBleeding: [
    'vaginal bleeding',
    'kubuda ropa',
    'bleeding',
    'spotting',
    'blood from vagina',
  ],
  severeAbdominalPain: [
    'severe abdominal pain',
    'abdominal pain',
    'belly pain',
    'stomach pain',
    'tummy pain',
    'pain in my stomach',
  ],
  fever: [
    'fever',
    'fivha',
    'kupisa muviri',
    'hot body',
    'body is hot',
    'temperature',
    'feeling hot',
  ],
  reducedFetalMovement: [
    'reduced fetal movement',
    'baby not moving',
    'less fetal movement',
    'baby is not kicking',
    'baby stopped moving',
  ],
  unableToFeed: [
    'unable to feed',
    'unable to breastfeed',
    'not breastfeeding',
    'not drinking',
    'not feeding',
    'refusing to feed',
    'haakwanisi kumwa',
    'poor feeding',
  ],
  vomitingEverything: [
    'vomits everything',
    'vomiting everything',
    'cannot keep anything down',
    'vomiting a lot',
    'keeps vomiting',
  ],
  lethargy: [
    'lethargic',
    'very sleepy',
    'unconscious',
    'not waking',
    'too weak',
    'no energy',
    'unusually sleepy',
  ],
  chestIndrawing: [
    'chest indrawing',
    'chest pulling in',
    'ribs pulling in',
    'chest sinking',
  ],
  rapidBreathing: [
    'fast breathing',
    'rapid breathing',
    'breathing fast',
    'breathing hard',
    'shortness of breath',
    'difficulty breathing',
  ],
  diarrhea: [
    'diarrhoea',
    'diarrhea',
    'watery stool',
    'loose stool',
    'running stomach',
    'loose poop',
  ],
};

const SNAKE_TO_CAMEL: Record<string, keyof SymptomPayload> = {
  severe_headache: 'severeHeadache',
  blurred_vision: 'blurredVision',
  convulsions: 'convulsions',
  vaginal_bleeding: 'vaginalBleeding',
  severe_abdominal_pain: 'severeAbdominalPain',
  fever: 'fever',
  reduced_fetal_movement: 'reducedFetalMovement',
  unable_to_feed: 'unableToFeed',
  vomiting_everything: 'vomitingEverything',
  lethargy: 'lethargy',
  chest_indrawing: 'chestIndrawing',
  rapid_breathing: 'rapidBreathing',
  diarrhea: 'diarrhea',
};

export function extractSymptomsFromTranscript(transcript: string): SymptomPayload {
  const text = transcript.toLowerCase();
  const symptoms: SymptomPayload = {};

  for (const [key, keywords] of Object.entries(SYMPTOM_KEYWORDS)) {
    if (!keywords?.length) continue;
    const matched = keywords.some((keyword) => text.includes(keyword));
    if (matched) {
      (symptoms as Record<string, boolean>)[key] = true;
    }
  }

  return symptoms;
}

/** Snake_case bool map matching ml/nlp/intents.py output. */
export function extractSymptomsSnake(transcript: string): Record<string, boolean> {
  const camel = extractSymptomsFromTranscript(transcript);
  const out: Record<string, boolean> = {};
  for (const [snake, camelKey] of Object.entries(SNAKE_TO_CAMEL)) {
    out[snake] = Boolean(camel[camelKey]);
  }
  return out;
}

export function mergeSymptoms(
  base: SymptomPayload,
  predicted: SymptomPayload,
): SymptomPayload {
  const merged: SymptomPayload = { ...base };
  for (const [key, value] of Object.entries(predicted)) {
    if (value === true) {
      (merged as Record<string, unknown>)[key] = true;
    }
  }
  return merged;
}

export function countPredictedSymptoms(symptoms: SymptomPayload): number {
  return Object.values(symptoms).filter((value) => value === true).length;
}
