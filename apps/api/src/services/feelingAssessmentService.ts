import { assessRisk, type SymptomPayload } from '@clini_voice_ai/shared';
import fs from 'fs';
import path from 'path';
import {
  countPredictedSymptoms,
  extractSymptomsFromTranscript,
} from './nlpService';
import { answerFromRag } from './ragService';

interface QaRecord {
  id: string;
  domain: string;
  intent: string;
  questions: string[];
  answer: string;
  next_action: string;
  red_flags: string[];
  tags: string[];
}

export interface FeelingAssessment {
  description: string;
  possibleProblem: string;
  guidance: string;
  whatToDo: string;
  urgency: 'low' | 'medium' | 'high';
  recommendedAction: 'home_care' | 'observe' | 'refer';
  redFlags: string[];
  detectedSymptoms: string[];
  matchedId: string | null;
  score: number;
  retrieval: 'rag' | 'keyword' | 'rules' | 'system';
  disclaimer: string;
}

const stopwords = new Set([
  'a',
  'and',
  'are',
  'baby',
  'can',
  'child',
  'children',
  'could',
  'do',
  'for',
  'have',
  'i',
  'in',
  'is',
  'it',
  'me',
  'my',
  'of',
  'or',
  'please',
  'the',
  'to',
  'with',
  'you',
  'your',
  'feeling',
  'feel',
  'feels',
  'am',
]);

let qaCache: QaRecord[] | null = null;

const SYMPTOM_LABELS: Record<string, string> = {
  severeHeadache: 'severe headache',
  blurredVision: 'blurred vision',
  convulsions: 'convulsions',
  vaginalBleeding: 'vaginal bleeding',
  severeAbdominalPain: 'severe abdominal pain',
  fever: 'fever',
  reducedFetalMovement: 'reduced fetal movement',
  unableToFeed: 'unable to feed',
  vomitingEverything: 'vomiting everything',
  lethargy: 'lethargy / unusual sleepiness',
  chestIndrawing: 'chest indrawing',
  rapidBreathing: 'rapid breathing',
  diarrhea: 'diarrhoea',
  isPregnant: 'pregnancy',
};

function qaDir() {
  return path.resolve(__dirname, '../../../../data/qa');
}

function loadQaRecords(): QaRecord[] {
  if (qaCache) return qaCache;
  const dir = qaDir();
  if (!fs.existsSync(dir)) {
    qaCache = [];
    return qaCache;
  }
  qaCache = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith('.jsonl'))
    .flatMap((file) => {
      const raw = fs.readFileSync(path.join(dir, file), 'utf8');
      return raw
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line) as QaRecord);
    });
  return qaCache;
}

function tokenize(text: string): Set<string> {
  const tokens = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  return new Set(
    tokens.filter((token) => token.length > 1 && !stopwords.has(token)),
  );
}

function tokenizePhrase(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) || [];
}

function includesTokenPhrase(tokens: string[], phrase: string[]) {
  if (phrase.length === 0 || phrase.length > tokens.length) return false;
  for (let start = 0; start <= tokens.length - phrase.length; start += 1) {
    const matches = phrase.every(
      (token, offset) => tokens[start + offset] === token,
    );
    if (matches) return true;
  }
  return false;
}

function matchQa(description: string): {
  record: QaRecord;
  score: number;
} | null {
  const questionTokens = tokenize(description);
  const questionPhraseTokens = tokenizePhrase(description);
  let bestScore = 0;
  let bestRecord: QaRecord | null = null;

  for (const record of loadQaRecords()) {
    const questionBankTokens = tokenize(record.questions.join(' '));
    const intentTokens = tokenize(record.intent);
    const tagTokens = tokenize(record.tags.join(' '));
    let score = 0;
    let matchedImportantTerms = 0;

    for (const token of questionTokens) {
      if (questionBankTokens.has(token)) {
        score += 3;
        matchedImportantTerms += 1;
      }
      if (intentTokens.has(token)) {
        score += 2;
        matchedImportantTerms += 1;
      }
      if (tagTokens.has(token)) {
        score += 1;
        matchedImportantTerms += 1;
      }
    }

    let phraseBonus = 0;
    for (const example of record.questions) {
      const exampleTokens = tokenizePhrase(example);
      if (includesTokenPhrase(questionPhraseTokens, exampleTokens)) {
        phraseBonus = Math.max(phraseBonus, 5 + exampleTokens.length * 2);
      }
    }
    score += phraseBonus;

    if (score > 0 && matchedImportantTerms === 0 && phraseBonus === 0) {
      score = 0;
    }

    if (score > bestScore) {
      bestScore = score;
      bestRecord = record;
    }
  }

  if (!bestRecord || bestScore < 6) return null;
  return { record: bestRecord, score: bestScore };
}

