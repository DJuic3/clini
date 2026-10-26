import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export type IncidentCategory =
  | 'pregnancy_complication'
  | 'sickness'
  | 'prediction'
  | 'child_health'
  | 'other'
  | 'domestic_abuse'
  | 'assistance_request';

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'monitoring' | 'resolved' | 'closed';
export type PregnancyStatus = 'antenatal' | 'delivered' | 'lost' | 'closed';
export type ClinicalPhase = 'antenatal' | 'intrapartum' | 'postnatal' | 'general';
export type ClinicalEntryType =
  | 'antenatal_visit'
  | 'vitals'
  | 'sickness'
  | 'lab'
  | 'fetal_note'
  | 'birth_outcome'
  | 'newborn_check'
  | 'growth'
  | 'immunization'
  | 'other';

type AccessUser = {
  id: number;
  facilityId: number | null;
  permissions: string[];
};

function canReadAll(user: AccessUser) {
  return (
    user.permissions.includes('patient:read_all') ||
    user.permissions.includes('user:manage')
  );
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value === 'object') return value as T;
  try {
    return JSON.parse(String(value)) as T;
  } catch {
    return fallback;
  }
}

export async function listMotherOptions(user: AccessUser) {
  if (canReadAll(user)) {
    return query<Array<{ id: number; full_name: string; facility_id: number | null }>>(
      `SELECT u.id, u.full_name, u.facility_id
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1 AND r.code = 'mother'
       GROUP BY u.id, u.full_name, u.facility_id
       ORDER BY u.full_name`,
    );
  }

  if (!user.facilityId) return [];

  return query<Array<{ id: number; full_name: string; facility_id: number | null }>>(
    `SELECT u.id, u.full_name, u.facility_id
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE u.is_active = 1
       AND r.code = 'mother'
       AND u.facility_id = :facilityId
     GROUP BY u.id, u.full_name, u.facility_id
     ORDER BY u.full_name`,
    { facilityId: user.facilityId },
  );
}

export async function listIncidents(user: AccessUser) {
  const facilityClause = canReadAll(user)
    ? ''
    : ` AND (
         i.facility_id = :facilityId
         OR i.created_by = :userId
         OR i.mother_user_id = :userId
         OR i.assigned_caregiver_user_id = :userId
         OR i.mother_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       )`;

  return query(
    `SELECT i.*,
            mother.full_name AS mother_name,
            cp.full_name AS child_name,
            f.name AS facility_name,
            creator.full_name AS created_by_name,
            caregiver.full_name AS caregiver_name,
            ambulance_by.full_name AS ambulance_requested_by_name
     FROM incidents i
     LEFT JOIN users mother ON mother.id = i.mother_user_id
     LEFT JOIN child_profiles cp ON cp.id = i.child_id
     LEFT JOIN facilities f ON f.id = i.facility_id
     LEFT JOIN users creator ON creator.id = i.created_by
     LEFT JOIN users caregiver ON caregiver.id = i.assigned_caregiver_user_id
     LEFT JOIN users ambulance_by ON ambulance_by.id = i.ambulance_requested_by
     WHERE 1=1${facilityClause}
     ORDER BY i.occurred_at DESC, i.id DESC
     LIMIT 200`,
    { facilityId: user.facilityId, userId: user.id },
  );
}

