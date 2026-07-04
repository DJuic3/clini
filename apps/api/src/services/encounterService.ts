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
}) {
  const risk = assessRisk(input.symptoms);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [encResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO encounters
        (patient_user_id, created_by, facility_id, encounter_type, input_mode, symptoms_json, notes, status, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        input.patientUserId,
        input.createdBy,
        input.facilityId,
        input.encounterType,
        input.inputMode,
        JSON.stringify(input.symptoms),
        input.notes || null,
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
      const [refResult] = await connection.query<ResultSetHeader>(
        `INSERT INTO referrals
          (encounter_id, created_by, facility_id, priority, reason, status)
         VALUES (?, ?, ?, 'urgent', ?, 'pending')`,
        [
          encounterId,
          input.createdBy,
          input.facilityId,
          risk.rationale,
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
  if (user.permissions.includes('patient:read_all')) {
    return query(
      `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score
       FROM encounters e
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
       ORDER BY e.started_at DESC
       LIMIT 100`,
    );
  }

  if (user.permissions.includes('encounter:read_facility') && user.facilityId) {
    return query(
      `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score
       FROM encounters e
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
       WHERE e.facility_id = :facilityId OR e.created_by = :userId
       ORDER BY e.started_at DESC
       LIMIT 100`,
      { facilityId: user.facilityId, userId: user.id },
    );
  }

  if (user.permissions.includes('encounter:read_linked')) {
    return query(
      `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score
       FROM encounters e
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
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
    `SELECT e.*, rs.risk_level, rs.recommended_action, rs.score
     FROM encounters e
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.patient_user_id = :userId OR e.created_by = :userId
     ORDER BY e.started_at DESC
     LIMIT 100`,
    { userId: user.id },
  );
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