function inferPregnancy(description: string, symptoms: SymptomPayload) {
  const text = description.toLowerCase();
  if (
    text.includes('pregnan') ||
    text.includes('expecting') ||
    text.includes('antenatal') ||
    text.includes('weeks pregnant')
  ) {
    symptoms.isPregnant = true;
  }
}

function inferChildAge(description: string, symptoms: SymptomPayload) {
  const text = description.toLowerCase();
  if (
    text.includes('baby') ||
    text.includes('infant') ||
    text.includes('under 5') ||
    text.includes('under-5') ||
    text.includes('my child') ||
    text.includes('toddler')
  ) {
    symptoms.ageYears = symptoms.ageYears ?? 2;
  }
}

function listDetectedSymptoms(symptoms: SymptomPayload): string[] {
  return Object.entries(symptoms)
    .filter(([, value]) => value === true)
    .map(([key]) => SYMPTOM_LABELS[key] || key.replace(/([A-Z])/g, ' $1').toLowerCase());
}

function humanizeIntent(intent: string) {
  return intent
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function problemFromSymptoms(symptoms: SymptomPayload, urgency: FeelingAssessment['urgency']) {
  const labels = listDetectedSymptoms(symptoms).filter(
    (label) => label !== 'pregnancy',
  );

  if (symptoms.isPregnant && (symptoms.severeHeadache || symptoms.blurredVision)) {
    return 'Possible pregnancy danger signs (for example preeclampsia-related symptoms)';
  }
  if (symptoms.isPregnant && symptoms.vaginalBleeding) {
    return 'Possible pregnancy bleeding complication';
  }
  if (symptoms.isPregnant && symptoms.reducedFetalMovement) {
    return 'Possible reduced fetal movement concern';
  }
  if (
    symptoms.unableToFeed ||
    symptoms.vomitingEverything ||
    symptoms.lethargy ||
    symptoms.chestIndrawing ||
    symptoms.convulsions
  ) {
    return 'Possible serious illness needing urgent child assessment';
  }
  if (symptoms.fever && symptoms.diarrhea) {
    return 'Possible fever illness with diarrhoea';
  }
  if (symptoms.fever && symptoms.rapidBreathing) {
    return 'Possible fever with breathing concern';
  }
  if (symptoms.fever) {
    return 'Possible fever or infection';
  }
  if (symptoms.diarrhea) {
    return 'Possible diarrhoeal illness / dehydration risk';
  }
  if (symptoms.rapidBreathing || symptoms.chestIndrawing) {
    return 'Possible breathing problem';
  }
  if (labels.length > 0) {
    return `Symptoms suggest a ${urgency} concern involving ${labels.slice(0, 3).join(', ')}`;
  }
  return 'Not enough clear danger signs to name a specific problem yet';
}

function actionFromRisk(action: FeelingAssessment['recommendedAction']) {
  switch (action) {
    case 'refer':
      return 'Go to the nearest clinic or hospital now. Do not wait at home.';
    case 'observe':
      return 'Watch closely today. Seek care today if symptoms worsen, feeding drops, breathing worsens, or danger signs appear.';
    default:
      return 'Continue home care and monitoring. Return to the clinic if you are unsure or symptoms do not improve.';
  }
}

function mergeUnique(...lists: Array<string[] | undefined>) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const item of list || []) {
      const value = item.trim();
      if (!value) continue;
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(value);
    }
  }
  return out;
}

