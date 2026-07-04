import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export async function listReferrals(user: {
  id: number;
  facilityId: number | null;
  permissions: string[];
}) {
  if (user.permissions.includes('patient:read_all')) {
    return query(
      `SELECT r.*, e.patient_user_id, e.encounter_type
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       ORDER BY r.created_at DESC
       LIMIT 100`,
    );
  }

  if (user.permissions.includes('referral:review') && user.facilityId) {
    return query(
      `SELECT r.*, e.patient_user_id, e.encounter_type
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       WHERE r.facility_id = :facilityId OR r.created_by = :userId
       ORDER BY r.created_at DESC
       LIMIT 100`,
      { facilityId: user.facilityId, userId: user.id },
    );
  }

  return query(
    `SELECT r.*, e.patient_user_id, e.encounter_type
     FROM referrals r
     JOIN encounters e ON e.id = r.encounter_id
     WHERE r.created_by = :userId OR e.patient_user_id = :userId
     ORDER BY r.created_at DESC
     LIMIT 100`,
    { userId: user.id },
  );
}

export async function getReferralById(id: number) {
  const rows = await query<Record<string, unknown>[]>(
    `SELECT r.*, e.patient_user_id, e.created_by AS encounter_created_by,
            e.encounter_type, e.input_mode, e.status AS encounter_status,
            e.symptoms_json, e.notes AS encounter_notes, e.started_at,
            rs.risk_level, rs.score, rs.recommended_action, rs.rationale,
            rs.model_version
     FROM referrals r
     JOIN encounters e ON e.id = r.encounter_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE r.id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function reviewReferral(input: {
  referralId: number;
  reviewerId: number;
  status: 'accepted' | 'completed' | 'cancelled';
  outcomeNotes?: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE referrals
     SET status = ?, reviewed_by = ?, outcome_notes = ?,
         reviewed_at = NOW(),
         closed_at = CASE WHEN ? IN ('completed', 'cancelled') THEN NOW() ELSE closed_at END
     WHERE id = ?`,
    [
      input.status,
      input.reviewerId,
      input.outcomeNotes || null,
      input.status,
      input.referralId,
    ],
  );

  return result.affectedRows > 0;
}

export async function createManualReferral(input: {
  encounterId: number;
  createdBy: number;
  facilityId: number | null;
  priority: 'routine' | 'urgent' | 'emergency';
  reason: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO referrals (encounter_id, created_by, facility_id, priority, reason, status)
     VALUES (?, ?, ?, ?, ?, 'pending')`,
    [
      input.encounterId,
      input.createdBy,
      input.facilityId,
      input.priority,
      input.reason,
    ],
  );

  await pool.query(
    `UPDATE encounters SET status = 'referred' WHERE id = ?`,
    [input.encounterId],
  );

  return result.insertId;
}
