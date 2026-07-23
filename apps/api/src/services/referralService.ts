import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export type RiskLevel = 'low' | 'medium' | 'high';
export type Disposition =
  | 'home_care'
  | 'observe'
  | 'refer'
  | 'admit'
  | 'discharged_home'
  | 'other';
export type OutcomeSource = 'clinician' | 'facility' | 'followup';

export interface ClinicalOutcomeInput {
  clinicianRiskLevel?: RiskLevel | null;
  finalDisposition?: Disposition | null;
  outcomeSource?: OutcomeSource;
  overrideReason?: string | null;
  outcomeNotes?: string | null;
}

export async function listReferrals(user: {
  id: number;
  facilityId: number | null;
  permissions: string[];
}) {
  if (user.permissions.includes('patient:read_all')) {
    return query(
      `SELECT r.*, e.patient_user_id, e.encounter_type,
              assigned.full_name AS assigned_to_name,
              tf.name AS transfer_facility_name
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       LEFT JOIN users assigned ON assigned.id = r.assigned_to_user_id
       LEFT JOIN facilities tf ON tf.id = r.transfer_facility_id
       ORDER BY r.created_at DESC
       LIMIT 100`,
    );
  }

  if (user.permissions.includes('referral:review') && user.facilityId) {
    return query(
      `SELECT r.*, e.patient_user_id, e.encounter_type,
              assigned.full_name AS assigned_to_name,
              tf.name AS transfer_facility_name
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       LEFT JOIN users assigned ON assigned.id = r.assigned_to_user_id
       LEFT JOIN facilities tf ON tf.id = r.transfer_facility_id
       WHERE r.facility_id = :facilityId OR r.created_by = :userId
       ORDER BY r.created_at DESC
       LIMIT 100`,
      { facilityId: user.facilityId, userId: user.id },
    );
  }

  return query(
    `SELECT r.*, e.patient_user_id, e.encounter_type,
            assigned.full_name AS assigned_to_name,
            tf.name AS transfer_facility_name
     FROM referrals r
     JOIN encounters e ON e.id = r.encounter_id
     LEFT JOIN users assigned ON assigned.id = r.assigned_to_user_id
     LEFT JOIN facilities tf ON tf.id = r.transfer_facility_id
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
            rs.model_version, rs.overridden AS risk_overridden,
            rs.override_risk_level, rs.override_reason AS risk_override_reason,
            eo.clinician_risk_level, eo.final_disposition, eo.outcome_source,
            eo.notes AS clinical_outcome_notes, eo.recorded_at AS outcome_recorded_at,
            assigned.full_name AS assigned_to_name,
            tf.name AS transfer_facility_name,
            f.name AS facility_name
     FROM referrals r
     JOIN encounters e ON e.id = r.encounter_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     LEFT JOIN encounter_outcomes eo ON eo.encounter_id = e.id
     LEFT JOIN users assigned ON assigned.id = r.assigned_to_user_id
     LEFT JOIN facilities tf ON tf.id = r.transfer_facility_id
     LEFT JOIN facilities f ON f.id = r.facility_id
     WHERE r.id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

async function upsertClinicalOutcome(input: {
  referralId: number;
  reviewerId: number;
  outcome: ClinicalOutcomeInput;
}) {
  const { clinicianRiskLevel, finalDisposition } = input.outcome;
  if (!clinicianRiskLevel || !finalDisposition) {
    return;
  }

  const referralRows = await query<Array<{ encounter_id: number; risk_level: string | null }>>(
    `SELECT r.encounter_id, rs.risk_level
     FROM referrals r
     LEFT JOIN risk_scores rs ON rs.encounter_id = r.encounter_id
     WHERE r.id = :referralId
     LIMIT 1`,
    { referralId: input.referralId },
  );
  const referral = referralRows[0];
  if (!referral) return;

  const modelRisk = (referral.risk_level as RiskLevel | null) || clinicianRiskLevel;
  const notes = input.outcome.outcomeNotes || input.outcome.overrideReason || null;
  const source = input.outcome.outcomeSource || 'clinician';

  await pool.query(
    `INSERT INTO encounter_outcomes
       (encounter_id, referral_id, model_risk_level, clinician_risk_level,
        final_disposition, outcome_source, recorded_by, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       referral_id = VALUES(referral_id),
       model_risk_level = VALUES(model_risk_level),
       clinician_risk_level = VALUES(clinician_risk_level),
       final_disposition = VALUES(final_disposition),
       outcome_source = VALUES(outcome_source),
       recorded_by = VALUES(recorded_by),
       notes = VALUES(notes),
       updated_at = CURRENT_TIMESTAMP`,
    [
      referral.encounter_id,
      input.referralId,
      modelRisk,
      clinicianRiskLevel,
      finalDisposition,
      source,
      input.reviewerId,
      notes,
    ],
  );

  const overridden = clinicianRiskLevel !== modelRisk ? 1 : 0;
  await pool.query(
    `UPDATE risk_scores
     SET overridden = ?,
         override_by = ?,
         override_reason = ?,
         override_risk_level = ?
     WHERE encounter_id = ?`,
    [
      overridden,
      input.reviewerId,
      input.outcome.overrideReason ||
        (overridden
          ? `Clinician labeled ${clinicianRiskLevel} (model ${modelRisk})`
          : null),
      overridden ? clinicianRiskLevel : null,
      referral.encounter_id,
    ],
  );
}

export async function reviewReferral(input: {
  referralId: number;
  reviewerId: number;
  status: 'accepted' | 'completed' | 'cancelled' | 'in_transit';
  outcomeNotes?: string;
  clinicalOutcome?: ClinicalOutcomeInput;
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

  if (result.affectedRows === 0) return false;

  if (input.clinicalOutcome) {
    await upsertClinicalOutcome({
      referralId: input.referralId,
      reviewerId: input.reviewerId,
      outcome: {
        ...input.clinicalOutcome,
        outcomeNotes: input.clinicalOutcome.outcomeNotes ?? input.outcomeNotes,
      },
    });
  }

  return true;
}

export async function updateReferralWorkflow(input: {
  referralId: number;
  reviewerId: number;
  status: 'pending' | 'accepted' | 'in_transit' | 'completed' | 'cancelled';
  priority: 'routine' | 'urgent' | 'emergency';
  assignedToUserId?: number | null;
  transferFacilityId?: number | null;
  followUpAt?: string | null;
  escalationReason?: string | null;
  workflowNotes?: string | null;
  outcomeNotes?: string | null;
  clinicalOutcome?: ClinicalOutcomeInput;
}) {
  const escalatedAt = input.escalationReason ? 'NOW()' : 'NULL';
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE referrals
     SET status = ?,
         priority = ?,
         reviewed_by = ?,
         assigned_to_user_id = ?,
         transfer_facility_id = ?,
         follow_up_at = ?,
         escalated_at = ${escalatedAt},
         escalation_reason = ?,
         workflow_notes = ?,
         outcome_notes = ?,
         reviewed_at = CASE
           WHEN status <> ? OR reviewed_at IS NULL THEN NOW()
           ELSE reviewed_at
         END,
         closed_at = CASE
           WHEN ? IN ('completed', 'cancelled') THEN NOW()
           ELSE NULL
         END
     WHERE id = ?`,
    [
      input.status,
      input.priority,
      input.reviewerId,
      input.assignedToUserId || null,
      input.transferFacilityId || null,
      input.followUpAt || null,
      input.escalationReason || null,
      input.workflowNotes || null,
      input.outcomeNotes || null,
      input.status,
      input.status,
      input.referralId,
    ],
  );

  if (result.affectedRows === 0) return false;

  if (input.clinicalOutcome) {
    await upsertClinicalOutcome({
      referralId: input.referralId,
      reviewerId: input.reviewerId,
      outcome: {
        ...input.clinicalOutcome,
        outcomeNotes: input.clinicalOutcome.outcomeNotes ?? input.outcomeNotes,
      },
    });
  }

  return true;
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