/** Assess free-text feelings using AI admin QA data + local risk rules. */
export function assessFeeling(description: string): FeelingAssessment {
  const text = description.trim();
  const symptoms = extractSymptomsFromTranscript(text);
  inferPregnancy(text, symptoms);
  inferChildAge(text, symptoms);

  const risk = assessRisk(symptoms);
  const qaMatch = matchQa(text);
  const ragMatch = answerFromRag(text);

  const keywordConfident = Boolean(qaMatch);
  const ragConfident = Boolean(ragMatch?.matchedId);

  let guidance: string;
  let whatToDo: string;
  let redFlags: string[] = [];
  let matchedId: string | null = null;
  let score = risk.score;
  let retrieval: FeelingAssessment['retrieval'] = 'rules';
  let possibleProblem = problemFromSymptoms(symptoms, risk.riskLevel);

  if (keywordConfident && ragConfident) {
    const preferRag =
      ragMatch &&
      qaMatch &&
      ragMatch.answer === qaMatch.record.answer;
    if (preferRag && ragMatch) {
      guidance = ragMatch.answer;
      whatToDo = ragMatch.nextAction || actionFromRisk(risk.recommendedAction);
      redFlags = ragMatch.redFlags;
      matchedId = ragMatch.matchedId;
      score = Math.max(score, ragMatch.score);
      retrieval = 'rag';
      if (ragMatch.hits[0]?.metadata.intent) {
        possibleProblem = humanizeIntent(String(ragMatch.hits[0].metadata.intent));
      } else if (qaMatch) {
        possibleProblem = humanizeIntent(qaMatch.record.intent);
      }
    } else if (qaMatch) {
      guidance = qaMatch.record.answer;
      whatToDo = qaMatch.record.next_action || actionFromRisk(risk.recommendedAction);
      redFlags = qaMatch.record.red_flags;
      matchedId = qaMatch.record.id;
      score = Math.max(score, qaMatch.score / 20);
      retrieval = 'keyword';
      possibleProblem = humanizeIntent(qaMatch.record.intent);
    } else {
      guidance = risk.rationale;
      whatToDo = actionFromRisk(risk.recommendedAction);
    }
  } else if (keywordConfident && qaMatch) {
    guidance = qaMatch.record.answer;
    whatToDo = qaMatch.record.next_action || actionFromRisk(risk.recommendedAction);
    redFlags = qaMatch.record.red_flags;
    matchedId = qaMatch.record.id;
    score = Math.max(score, qaMatch.score / 20);
    retrieval = 'keyword';
    possibleProblem = humanizeIntent(qaMatch.record.intent);
  } else if (ragConfident && ragMatch) {
    guidance = ragMatch.answer;
    whatToDo = ragMatch.nextAction || actionFromRisk(risk.recommendedAction);
    redFlags = ragMatch.redFlags;
    matchedId = ragMatch.matchedId;
    score = Math.max(score, ragMatch.score);
    retrieval = 'rag';
    if (ragMatch.hits[0]?.metadata.intent) {
      possibleProblem = humanizeIntent(String(ragMatch.hits[0].metadata.intent));
    }
  } else if (countPredictedSymptoms(symptoms) > 0) {
    guidance = [
      risk.rationale,
      ...risk.protocolSnippets,
    ].join(' ');
    whatToDo = actionFromRisk(risk.recommendedAction);
    redFlags = listDetectedSymptoms(symptoms);
    retrieval = 'rules';
  } else {
    guidance =
      'I need a clearer description of how you or the child are feeling. Tell me the main symptoms, how long they have lasted, and whether there is fever, poor feeding, vomiting, diarrhoea, breathing difficulty, unusual sleepiness, bleeding, or severe headache.';
    whatToDo =
      'Share more symptom details, or go to the clinic now if you are worried or symptoms are severe.';
    retrieval = 'rules';
    possibleProblem = 'More information needed';
  }

  // Escalate what-to-do when risk rules say refer even if QA is milder.
  if (risk.recommendedAction === 'refer') {
    whatToDo = mergeUnique(
      [actionFromRisk('refer')],
      [whatToDo],
    ).join(' ');
  }

  redFlags = mergeUnique(redFlags, risk.riskLevel === 'high' ? listDetectedSymptoms(symptoms) : []);

  return {
    description: text,
    possibleProblem,
    guidance,
    whatToDo,
    urgency: risk.riskLevel,
    recommendedAction: risk.recommendedAction,
    redFlags,
    detectedSymptoms: listDetectedSymptoms(symptoms),
    matchedId,
    score,
    retrieval,
    disclaimer:
      'CliniVoice guidance only — not a medical diagnosis. Seek in-person care for emergencies.',
  };
}
