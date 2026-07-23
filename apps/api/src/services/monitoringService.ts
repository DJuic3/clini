import { query } from '../config/db';

export interface MonitoringScope {
  isAdmin: boolean;
  facilityId: number | null;
}

function facilitySql(alias: string, scope: MonitoringScope) {
  return scope.isAdmin ? '' : ` AND ${alias}.facility_id = :facilityId`;
}

function params(scope: MonitoringScope) {
  return { facilityId: scope.facilityId };
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export async function getMonitoringSummary(scope: MonitoringScope) {
  const p = params(scope);
  const encFacility = facilitySql('e', scope);

  const [encounterTotals] = await query<
    Array<{
      total: number | string;
      with_transcript: number | string;
      voice_or_mixed: number | string;
    }>
  >(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN e.transcript_text IS NOT NULL AND e.transcript_text <> '' THEN 1 ELSE 0 END) AS with_transcript,
       SUM(CASE WHEN e.input_mode IN ('voice', 'mixed') THEN 1 ELSE 0 END) AS voice_or_mixed
     FROM encounters e
     WHERE 1=1${encFacility}`,
    p,
  );

  const [outcomeTotals] = await query<
    Array<{
      labeled: number | string;
      overrides: number | string;
      agree: number | string;
      fn_candidates: number | string;
      fp_candidates: number | string;
    }>
  >(
    `SELECT
       COUNT(*) AS labeled,
       SUM(CASE WHEN eo.clinician_risk_level <> eo.model_risk_level THEN 1 ELSE 0 END) AS overrides,
       SUM(CASE WHEN eo.clinician_risk_level = eo.model_risk_level THEN 1 ELSE 0 END) AS agree,
       SUM(CASE
             WHEN eo.model_risk_level IN ('low', 'medium')
              AND eo.clinician_risk_level = 'high' THEN 1
             ELSE 0
           END) AS fn_candidates,
       SUM(CASE
             WHEN eo.model_risk_level = 'high'
              AND eo.clinician_risk_level IN ('low', 'medium') THEN 1
             ELSE 0
           END) AS fp_candidates
     FROM encounter_outcomes eo
     JOIN encounters e ON e.id = eo.encounter_id
     WHERE 1=1${encFacility}`,
    p,
  );

  const modelRisk = await query<Array<{ risk_level: string; total: number | string }>>(
    `SELECT rs.risk_level, COUNT(*) AS total
     FROM risk_scores rs
     JOIN encounters e ON e.id = rs.encounter_id
     WHERE 1=1${encFacility}
     GROUP BY rs.risk_level
     ORDER BY FIELD(rs.risk_level, 'low', 'medium', 'high')`,
    p,
  );

  const clinicianRisk = await query<
    Array<{ risk_level: string; total: number | string }>
  >(
    `SELECT eo.clinician_risk_level AS risk_level, COUNT(*) AS total
     FROM encounter_outcomes eo
     JOIN encounters e ON e.id = eo.encounter_id
     WHERE 1=1${encFacility}
     GROUP BY eo.clinician_risk_level
     ORDER BY FIELD(eo.clinician_risk_level, 'low', 'medium', 'high')`,
    p,
  );

  const dispositions = await query<
    Array<{ disposition: string; total: number | string }>
  >(
    `SELECT eo.final_disposition AS disposition, COUNT(*) AS total
     FROM encounter_outcomes eo
     JOIN encounters e ON e.id = eo.encounter_id
     WHERE 1=1${encFacility}
     GROUP BY eo.final_disposition
     ORDER BY total DESC`,
    p,
  );

  const byFacility = await query<
    Array<{
      facility_name: string;
      encounters: number | string;
      high_risk: number | string;
      labeled: number | string;
      overrides: number | string;
    }>
  >(
    `SELECT
       COALESCE(f.name, 'Unassigned') AS facility_name,
       COUNT(DISTINCT e.id) AS encounters,
       SUM(CASE WHEN rs.risk_level = 'high' THEN 1 ELSE 0 END) AS high_risk,
       COUNT(DISTINCT eo.id) AS labeled,
       SUM(CASE
             WHEN eo.id IS NOT NULL
              AND eo.clinician_risk_level <> eo.model_risk_level THEN 1
             ELSE 0
           END) AS overrides
     FROM encounters e
     LEFT JOIN facilities f ON f.id = e.facility_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     LEFT JOIN encounter_outcomes eo ON eo.encounter_id = e.id
     WHERE 1=1${encFacility}
     GROUP BY COALESCE(f.name, 'Unassigned')
     ORDER BY encounters DESC
     LIMIT 20`,
    p,
  );

  const byLanguage = await query<
    Array<{ language_pref: string; encounters: number | string }>
  >(
    `SELECT COALESCE(u.language_pref, 'unknown') AS language_pref, COUNT(*) AS encounters
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     WHERE 1=1${encFacility}
     GROUP BY COALESCE(u.language_pref, 'unknown')
     ORDER BY encounters DESC`,
    p,
  );

  const weeklyVolume = await query<
    Array<{ week_start: string; encounters: number | string; high_risk: number | string }>
  >(
    `SELECT
       DATE_FORMAT(DATE_SUB(e.started_at, INTERVAL WEEKDAY(e.started_at) DAY), '%Y-%m-%d') AS week_start,
       COUNT(*) AS encounters,
       SUM(CASE WHEN rs.risk_level = 'high' THEN 1 ELSE 0 END) AS high_risk
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.started_at >= DATE_SUB(CURDATE(), INTERVAL 56 DAY)${encFacility}
     GROUP BY week_start
     ORDER BY week_start ASC`,
    p,
  );

  const [assistantStats] = await query<
    Array<{
      total: number | string;
      unmatched: number | string;
      with_symptoms: number | string;
      voice: number | string;
      avg_score: number | string | null;
    }>
  >(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN matched_id IS NULL THEN 1 ELSE 0 END) AS unmatched,
       SUM(CASE WHEN extracted_symptoms_json IS NOT NULL THEN 1 ELSE 0 END) AS with_symptoms,
       SUM(CASE WHEN input_source = 'voice' THEN 1 ELSE 0 END) AS voice,
       AVG(score) AS avg_score
     FROM assistant_interactions`,
  );

  const models = await query<
    Array<{
      name: string;
      version_label: string;
      is_active: number;
      created_at: Date;
      notes: string | null;
    }>
  >(
    `SELECT name, version_label, is_active, created_at, notes
     FROM model_versions
     WHERE model_type = 'risk'
     ORDER BY created_at DESC
     LIMIT 10`,
  );

  const falseNegativeSamples = await query<
    Array<{
      encounter_id: number;
      model_risk_level: string;
      clinician_risk_level: string;
      final_disposition: string;
      facility_name: string | null;
      recorded_at: Date;
    }>
  >(
    `SELECT
       eo.encounter_id,
       eo.model_risk_level,
       eo.clinician_risk_level,
       eo.final_disposition,
       f.name AS facility_name,
       eo.recorded_at
     FROM encounter_outcomes eo
     JOIN encounters e ON e.id = eo.encounter_id
     LEFT JOIN facilities f ON f.id = e.facility_id
     WHERE eo.model_risk_level IN ('low', 'medium')
       AND eo.clinician_risk_level = 'high'${encFacility}
     ORDER BY eo.recorded_at DESC
     LIMIT 10`,
    p,
  );

  const labeled = num(outcomeTotals?.labeled);
  const overrides = num(outcomeTotals?.overrides);
  const encounters = num(encounterTotals?.total);
  const assistantTotal = num(assistantStats?.total);

  return {
    generatedAt: new Date().toISOString(),
    safety: {
      labeledOutcomes: labeled,
      overrideRate: labeled ? overrides / labeled : 0,
      agreementRate: labeled ? num(outcomeTotals?.agree) / labeled : 0,
      falseNegativeCandidates: num(outcomeTotals?.fn_candidates),
      falsePositiveCandidates: num(outcomeTotals?.fp_candidates),
      falseNegativeSamples,
    },
    volume: {
      encounters,
      withTranscript: num(encounterTotals?.with_transcript),
      voiceOrMixed: num(encounterTotals?.voice_or_mixed),
      transcriptRate: encounters
        ? num(encounterTotals?.with_transcript) / encounters
        : 0,
    },
    distributions: {
      modelRisk: modelRisk.map((row) => ({
        label: row.risk_level,
        total: num(row.total),
      })),
      clinicianRisk: clinicianRisk.map((row) => ({
        label: row.risk_level,
        total: num(row.total),
      })),
      dispositions: dispositions.map((row) => ({
        label: row.disposition,
        total: num(row.total),
      })),
      byLanguage: byLanguage.map((row) => ({
        label: row.language_pref,
        total: num(row.encounters),
      })),
    },
    facilities: byFacility.map((row) => ({
      facilityName: row.facility_name,
      encounters: num(row.encounters),
      highRisk: num(row.high_risk),
      labeled: num(row.labeled),
      overrides: num(row.overrides),
    })),
    weeklyVolume: weeklyVolume.map((row) => ({
      weekStart: row.week_start,
      encounters: num(row.encounters),
      highRisk: num(row.high_risk),
    })),
    assistant: {
      total: assistantTotal,
      unmatchedRate: assistantTotal
        ? num(assistantStats?.unmatched) / assistantTotal
        : 0,
      voiceShare: assistantTotal ? num(assistantStats?.voice) / assistantTotal : 0,
      avgScore: assistantStats?.avg_score == null ? null : num(assistantStats.avg_score),
    },
    models: models.map((row) => ({
      name: row.name,
      versionLabel: row.version_label,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
      notes: row.notes,
    })),
  };
}