export async function getIncidentById(id: number) {
  const rows = await query<Record<string, unknown>[]>(
    `SELECT i.*,
            mother.full_name AS mother_name,
            mother.phone AS mother_phone,
            cp.full_name AS child_name,
            f.name AS facility_name,
            creator.full_name AS created_by_name,
            caregiver.full_name AS caregiver_name,
            ambulance_by.full_name AS ambulance_requested_by_name
     FROM incidents i
     LEFT JOIN users mother ON mother.id = i.mother_user_id
     LEFT JOIN child_profiles cp ON cp.id = i.child_id
     LEFT JOIN facilities f ON f.id = i.facility_id
     LEFT JOIN users creator ON creator.id = i.created_by
     LEFT JOIN users caregiver ON caregiver.id = i.assigned_caregiver_user_id
     LEFT JOIN users ambulance_by ON ambulance_by.id = i.ambulance_requested_by
     WHERE i.id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createIncident(input: {
  category: IncidentCategory;
  severity: IncidentSeverity;
  title: string;
  description?: string | null;
  motherUserId?: number | null;
  childId?: number | null;
  pregnancyEpisodeId?: number | null;
  encounterId?: number | null;
  facilityId?: number | null;
  predictedFrom?: Record<string, unknown> | null;
  occurredAt?: string | null;
  createdBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO incidents (
       category, severity, status, title, description,
       mother_user_id, child_id, pregnancy_episode_id, encounter_id,
       facility_id, predicted_from_json, occurred_at, created_by, updated_by
     ) VALUES (?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.category,
      input.severity,
      input.title,
      input.description || null,
      input.motherUserId || null,
      input.childId || null,
      input.pregnancyEpisodeId || null,
      input.encounterId || null,
      input.facilityId || null,
      input.predictedFrom ? JSON.stringify(input.predictedFrom) : null,
      input.occurredAt ? new Date(input.occurredAt) : new Date(),
      input.createdBy,
      input.createdBy,
    ],
  );

  return result.insertId;
}

export async function updateIncident(input: {
  id: number;
  category?: IncidentCategory;
  status?: IncidentStatus;
  severity?: IncidentSeverity;
  title?: string;
  description?: string | null;
  motherUserId?: number | null;
  childId?: number | null;
  pregnancyEpisodeId?: number | null;
  encounterId?: number | null;
  facilityId?: number | null;
  occurredAt?: string | null;
  updatedBy: number;
}) {
  const current = await getIncidentById(input.id);
  if (!current) return false;

  const status = input.status ?? String(current.status);
  const resolvedAt =
    status === 'resolved' || status === 'closed'
      ? current.resolved_at || new Date()
      : null;

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE incidents
     SET category = ?,
         status = ?,
         severity = ?,
         title = ?,
         description = ?,
         mother_user_id = ?,
         child_id = ?,
         pregnancy_episode_id = ?,
         encounter_id = ?,
         facility_id = ?,
         occurred_at = ?,
         resolved_at = ?,
         updated_by = ?
     WHERE id = ?`,
    [
      input.category ?? current.category,
      status,
      input.severity ?? current.severity,
      input.title ?? current.title,
      input.description !== undefined ? input.description : current.description,
      input.motherUserId !== undefined
        ? input.motherUserId
        : current.mother_user_id,
      input.childId !== undefined ? input.childId : current.child_id,
      input.pregnancyEpisodeId !== undefined
        ? input.pregnancyEpisodeId
        : current.pregnancy_episode_id,
      input.encounterId !== undefined ? input.encounterId : current.encounter_id,
      input.facilityId !== undefined ? input.facilityId : current.facility_id,
      input.occurredAt
        ? new Date(input.occurredAt)
        : current.occurred_at,
      resolvedAt,
      input.updatedBy,
      input.id,
    ],
  );

  return result.affectedRows > 0;
}

export async function listPregnancyEpisodes(motherUserId: number) {
  return query(
    `SELECT pe.*,
            cp.full_name AS child_name,
            f.name AS facility_name
     FROM pregnancy_episodes pe
     LEFT JOIN child_profiles cp ON cp.id = pe.child_id
     LEFT JOIN facilities f ON f.id = pe.facility_id
     WHERE pe.mother_user_id = :motherUserId
     ORDER BY pe.created_at DESC`,
    { motherUserId },
  );
}

