import { assessRisk, type SymptomPayload } from '@clini_voice_ai/shared';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export async function createEncounter(input: {
  patientUserId: number;
  createdBy: number;
  facilityId: number | null;
  encounterType: 'maternal' | 'child' | 'general';
  inputMode: 'voice' | 'form' | 'mixed';
  symptoms: SymptomPayload;
  notes?: string;
  transcriptText?: string | null;
  nlpPredictedSymptoms?: SymptomPayload | null;
}) {
  const risk = assessRisk(input.symptoms);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [encResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO encounters
        (patient_user_id, created_by, facility_id, encounter_type, input_mode,
         symptoms_json, notes, transcript_text, nlp_predicted_symptoms_json,
         status, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        input.patientUserId,
        input.createdBy,
        input.facilityId,
        input.encounterType,
        input.inputMode,
        JSON.stringify(input.symptoms),
        input.notes || null,
        input.transcriptText || null,
        input.nlpPredictedSymptoms
          ? JSON.stringify(input.nlpPredictedSymptoms)
          : null,
        risk.recommendedAction === 'refer' ? 'referred' : 'completed',
      ],
    );

    const encounterId = encResult.insertId;

    await connection.query(
      `INSERT INTO risk_scores
        (encounter_id, model_version, risk_level, score, recommended_action, features_json, rationale)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        encounterId,
        risk.modelVersion,
        risk.riskLevel,
        risk.score,
        risk.recommendedAction,
        JSON.stringify(input.symptoms),
        risk.rationale,
      ],
    );

    let referralId: number | null = null;
    if (risk.recommendedAction === 'refer') {
      const { findDefaultReferralAssignee } = await import('./referralService');
      const assigneeId = await findDefaultReferralAssignee(input.facilityId);
      const [refResult] = await connection.query<ResultSetHeader>(
        `INSERT INTO referrals
          (encounter_id, created_by, facility_id, priority, reason, status,
           assigned_to_user_id, follow_up_at, transfer_facility_id,
           reviewed_by, reviewed_at, outcome_notes)
         VALUES (?, ?, ?, 'urgent', ?, ?,
                 ?, DATE_ADD(NOW(), INTERVAL 1 DAY), ?,
                 ?, NOW(), ?)`,
        [
          encounterId,
          input.createdBy,
          input.facilityId,
          risk.rationale,
          assigneeId ? 'accepted' : 'pending',
          assigneeId,
          input.facilityId,
          assigneeId,
          assigneeId
            ? 'Auto-assigned for clinical review and follow-up.'
            : null,
        ],
      );
      referralId = refResult.insertId;
    }

    await connection.commit();

    return {
      encounterId,
      referralId,
      risk,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function listEncountersForUser(user: {
  id: number;
  facilityId: number | null;
  permissions: string[];
}) {
  const select = `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score,
                         u.full_name AS patient_name
                  FROM encounters e
                  JOIN users u ON u.id = e.patient_user_id
                  LEFT JOIN risk_scores rs ON rs.encounter_id = e.id`;

  if (user.permissions.includes('patient:read_all')) {
    return query(
      `${select}
       ORDER BY e.started_at DESC
       LIMIT 100`,
    );
  }

  if (user.permissions.includes('encounter:read_facility') && user.facilityId) {
    return query(
      `${select}
       WHERE e.facility_id = :facilityId OR e.created_by = :userId
       ORDER BY e.started_at DESC
       LIMIT 100`,
      { facilityId: user.facilityId, userId: user.id },
    );
  }

  if (user.permissions.includes('encounter:read_linked')) {
    return query(
      `${select}
       WHERE e.patient_user_id IN (
         SELECT patient_user_id FROM patient_links
         WHERE linked_user_id = :userId AND status = 'active'
       ) OR e.patient_user_id = :userId OR e.created_by = :userId
       ORDER BY e.started_at DESC
       LIMIT 100`,
      { userId: user.id },
    );
  }

  return query(
    `${select}
     WHERE e.patient_user_id = :userId OR e.created_by = :userId
     ORDER BY e.started_at DESC
     LIMIT 100`,
    { userId: user.id },
  );
}

export async function listEncounterPatientOptions(user: {
  id: number;
  fullName: string;
  facilityId: number | null;
  permissions: string[];
}) {
  if (
    user.permissions.includes('user:manage') ||
    user.permissions.includes('patient:read_all')
  ) {
    return query<Array<{ id: number; full_name: string }>>(
      `SELECT u.id, u.full_name
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1
         AND r.code = 'mother'
       GROUP BY u.id, u.full_name
       ORDER BY u.full_name`,
    ).catch(() => []);
  }

  if (
    user.permissions.includes('patient:read_facility') ||
    user.permissions.includes('encounter:read_facility')
  ) {
    if (!user.facilityId) {
      return [];
    }

    return query<Array<{ id: number; full_name: string }>>(
      `SELECT u.id, u.full_name
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1
         AND u.facility_id = :facilityId
         AND r.code = 'mother'
       GROUP BY u.id, u.full_name
       ORDER BY u.full_name`,
      { facilityId: user.facilityId },
    ).catch(() => []);
  }

  if (
    user.permissions.includes('patient:read_linked') ||
    user.permissions.includes('encounter:read_linked') ||
    user.permissions.includes('patient:create')
  ) {
    return query<Array<{ id: number; full_name: string }>>(
      `SELECT DISTINCT u.id, u.full_name
       FROM users u
       JOIN patient_links pl ON pl.patient_user_id = u.id
       WHERE pl.linked_user_id = :userId
         AND pl.status = 'active'
         AND u.is_active = 1
       ORDER BY u.full_name`,
      { userId: user.id },
    ).catch(() => []);
  }

  return [{ id: user.id, full_name: user.fullName }];
}

type EncounterReferralOption = {
  id: number;
  encounter_type: string;
  status: string;
  started_at: Date;
  risk_level: string | null;
  recommended_action: string | null;
  patient_name: string;
  facility_name: string | null;
};

export async function listEncounterReferralOptions(user: {
  id: number;
  facilityId: number | null;
  permissions: string[];
}): Promise<EncounterReferralOption[]> {
  const select = `SELECT e.id, e.encounter_type, e.status, e.started_at,
                         rs.risk_level, rs.recommended_action,
                         u.full_name AS patient_name,
                         f.name AS facility_name
                  FROM encounters e
                  JOIN users u ON u.id = e.patient_user_id
                  LEFT JOIN facilities f ON f.id = e.facility_id
                  LEFT JOIN risk_scores rs ON rs.encounter_id = e.id`;

  if (user.permissions.includes('patient:read_all')) {
    return query<EncounterReferralOption[]>(
      `${select}
       ORDER BY e.started_at DESC
       LIMIT 100`,
    ).catch(() => []);
  }

  if (user.permissions.includes('encounter:read_facility') && user.facilityId) {
    return query<EncounterReferralOption[]>(
      `${select}
       WHERE e.facility_id = :facilityId OR e.created_by = :userId
       ORDER BY e.started_at DESC
       LIMIT 100`,
      { facilityId: user.facilityId, userId: user.id },
    ).catch(() => []);
  }

  if (user.permissions.includes('encounter:read_linked')) {
    return query<EncounterReferralOption[]>(
      `${select}
       WHERE e.patient_user_id IN (
         SELECT patient_user_id FROM patient_links
         WHERE linked_user_id = :userId AND status = 'active'
       ) OR e.patient_user_id = :userId OR e.created_by = :userId
       ORDER BY e.started_at DESC
       LIMIT 100`,
      { userId: user.id },
    ).catch(() => []);
  }

  return query<EncounterReferralOption[]>(
    `${select}
     WHERE e.patient_user_id = :userId OR e.created_by = :userId
     ORDER BY e.started_at DESC
     LIMIT 100`,
    { userId: user.id },
  ).catch(() => []);
}

export async function getEncounterById(id: number) {
  const rows = await query<Record<string, unknown>[]>(
    `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score, rs.rationale, rs.model_version
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function userCanAccessEncounter(
  user: {
    id: number;
    facilityId: number | null;
    permissions: string[];
  },
  encounter: Record<string, unknown>,
) {
  const patientUserId = Number(encounter.patient_user_id);
  const createdBy = Number(encounter.created_by);
  const facilityId =
    encounter.facility_id === null || encounter.facility_id === undefined
      ? null
      : Number(encounter.facility_id);

  if (user.permissions.includes('patient:read_all')) {
    return true;
  }

  if (
    user.permissions.includes('encounter:read_facility') &&
    user.facilityId &&
    (facilityId === user.facilityId || createdBy === user.id)
  ) {
    return true;
  }

  if (user.permissions.includes('encounter:read_linked')) {
    if (patientUserId === user.id || createdBy === user.id) {
      return true;
    }

    const linked = await query<{ count: number }[]>(
      `SELECT COUNT(*) AS count
       FROM patient_links
       WHERE linked_user_id = :userId
         AND patient_user_id = :patientUserId
         AND status = 'active'`,
      { userId: user.id, patientUserId },
    );
    return Number(linked[0]?.count || 0) > 0;
  }

  if (user.permissions.includes('encounter:read_own')) {
    return patientUserId === user.id || createdBy === user.id;
  }

  return false;
}
