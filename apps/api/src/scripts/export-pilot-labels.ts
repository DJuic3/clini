/**
 * Export de-identified labeled encounters for risk-model training.
 *
 * Writes data/pilot/encounters_labeled.jsonl using clinician outcomes
 * as true_risk_level.
 */
import fs from 'fs';
import path from 'path';
import { pool, query } from '../config/db';

const FEATURE_MAP: Record<string, string> = {
  age_years: 'ageYears',
  is_pregnant: 'isPregnant',
  gestational_weeks: 'gestationalWeeks',
  gravida: 'gravida',
  para: 'para',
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

const ACTION_BY_RISK: Record<string, string> = {
  low: 'home_care',
  medium: 'observe',
  high: 'refer',
};

type OutcomeRow = {
  encounter_id: number;
  encounter_type: string;
  symptoms_json: unknown;
  model_risk_level: string;
  recommended_action: string | null;
  clinician_risk_level: string;
  final_disposition: string;
  outcome_source: string;
  recorded_at: Date;
};

function parseSymptoms(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function toFeatureNumber(value: unknown): number {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value);
  }
  return 0;
}

function featuresFromSymptoms(symptoms: Record<string, unknown>) {
  const features: Record<string, number> = {};
  for (const [snake, camel] of Object.entries(FEATURE_MAP)) {
    features[snake] = toFeatureNumber(symptoms[camel] ?? symptoms[snake]);
  }
  return features;
}

function assignSplit(encounterId: number): 'train' | 'val' | 'test' {
  const bucket = encounterId % 100;
  if (bucket < 70) return 'train';
  if (bucket < 85) return 'val';
  return 'test';
}

async function main() {
  const rows = await query<OutcomeRow[]>(
    `SELECT e.id AS encounter_id, e.encounter_type, e.symptoms_json,
            eo.model_risk_level, rs.recommended_action,
            eo.clinician_risk_level, eo.final_disposition,
            eo.outcome_source, eo.recorded_at
     FROM encounter_outcomes eo
     JOIN encounters e ON e.id = eo.encounter_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     ORDER BY eo.recorded_at ASC, e.id ASC`,
  );

  const outDir = path.resolve(__dirname, '../../../../data/pilot');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'encounters_labeled.jsonl');

  let written = 0;
  const splitCounts = { train: 0, val: 0, test: 0 };
  const lines: string[] = [];

  for (const row of rows) {
    const symptoms = parseSymptoms(row.symptoms_json);
    const features = featuresFromSymptoms(symptoms);
    const split = assignSplit(row.encounter_id);
    splitCounts[split] += 1;
    const record = {
      id: `pilot-${row.encounter_id}`,
      encounter_type: row.encounter_type,
      split,
      features,
      rule_risk_level: row.model_risk_level,
      rule_action: row.recommended_action || ACTION_BY_RISK[row.model_risk_level],
      true_risk_level: row.clinician_risk_level,
      true_action: ACTION_BY_RISK[row.clinician_risk_level] || row.final_disposition,
      final_disposition: row.final_disposition,
      outcome_source: row.outcome_source,
      label_source: 'pilot_clinician_outcome',
    };
    lines.push(JSON.stringify(record));
    written += 1;
  }

  fs.writeFileSync(outPath, lines.join('\n') + (lines.length ? '\n' : ''), 'utf8');
  const meta = {
    n: written,
    splits: splitCounts,
    path: outPath,
    exported_at: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(outDir, 'encounters_labeled.meta.json'),
    JSON.stringify(meta, null, 2),
    'utf8',
  );

  console.log(JSON.stringify(meta, null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