export async function getPregnancyEpisodeById(id: number) {
  const rows = await query<Record<string, unknown>[]>(
    `SELECT pe.*,
            mother.full_name AS mother_name,
            cp.full_name AS child_name,
            f.name AS facility_name
     FROM pregnancy_episodes pe
     JOIN users mother ON mother.id = pe.mother_user_id
     LEFT JOIN child_profiles cp ON cp.id = pe.child_id
     LEFT JOIN facilities f ON f.id = pe.facility_id
     WHERE pe.id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createPregnancyEpisode(input: {
  motherUserId: number;
  facilityId?: number | null;
  lmpDate?: string | null;
  eddDate?: string | null;
  gestationalWeeks?: number | null;
  gravida?: number | null;
  para?: number | null;
  notes?: string | null;
  createdBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO pregnancy_episodes (
       mother_user_id, facility_id, status, lmp_date, edd_date,
       gestational_weeks, gravida, para, notes, created_by, updated_by
     ) VALUES (?, ?, 'antenatal', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.motherUserId,
      input.facilityId || null,
      input.lmpDate || null,
      input.eddDate || null,
      input.gestationalWeeks ?? null,
      input.gravida ?? null,
      input.para ?? null,
      input.notes || null,
      input.createdBy,
      input.createdBy,
    ],
  );
  return result.insertId;
}

export async function markPregnancyDelivered(input: {
  id: number;
  childId?: number | null;
  deliveredAt?: string | null;
  notes?: string | null;
  updatedBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE pregnancy_episodes
     SET status = 'delivered',
         child_id = COALESCE(?, child_id),
         delivered_at = ?,
         notes = COALESCE(?, notes),
         updated_by = ?
     WHERE id = ?`,
    [
      input.childId || null,
      input.deliveredAt ? new Date(input.deliveredAt) : new Date(),
      input.notes || null,
      input.updatedBy,
      input.id,
    ],
  );
  return result.affectedRows > 0;
}

export async function listClinicalEntries(filters: {
  motherUserId?: number;
  pregnancyEpisodeId?: number;
  childId?: number;
  incidentId?: number;
}) {
  const clauses: string[] = [];
  const params: Record<string, number> = {};

  if (filters.motherUserId) {
    clauses.push('ce.mother_user_id = :motherUserId');
    params.motherUserId = filters.motherUserId;
  }
  if (filters.pregnancyEpisodeId) {
    clauses.push('ce.pregnancy_episode_id = :pregnancyEpisodeId');
    params.pregnancyEpisodeId = filters.pregnancyEpisodeId;
  }
  if (filters.childId) {
    clauses.push('ce.child_id = :childId');
    params.childId = filters.childId;
  }
  if (filters.incidentId) {
    clauses.push('ce.incident_id = :incidentId');
    params.incidentId = filters.incidentId;
  }

  if (clauses.length === 0) return [];

  return query(
    `SELECT ce.*,
            mother.full_name AS mother_name,
            cp.full_name AS child_name,
            f.name AS facility_name,
            creator.full_name AS created_by_name
     FROM clinical_entries ce
     JOIN users mother ON mother.id = ce.mother_user_id
     LEFT JOIN child_profiles cp ON cp.id = ce.child_id
     LEFT JOIN facilities f ON f.id = ce.facility_id
     LEFT JOIN users creator ON creator.id = ce.created_by
     WHERE ${clauses.join(' AND ')}
     ORDER BY ce.recorded_at DESC, ce.id DESC
     LIMIT 300`,
    params,
  );
}

export async function createClinicalEntry(input: {
  motherUserId: number;
  pregnancyEpisodeId?: number | null;
  childId?: number | null;
  incidentId?: number | null;
  phase: ClinicalPhase;
  entryType: ClinicalEntryType;
  title: string;
  notes?: string | null;
  findings?: Record<string, unknown> | null;
  recordedAt?: string | null;
  facilityId?: number | null;
  createdBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO clinical_entries (
       mother_user_id, pregnancy_episode_id, child_id, incident_id,
       phase, entry_type, title, notes, findings_json, recorded_at,
       facility_id, created_by, updated_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.motherUserId,
      input.pregnancyEpisodeId || null,
      input.childId || null,
      input.incidentId || null,
      input.phase,
      input.entryType,
      input.title,
      input.notes || null,
      input.findings ? JSON.stringify(input.findings) : null,
      input.recordedAt ? new Date(input.recordedAt) : new Date(),
      input.facilityId || null,
      input.createdBy,
      input.createdBy,
    ],
  );
  return result.insertId;
}

