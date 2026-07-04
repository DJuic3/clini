import { query } from '../config/db';

export interface HealthRecordRow {
  id: number;
  encounter_type: 'maternal' | 'child' | 'general';
  input_mode: string;
  status: string;
  symptoms_json: Record<string, unknown> | string | null;
  notes: string | null;
  started_at: Date;
  completed_at: Date | null;
  risk_level: string | null;
  recommended_action: string | null;
  score: string | null;
  rationale: string | null;
}

export interface ChildProfileRow {
  id: number;
  system_child_id: string;
  patient_user_id: number | null;
  full_name: string;
  date_of_birth: Date;
  sex: 'male' | 'female';
  birth_weight_kg: string | null;
  birth_height_cm: string | null;
  place_of_birth: string;
  place_of_birth_name: string | null;
  multiple_birth_type: string;
  current_location: string | null;
  facility_name: string | null;
  guardian_names: string | null;
  active_risk_flags: string | null;
}

export interface ChildEncounterCaseRow extends HealthRecordRow {
  patient_user_id: number;
  patient_name: string;
  facility_name: string | null;
}

export interface GuardianRow {
  id: number;
  full_name: string;
  phone: string | null;
  relationship: string | null;
  is_primary?: number;
}

export function parseSymptoms(
  symptoms: Record<string, unknown> | string | null,
): Record<string, unknown> {
  if (!symptoms) return {};
  if (typeof symptoms !== 'string') return symptoms;
  try {
    return JSON.parse(symptoms) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function summarizeSymptoms(symptoms: Record<string, unknown> | string | null) {
  const parsed = parseSymptoms(symptoms);
  const active = Object.entries(parsed)
    .filter(([, value]) => {
      if (Array.isArray(value)) return value.length > 0;
      return Boolean(value);
    })
    .map(([key, value]) => {
      if (Array.isArray(value)) return `${key}: ${value.join(', ')}`;
      return value === true ? key : `${key}: ${value}`;
    });

  return active.length > 0 ? active.join('; ') : 'No symptoms recorded';
}

export async function getUserHealthRecords(userId: number) {
  return query<HealthRecordRow[]>(
    `SELECT e.id, e.encounter_type, e.input_mode, e.status, e.symptoms_json,
            e.notes, e.started_at, e.completed_at, rs.risk_level,
            rs.recommended_action, rs.score, rs.rationale
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.patient_user_id = :userId
     ORDER BY e.started_at DESC`,
    { userId },
  );
}

export async function getChildProfilesForGuardian(userId: number) {
  return query<ChildProfileRow[]>(
    `SELECT cp.id, cp.system_child_id, cp.patient_user_id, cp.full_name,
            cp.date_of_birth, cp.sex, cp.birth_weight_kg, cp.birth_height_cm,
            cp.place_of_birth, cp.place_of_birth_name, cp.multiple_birth_type,
            cp.current_location, f.name AS facility_name,
            GROUP_CONCAT(DISTINCT cg.full_name) AS guardian_names,
            GROUP_CONCAT(DISTINCT crf.flag_label) AS active_risk_flags
     FROM child_profiles cp
     LEFT JOIN facilities f ON f.id = cp.facility_id
     LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
     LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
     LEFT JOIN child_risk_flags crf ON crf.child_id = cp.id AND crf.status = 'active'
     WHERE cp.patient_user_id = :userId
        OR cg.linked_user_id = :userId
     GROUP BY cp.id
     ORDER BY cp.full_name`,
    { userId },
  ).catch(() => []);
}

export async function getChildEncounterCasesForUser(userId: number) {
  return query<ChildEncounterCaseRow[]>(
    `SELECT e.id, e.patient_user_id, u.full_name AS patient_name,
            f.name AS facility_name, e.encounter_type, e.input_mode, e.status,
            e.symptoms_json, e.notes, e.started_at, e.completed_at,
            rs.risk_level, rs.recommended_action, rs.score, rs.rationale
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     LEFT JOIN facilities f ON f.id = e.facility_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.patient_user_id = :userId
       AND e.encounter_type = 'child'
     ORDER BY e.started_at DESC`,
    { userId },
  );
}

export async function getChildProfileById(childId: number) {
  const rows = await query<ChildProfileRow[]>(
    `SELECT cp.id, cp.system_child_id, cp.patient_user_id, cp.full_name,
            cp.date_of_birth, cp.sex, cp.birth_weight_kg, cp.birth_height_cm,
            cp.place_of_birth, cp.place_of_birth_name, cp.multiple_birth_type,
            cp.current_location, f.name AS facility_name,
            GROUP_CONCAT(DISTINCT cg.full_name) AS guardian_names,
            GROUP_CONCAT(DISTINCT crf.flag_label) AS active_risk_flags
     FROM child_profiles cp
     LEFT JOIN facilities f ON f.id = cp.facility_id
     LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
     LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
     LEFT JOIN child_risk_flags crf ON crf.child_id = cp.id AND crf.status = 'active'
     WHERE cp.id = :childId
     GROUP BY cp.id
     LIMIT 1`,
    { childId },
  ).catch(() => []);
  return rows[0] || null;
}

export async function getChildEncounterCaseById(encounterId: number) {
  const rows = await query<ChildEncounterCaseRow[]>(
    `SELECT e.id, e.patient_user_id, u.full_name AS patient_name,
            f.name AS facility_name, e.encounter_type, e.input_mode, e.status,
            e.symptoms_json, e.notes, e.started_at, e.completed_at,
            rs.risk_level, rs.recommended_action, rs.score, rs.rationale
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     LEFT JOIN facilities f ON f.id = e.facility_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.id = :encounterId
       AND e.encounter_type = 'child'
     LIMIT 1`,
    { encounterId },
  );
  return rows[0] || null;
}

export async function getGuardiansForPatientUser(patientUserId: number) {
  return query<GuardianRow[]>(
    `SELECT u.id, u.full_name, u.phone, pl.relationship, 0 AS is_primary
     FROM patient_links pl
     JOIN users u ON u.id = pl.linked_user_id
     WHERE pl.patient_user_id = :patientUserId
       AND pl.status = 'active'
     ORDER BY u.full_name`,
    { patientUserId },
  );
}

export async function getGuardiansForChildProfile(childId: number) {
  return query<GuardianRow[]>(
    `SELECT cg.id, cg.full_name, cg.phone, cgl.relationship, cgl.is_primary
     FROM child_guardian_links cgl
     JOIN child_guardians cg ON cg.id = cgl.guardian_id
     WHERE cgl.child_id = :childId
     ORDER BY cgl.is_primary DESC, cg.full_name`,
    { childId },
  ).catch(() => []);
}

export async function getChildProfileRelatedRecords(childId: number) {
  const [
    birthHistory,
    feeding,
    growth,
    immunizations,
    allergies,
    conditions,
    medications,
    illnesses,
    riskFlags,
    healthRecords,
  ] = await Promise.all([
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_birth_histories WHERE child_id = :childId LIMIT 1`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_feeding_records
       WHERE child_id = :childId ORDER BY recorded_at DESC LIMIT 10`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_growth_measurements
       WHERE child_id = :childId ORDER BY measured_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_immunization_records
       WHERE child_id = :childId
       ORDER BY COALESCE(date_given, next_scheduled_date) DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_allergies
       WHERE child_id = :childId ORDER BY created_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_chronic_conditions
       WHERE child_id = :childId ORDER BY created_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_medications
       WHERE child_id = :childId ORDER BY created_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_past_illnesses
       WHERE child_id = :childId ORDER BY onset_date DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_risk_flags
       WHERE child_id = :childId ORDER BY detected_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT chr.*
       FROM child_health_records chr
       WHERE chr.child_id = :childId ORDER BY chr.record_date DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
  ]);

  return {
    birthHistory: birthHistory[0] || null,
    feeding,
    growth,
    immunizations,
    allergies,
    conditions,
    medications,
    illnesses,
    riskFlags,
    healthRecords,
  };
}