const COMPLICATION_SIGNS: Array<{
  key: string;
  title: string;
  severity: IncidentSeverity;
}> = [
  { key: 'severeHeadache', title: 'Severe headache', severity: 'high' },
  { key: 'blurredVision', title: 'Blurred vision', severity: 'high' },
  { key: 'convulsions', title: 'Convulsions', severity: 'critical' },
  { key: 'vaginalBleeding', title: 'Vaginal bleeding', severity: 'critical' },
  { key: 'severeAbdominalPain', title: 'Severe abdominal pain', severity: 'high' },
  { key: 'reducedFetalMovement', title: 'Reduced fetal movement', severity: 'high' },
  { key: 'fever', title: 'Fever in pregnancy', severity: 'medium' },
];

export async function buildPredictionSuggestions(motherUserId: number) {
  const encounters = await query<
    Array<{
      id: number;
      started_at: Date;
      symptoms_json: unknown;
      risk_level: string | null;
      recommended_action: string | null;
      score: number | null;
    }>
  >(
    `SELECT e.id, e.started_at, e.symptoms_json,
            rs.risk_level, rs.recommended_action, rs.score
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.patient_user_id = :motherUserId
       AND e.encounter_type = 'maternal'
     ORDER BY e.started_at DESC
     LIMIT 8`,
    { motherUserId },
  );

  const suggestions: Array<{
    category: IncidentCategory;
    severity: IncidentSeverity;
    title: string;
    description: string;
    encounterId: number | null;
    predictedFrom: Record<string, unknown>;
  }> = [];

  for (const encounter of encounters) {
    const symptoms = parseJson<Record<string, unknown>>(encounter.symptoms_json, {});
    const activeSigns = COMPLICATION_SIGNS.filter((sign) => Boolean(symptoms[sign.key]));

    for (const sign of activeSigns) {
      suggestions.push({
        category: sign.key === 'fever' ? 'sickness' : 'pregnancy_complication',
        severity: sign.severity,
        title: sign.title,
        description: `Suggested from maternal encounter #${encounter.id} on ${new Date(
          encounter.started_at,
        ).toLocaleString()}.`,
        encounterId: encounter.id,
        predictedFrom: {
          encounterId: encounter.id,
          riskLevel: encounter.risk_level,
          recommendedAction: encounter.recommended_action,
          score: encounter.score,
          symptom: sign.key,
          symptoms,
        },
      });
    }

    if (
      encounter.risk_level &&
      ['high', 'critical', 'emergency'].includes(encounter.risk_level) &&
      activeSigns.length === 0
    ) {
      suggestions.push({
        category: 'prediction',
        severity: encounter.risk_level === 'critical' ? 'critical' : 'high',
        title: `Elevated maternal risk (${encounter.risk_level})`,
        description: `Prediction from encounter #${encounter.id}: ${
          encounter.recommended_action || 'monitor closely'
        }.`,
        encounterId: encounter.id,
        predictedFrom: {
          encounterId: encounter.id,
          riskLevel: encounter.risk_level,
          recommendedAction: encounter.recommended_action,
          score: encounter.score,
          symptoms,
        },
      });
    }

    if (symptoms.isPregnant && Number(symptoms.gestationalWeeks || 0) >= 28) {
      suggestions.push({
        category: 'prediction',
        severity: 'medium',
        title: 'Third-trimester monitoring plan',
        description: `Mother reported ${symptoms.gestationalWeeks} weeks gestation in encounter #${encounter.id}. Continue antenatal checks until birth.`,
        encounterId: encounter.id,
        predictedFrom: {
          encounterId: encounter.id,
          gestationalWeeks: symptoms.gestationalWeeks,
          symptoms,
        },
      });
    }
  }

  const unique = new Map<string, (typeof suggestions)[number]>();
  for (const suggestion of suggestions) {
    const key = `${suggestion.category}:${suggestion.title}:${suggestion.encounterId}`;
    if (!unique.has(key)) unique.set(key, suggestion);
  }

  return {
    encountersReviewed: encounters.length,
    suggestions: Array.from(unique.values()).slice(0, 12),
  };
}

export async function listCaregiverOptions(user: AccessUser) {
  if (canReadAll(user)) {
    return query<Array<{ id: number; full_name: string; facility_id: number | null }>>(
      `SELECT u.id, u.full_name, u.facility_id
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1
         AND r.code IN ('caregiver', 'employee_staff')
       GROUP BY u.id, u.full_name, u.facility_id
       ORDER BY u.full_name`,
    );
  }

  if (!user.facilityId) {
    return query<Array<{ id: number; full_name: string; facility_id: number | null }>>(
      `SELECT u.id, u.full_name, u.facility_id
       FROM users u
       WHERE u.id = :userId AND u.is_active = 1`,
      { userId: user.id },
    );
  }

  return query<Array<{ id: number; full_name: string; facility_id: number | null }>>(
    `SELECT u.id, u.full_name, u.facility_id
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE u.is_active = 1
       AND r.code IN ('caregiver', 'employee_staff')
       AND (u.facility_id = :facilityId OR u.id = :userId)
     GROUP BY u.id, u.full_name, u.facility_id
     ORDER BY u.full_name`,
    { facilityId: user.facilityId, userId: user.id },
  );
}

/** Clinic responders who should get SOS / assistance push: nurses, facility staff, admins. */
export async function listNurseUserIds(facilityId: number | null) {
  if (facilityId) {
    const rows = await query<Array<{ id: number }>>(
      `SELECT DISTINCT u.id
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1
         AND r.code IN ('nurse_doctor', 'employee_staff', 'admin')
         AND (u.facility_id = :facilityId OR r.code = 'admin')`,
      { facilityId },
    );
    return rows.map((row) => row.id);
  }

  const rows = await query<Array<{ id: number }>>(
    `SELECT DISTINCT u.id
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE u.is_active = 1
       AND r.code IN ('nurse_doctor', 'employee_staff', 'admin')`,
  );
  return rows.map((row) => row.id);
}

export async function dispatchCaregiver(input: {
  incidentId: number;
  caregiverUserId: number;
  responseNotes?: string | null;
  updatedBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE incidents
     SET assigned_caregiver_user_id = ?,
         caregiver_dispatched_at = NOW(),
         nurse_notified_at = NOW(),
         status = CASE
           WHEN status IN ('resolved', 'closed') THEN status
           ELSE 'monitoring'
         END,
         response_notes = COALESCE(?, response_notes),
         updated_by = ?
     WHERE id = ?`,
    [
      input.caregiverUserId,
      input.responseNotes || null,
      input.updatedBy,
      input.incidentId,
    ],
  );
  return result.affectedRows > 0;
}

export async function requestAmbulance(input: {
  incidentId: number;
  ambulanceNotes?: string | null;
  requestedBy: number;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE incidents
     SET ambulance_requested_at = NOW(),
         ambulance_requested_by = ?,
         ambulance_notes = ?,
         status = CASE
           WHEN status IN ('resolved', 'closed') THEN status
           ELSE 'monitoring'
         END,
         severity = CASE
           WHEN severity IN ('critical') THEN severity
           ELSE 'critical'
         END,
         updated_by = ?
     WHERE id = ?`,
    [
      input.requestedBy,
      input.ambulanceNotes || null,
      input.requestedBy,
      input.incidentId,
    ],
  );
  return result.affectedRows > 0;
}
