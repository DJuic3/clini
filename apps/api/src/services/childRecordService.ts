import type { ResultSetHeader } from 'mysql2';
import { isPlaceholderChildName } from '@clini_voice_ai/shared';
import { pool, query } from '../config/db';
import { getCaregiverWardIds } from './wardService';

export { isPlaceholderChildName };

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
  facility_id: number | null;
  ward_id?: number | null;
  ward_name?: string | null;
  full_name: string;
  date_of_birth: Date;
  sex: 'male' | 'female';
  birth_weight_kg: string | null;
  birth_height_cm: string | null;
  place_of_birth: string;
  place_of_birth_name: string | null;
  multiple_birth_type: string;
  birth_order: number | null;
  current_address: string | null;
  current_location: string | null;
  notes: string | null;
  profile_confirmed_at: Date | null;
  facility_name: string | null;
  guardian_names: string | null;
  mother_name: string | null;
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
  email?: string | null;
  relationship: string | null;
  is_primary?: number;
  identity_type?: string | null;
  lives_with_child?: number;
  has_medical_decision_authority?: number;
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

export interface ChildIdentity {
  childName: string | null;
  motherName: string | null;
  fatherName: string | null;
  nameConfirmed: boolean;
}

export function guardianNameByRelationships(
  guardians: Array<{ full_name?: string; relationship?: string | null }>,
  relationships: string[],
) {
  const wanted = new Set(relationships.map((relationship) => relationship.toLowerCase()));
  for (const guardian of guardians) {
    const relationship = String(guardian.relationship || '').toLowerCase();
    if (wanted.has(relationship) && guardian.full_name) {
      return guardian.full_name;
    }
  }
  return null;
}

export function childNameFromSymptoms(symptoms: Record<string, unknown>) {
  for (const key of ['childName', 'child_name', 'infantName', 'infant_name', 'name']) {
    const value = symptoms[key];
    if (typeof value === 'string' && value.trim() && !isPlaceholderChildName(value)) {
      return value.trim();
    }
  }
  return null;
}

export async function getLinkedChildProfileForEncounter(encounterId: number) {
  const rows = await query<{ child_id: number; full_name: string }[]>(
    `SELECT cp.id AS child_id, cp.full_name
     FROM child_encounter_links cel
     JOIN child_profiles cp ON cp.id = cel.child_id
     WHERE cel.encounter_id = :encounterId
     LIMIT 1`,
    { encounterId },
  ).catch(() => []);
  return rows[0] || null;
}

export async function getLinkedChildNamesForEncounters(encounterIds: number[]) {
  if (encounterIds.length === 0) {
    return new Map<number, string>();
  }

  const placeholders = encounterIds.map(() => '?').join(', ');
  const rows = await query<Array<{ encounter_id: number; full_name: string }>>(
    `SELECT cel.encounter_id, cp.full_name
     FROM child_encounter_links cel
     JOIN child_profiles cp ON cp.id = cel.child_id
     WHERE cel.encounter_id IN (${placeholders})`,
    encounterIds,
  ).catch(() => []);

  return new Map(rows.map((row) => [row.encounter_id, row.full_name]));
}

export async function getLatestLinkedEncountersForProfiles(profileIds: number[]) {
  if (profileIds.length === 0) {
    return new Map<
      number,
      { encounterId: number; riskLevel: string | null; startedAt: Date }
    >();
  }

  const placeholders = profileIds.map(() => '?').join(', ');
  const rows = await query<
    Array<{
      child_id: number;
      encounter_id: number;
      started_at: Date;
      risk_level: string | null;
    }>
  >(
    `SELECT cel.child_id, e.id AS encounter_id, e.started_at, rs.risk_level
     FROM child_encounter_links cel
     JOIN encounters e ON e.id = cel.encounter_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE cel.child_id IN (${placeholders})
     ORDER BY e.started_at DESC`,
    profileIds,
  ).catch(() => []);

  const map = new Map<
    number,
    { encounterId: number; riskLevel: string | null; startedAt: Date }
  >();
  for (const row of rows) {
    if (!map.has(row.child_id)) {
      map.set(row.child_id, {
        encounterId: row.encounter_id,
        riskLevel: row.risk_level,
        startedAt: row.started_at,
      });
    }
  }
  return map;
}

export async function getUserFullName(userId: number) {
  const rows = await query<{ full_name: string }[]>(
    `SELECT full_name FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  return rows[0]?.full_name || null;
}

export function resolveProfileChildIdentity(
  profile: { full_name: string; patient_user_id?: number | null },
  guardians: GuardianRow[],
  motherUserName?: string | null,
): ChildIdentity {
  const motherName =
    guardianNameByRelationships(guardians, ['mother']) || motherUserName || null;
  const fatherName = guardianNameByRelationships(guardians, ['father']);
  const childName = isPlaceholderChildName(profile.full_name) ? null : profile.full_name;

  return {
    childName,
    motherName,
    fatherName,
    nameConfirmed: Boolean(childName),
  };
}

export function resolveEncounterChildIdentity(
  encounter: ChildEncounterCaseRow,
  guardians: GuardianRow[],
  linkedProfile?: { full_name: string } | null,
): ChildIdentity {
  const symptoms = parseSymptoms(encounter.symptoms_json);
  const motherName = encounter.patient_name;
  const fatherName = guardianNameByRelationships(guardians, ['father', 'spouse']);
  const childName =
    (linkedProfile?.full_name && !isPlaceholderChildName(linkedProfile.full_name)
      ? linkedProfile.full_name
      : null) || childNameFromSymptoms(symptoms);

  return {
    childName,
    motherName,
    fatherName,
    nameConfirmed: Boolean(childName),
  };
}

function cleanInput(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  );
}

function setClause(input: Record<string, unknown>) {
  return Object.keys(input)
    .map((key) => `${key} = :${key}`)
    .join(', ');
}

function estimatedDobFromSymptoms(symptoms: Record<string, unknown> | string | null) {
  const parsed = parseSymptoms(symptoms);
  const ageYears =
    typeof parsed.ageYears === 'number' && Number.isFinite(parsed.ageYears)
      ? parsed.ageYears
      : 0;
  const date = new Date();
  date.setFullYear(date.getFullYear() - Math.max(0, Math.min(5, ageYears)));
  return date.toISOString().slice(0, 10);
}

export async function listChildProfiles(options?: {
  wardIds?: number[];
  facilityId?: number | null;
}) {
  const wardIds = (options?.wardIds || []).filter((id) => Number.isFinite(id) && id > 0);
  const facilityId =
    options?.facilityId != null && Number.isFinite(options.facilityId) && options.facilityId > 0
      ? Number(options.facilityId)
      : null;

  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (wardIds.length > 0) {
    clauses.push('FIND_IN_SET(COALESCE(cp.ward_id, pu.ward_id), :wardIdsCsv)');
    params.wardIdsCsv = wardIds.join(',');
  } else if (facilityId != null) {
    clauses.push(
      '(cp.facility_id = :facilityId OR pu.facility_id = :facilityId OR w.facility_id = :facilityId)',
    );
    params.facilityId = facilityId;
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  return query<ChildProfileRow[]>(
    `SELECT cp.id, cp.system_child_id, cp.patient_user_id, cp.facility_id, cp.ward_id,
            cp.full_name,
            cp.date_of_birth, cp.sex, cp.birth_weight_kg, cp.birth_height_cm,
            cp.place_of_birth, cp.place_of_birth_name, cp.multiple_birth_type,
            cp.birth_order, cp.current_address, cp.current_location, cp.notes,
            cp.profile_confirmed_at,
            f.name AS facility_name,
            MAX(w.name) AS ward_name,
            GROUP_CONCAT(DISTINCT cg.full_name) AS guardian_names,
            COALESCE(
              NULLIF(
                GROUP_CONCAT(
                  DISTINCT CASE WHEN cgl.relationship = 'mother' THEN cg.full_name END
                ),
                ''
              ),
              MAX(pu.full_name)
            ) AS mother_name,
            GROUP_CONCAT(DISTINCT crf.flag_label) AS active_risk_flags
     FROM child_profiles cp
     LEFT JOIN facilities f ON f.id = cp.facility_id
     LEFT JOIN users pu ON pu.id = cp.patient_user_id
     LEFT JOIN wards w ON w.id = COALESCE(cp.ward_id, pu.ward_id)
     LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
     LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
     LEFT JOIN child_risk_flags crf ON crf.child_id = cp.id AND crf.status = 'active'
     ${where}
     GROUP BY cp.id
     ORDER BY cp.created_at DESC
     LIMIT 200`,
    Object.keys(params).length ? params : undefined,
  ).catch(() => []);
}

/** Children visible to a caregiver: assigned wards first, else facility. */
export async function getChildProfilesForCaregiverScope(input: {
  caregiverUserId: number;
  facilityId?: number | null;
}) {
  const wardIds = await getCaregiverWardIds(input.caregiverUserId);
  if (wardIds.length > 0) {
    return listChildProfiles({ wardIds });
  }
  if (input.facilityId != null && input.facilityId > 0) {
    return listChildProfiles({ facilityId: input.facilityId });
  }
  return [];
}

export async function createChildProfile(input: {
  patient_user_id?: number | null;
  facility_id?: number | null;
  ward_id?: number | null;
  full_name: string;
  date_of_birth: string;
  sex: 'male' | 'female';
  birth_weight_kg?: number | null;
  birth_height_cm?: number | null;
  place_of_birth?: string;
  place_of_birth_name?: string | null;
  multiple_birth_type?: string;
  birth_order?: number | null;
  current_address?: string | null;
  current_location?: string | null;
  notes?: string | null;
  created_by_user_id: number;
}) {
  let wardId = input.ward_id || null;
  let facilityId = input.facility_id || null;
  if (input.patient_user_id) {
    const mother = await query<Array<{ ward_id: number | null; facility_id: number | null }>>(
      `SELECT ward_id, facility_id FROM users WHERE id = :id LIMIT 1`,
      { id: input.patient_user_id },
    );
    if (mother[0]) {
      wardId = wardId || mother[0].ward_id || null;
      facilityId = facilityId || mother[0].facility_id || null;
    }
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO child_profiles (
       patient_user_id, facility_id, ward_id, full_name, date_of_birth, sex,
       birth_weight_kg, birth_height_cm, place_of_birth, place_of_birth_name,
       multiple_birth_type, birth_order, current_address, current_location,
       notes, created_by_user_id
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.patient_user_id || null,
      facilityId,
      wardId,
      input.full_name,
      input.date_of_birth,
      input.sex,
      input.birth_weight_kg || null,
      input.birth_height_cm || null,
      input.place_of_birth || 'unknown',
      input.place_of_birth_name || null,
      input.multiple_birth_type || 'singleton',
      input.birth_order || null,
      input.current_address || null,
      input.current_location || null,
      input.notes || null,
      input.created_by_user_id,
    ],
  );

  return result.insertId;
}

export async function updateChildProfile(
  childId: number,
  input: {
    patient_user_id?: number | null;
    facility_id?: number | null;
    full_name: string;
    date_of_birth: string;
    sex: 'male' | 'female';
    birth_weight_kg?: number | null;
    birth_height_cm?: number | null;
    place_of_birth?: string;
    place_of_birth_name?: string | null;
    multiple_birth_type?: string;
    birth_order?: number | null;
    current_address?: string | null;
    current_location?: string | null;
    notes?: string | null;
    updated_by_user_id: number;
  },
) {
  const data = cleanInput(input);
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE child_profiles SET ${setClause(data)} WHERE id = :childId`,
    { ...data, childId },
  );
  return result.affectedRows > 0;
}

export async function confirmChildProfile(childId: number, updatedByUserId: number) {
  const [result] = await pool.query(
    `UPDATE child_profiles
     SET profile_confirmed_at = NOW(), updated_by_user_id = ?
     WHERE id = ?`,
    [updatedByUserId, childId],
  );
  return Number((result as { affectedRows?: number }).affectedRows || 0) > 0;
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
    `SELECT cp.id, cp.system_child_id, cp.patient_user_id, cp.facility_id,
            cp.full_name,
            cp.date_of_birth, cp.sex, cp.birth_weight_kg, cp.birth_height_cm,
            cp.place_of_birth, cp.place_of_birth_name, cp.multiple_birth_type,
            cp.birth_order, cp.current_address, cp.current_location, cp.notes,
            cp.profile_confirmed_at,
            f.name AS facility_name,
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

export type GuardianScheduleItem = {
  id: string;
  kind: 'immunization' | 'appointment' | 'clinic_visit';
  childId: number;
  childName: string;
  title: string;
  subtitle: string | null;
  status: string;
  dueAt: string;
  overdue: boolean;
  facilityName: string | null;
  notes: string | null;
  detailLabel: string | null;
  guidance: string;
};

function toDueAtIso(value: string | Date | null | undefined): string {
  if (value == null) return '';
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  const raw = String(value).trim();
  if (!raw) return '';
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime()) && /[A-Za-z]{3} /.test(raw)) {
    return parsed.toISOString();
  }
  return raw;
}

function scheduleGuidance(
  kind: GuardianScheduleItem['kind'],
  overdue: boolean,
): string {
  if (kind === 'immunization') {
    return overdue
      ? 'This vaccine is overdue. Take your child to the clinic as soon as you can, and bring the child health card.'
      : 'Bring your child health card to the clinic on the due date. Mild fever after a vaccine can happen — give cool fluids and dress lightly.';
  }
  if (kind === 'appointment') {
    return overdue
      ? 'This clinic visit is overdue. Please go to the clinic soon so your child can be checked.'
      : 'Arrive a little early if you can. Bring your child health card and any medicines your child is taking.';
  }
  return overdue
    ? 'This return visit is overdue. Go back to the clinic so staff can check your child’s progress.'
    : 'This is a planned return visit. Bring your child health card and follow any advice from the last clinic visit.';
}

/** Upcoming / overdue vaccines, appointments, and next clinic visits for a guardian. */
export async function getGuardianChildSchedule(
  userId: number,
  options: { daysAhead?: number; childIds?: number[] } = {},
): Promise<GuardianScheduleItem[]> {
  const daysAhead = options.daysAhead ?? 30;
  const childIds = (options.childIds || [])
    .map(Number)
    .filter((id) => Number.isFinite(id) && id > 0);

  // Empty explicit child scope → no schedule rows (e.g. caregiver with no wards).
  if (options.childIds && childIds.length === 0) {
    return [];
  }

  const accessClause = childIds.length
    ? `cp.id IN (${childIds.map((_, i) => `:cid${i}`).join(', ')})`
    : `(
           cp.patient_user_id = :userId
           OR EXISTS (
             SELECT 1
             FROM child_guardian_links cgl
             JOIN child_guardians cg ON cg.id = cgl.guardian_id
             WHERE cgl.child_id = cp.id AND cg.linked_user_id = :userId
           )
         )`;
  const accessParams: Record<string, unknown> = childIds.length
    ? Object.fromEntries(childIds.map((id, i) => [`cid${i}`, id]))
    : { userId };
  const queryParams = { ...accessParams, daysAhead };

  const [immunizations, appointments, clinicVisits] = await Promise.all([
    query<
      {
        id: number;
        child_id: number;
        child_name: string;
        vaccine_type: string;
        dose_label: string | null;
        status: string;
        due_at: string;
        notes: string | null;
        facility_name: string | null;
      }[]
    >(
      `SELECT cir.id, cir.child_id, cp.full_name AS child_name,
              cir.vaccine_type, cir.dose_label, cir.status,
              cir.next_scheduled_date AS due_at, cir.notes,
              f.name AS facility_name
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       LEFT JOIN facilities f ON f.id = COALESCE(cir.facility_id, cp.facility_id)
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date <= DATE_ADD(CURDATE(), INTERVAL :daysAhead DAY)
         AND ${accessClause}
       ORDER BY cir.next_scheduled_date ASC
       LIMIT 60`,
      queryParams,
    ).catch(() => []),
    query<
      {
        id: number;
        child_id: number;
        child_name: string;
        appointment_type: string;
        purpose: string | null;
        status: string;
        due_at: string;
        notes: string | null;
        facility_name: string | null;
      }[]
    >(
      `SELECT ca.id, ca.child_id, cp.full_name AS child_name,
              ca.appointment_type, ca.purpose, ca.status,
              ca.scheduled_at AS due_at, ca.notes,
              f.name AS facility_name
       FROM child_appointments ca
       JOIN child_profiles cp ON cp.id = ca.child_id
       LEFT JOIN facilities f ON f.id = COALESCE(ca.facility_id, cp.facility_id)
       WHERE ca.status IN ('scheduled', 'rescheduled')
         AND ca.scheduled_at IS NOT NULL
         AND DATE(ca.scheduled_at) <= DATE_ADD(CURDATE(), INTERVAL :daysAhead DAY)
         AND ${accessClause}
       ORDER BY ca.scheduled_at ASC
       LIMIT 60`,
      queryParams,
    ).catch(() => []),
    query<
      {
        id: number;
        child_id: number;
        child_name: string;
        visit_type: string;
        due_at: string;
        notes: string | null;
        plan: string | null;
        facility_name: string | null;
      }[]
    >(
      `SELECT ccv.id, ccv.child_id, cp.full_name AS child_name,
              ccv.visit_type, ccv.next_visit_date AS due_at,
              ccv.notes, ccv.plan, f.name AS facility_name
       FROM child_clinic_visits ccv
       JOIN child_profiles cp ON cp.id = ccv.child_id
       LEFT JOIN facilities f ON f.id = COALESCE(ccv.facility_id, cp.facility_id)
       WHERE ccv.next_visit_date IS NOT NULL
         AND ccv.next_visit_date <= DATE_ADD(CURDATE(), INTERVAL :daysAhead DAY)
         AND ${accessClause}
       ORDER BY ccv.next_visit_date ASC
       LIMIT 60`,
      queryParams,
    ).catch(() => []),
  ]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const items: GuardianScheduleItem[] = [
    ...immunizations.map((row) => {
      const due = new Date(row.due_at);
      const overdue = !Number.isNaN(due.getTime()) && due < today;
      const dose = row.dose_label ? ` (${row.dose_label})` : '';
      return {
        id: `immunization-${row.id}`,
        kind: 'immunization' as const,
        childId: Number(row.child_id),
        childName: row.child_name,
        title: `${row.vaccine_type}${dose}`,
        subtitle: overdue ? 'Immunization overdue' : 'Scheduled immunization',
        status: row.status,
        dueAt: toDueAtIso(row.due_at),
        overdue,
        facilityName: row.facility_name,
        notes: row.notes,
        detailLabel: row.dose_label,
        guidance: scheduleGuidance('immunization', overdue),
      };
    }),
    ...appointments.map((row) => {
      const due = new Date(row.due_at);
      const overdue = !Number.isNaN(due.getTime()) && due < today;
      return {
        id: `appointment-${row.id}`,
        kind: 'appointment' as const,
        childId: Number(row.child_id),
        childName: row.child_name,
        title: row.purpose || row.appointment_type.replace(/_/g, ' '),
        subtitle: overdue ? 'Clinic visit overdue' : 'Upcoming clinic visit',
        status: row.status,
        dueAt: toDueAtIso(row.due_at),
        overdue,
        facilityName: row.facility_name,
        notes: row.notes,
        detailLabel: row.appointment_type.replace(/_/g, ' '),
        guidance: scheduleGuidance('appointment', overdue),
      };
    }),
    ...clinicVisits.map((row) => {
      const due = new Date(row.due_at);
      const overdue = !Number.isNaN(due.getTime()) && due < today;
      return {
        id: `clinic-visit-${row.id}`,
        kind: 'clinic_visit' as const,
        childId: Number(row.child_id),
        childName: row.child_name,
        title: `${row.visit_type.replace(/_/g, ' ')} follow-up`,
        subtitle: overdue ? 'Return visit overdue' : 'Next clinic visit',
        status: overdue ? 'overdue' : 'scheduled',
        dueAt: toDueAtIso(row.due_at),
        overdue,
        facilityName: row.facility_name,
        notes: row.notes || row.plan,
        detailLabel: row.visit_type.replace(/_/g, ' '),
        guidance: scheduleGuidance('clinic_visit', overdue),
      };
    }),
  ];

  return items.sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
  );
}

async function resolveScheduleChildIds(
  userId: number,
  options: { caregiverScope?: boolean; facilityId?: number | null } = {},
): Promise<number[] | undefined> {
  if (!options.caregiverScope) return undefined;
  const children = await getChildProfilesForCaregiverScope({
    caregiverUserId: userId,
    facilityId: options.facilityId,
  });
  return children.map((child) => Number(child.id));
}

export async function getGuardianScheduleItem(
  userId: number,
  itemId: string,
  options: { caregiverScope?: boolean; facilityId?: number | null } = {},
): Promise<GuardianScheduleItem | null> {
  const rawId = decodeURIComponent(String(itemId || '').trim());
  const match = /^(immunization|appointment|clinic-visit)-(\d+)$/i.exec(rawId);
  if (!match) {
    // Fallback for older clients: scan upcoming schedule window.
    const childIds = await resolveScheduleChildIds(userId, options);
    const items = await getGuardianChildSchedule(userId, {
      daysAhead: 365,
      childIds,
    });
    return items.find((item) => item.id === rawId) ?? null;
  }

  const kindKey = match[1].toLowerCase();
  const recordId = Number(match[2]);
  if (!Number.isFinite(recordId) || recordId <= 0) return null;

  const childIds = await resolveScheduleChildIds(userId, options);
  // Empty caregiver scope → no access.
  if (options.caregiverScope && childIds && childIds.length === 0) {
    return null;
  }

  const accessClause = childIds && childIds.length
    ? `cp.id IN (${childIds.map((_, i) => `:cid${i}`).join(', ')})`
    : `(
           cp.patient_user_id = :userId
           OR EXISTS (
             SELECT 1
             FROM child_guardian_links cgl
             JOIN child_guardians cg ON cg.id = cgl.guardian_id
             WHERE cgl.child_id = cp.id AND cg.linked_user_id = :userId
           )
         )`;
  const accessParams: Record<string, unknown> = childIds && childIds.length
    ? Object.fromEntries(childIds.map((id, i) => [`cid${i}`, id]))
    : { userId };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (kindKey === 'immunization') {
    const rows = await query<
      {
        id: number;
        child_id: number;
        child_name: string;
        vaccine_type: string;
        dose_label: string | null;
        status: string;
        due_at: string;
        notes: string | null;
        facility_name: string | null;
      }[]
    >(
      `SELECT cir.id, cir.child_id, cp.full_name AS child_name,
              cir.vaccine_type, cir.dose_label, cir.status,
              cir.next_scheduled_date AS due_at, cir.notes,
              f.name AS facility_name
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       LEFT JOIN facilities f ON f.id = COALESCE(cir.facility_id, cp.facility_id)
       WHERE cir.id = :recordId
         AND ${accessClause}
       LIMIT 1`,
      { ...accessParams, recordId },
    ).catch(() => []);
    const row = rows[0];
    if (!row?.due_at) return null;
    const due = new Date(row.due_at);
    const overdue = !Number.isNaN(due.getTime()) && due < today;
    const dose = row.dose_label ? ` (${row.dose_label})` : '';
    return {
      id: `immunization-${row.id}`,
      kind: 'immunization',
      childId: Number(row.child_id),
      childName: row.child_name,
      title: `${row.vaccine_type}${dose}`,
      subtitle: overdue ? 'Immunization overdue' : 'Scheduled immunization',
      status: row.status,
      dueAt: toDueAtIso(row.due_at),
      overdue,
      facilityName: row.facility_name,
      notes: row.notes,
      detailLabel: row.dose_label,
      guidance: scheduleGuidance('immunization', overdue),
    };
  }

  if (kindKey === 'appointment') {
    const rows = await query<
      {
        id: number;
        child_id: number;
        child_name: string;
        appointment_type: string;
        purpose: string | null;
        status: string;
        due_at: string;
        notes: string | null;
        facility_name: string | null;
      }[]
    >(
      `SELECT ca.id, ca.child_id, cp.full_name AS child_name,
              ca.appointment_type, ca.purpose, ca.status,
              ca.scheduled_at AS due_at, ca.notes,
              f.name AS facility_name
       FROM child_appointments ca
       JOIN child_profiles cp ON cp.id = ca.child_id
       LEFT JOIN facilities f ON f.id = COALESCE(ca.facility_id, cp.facility_id)
       WHERE ca.id = :recordId
         AND ${accessClause}
       LIMIT 1`,
      { ...accessParams, recordId },
    ).catch(() => []);
    const row = rows[0];
    if (!row?.due_at) return null;
    const due = new Date(row.due_at);
    const overdue = !Number.isNaN(due.getTime()) && due < today;
    return {
      id: `appointment-${row.id}`,
      kind: 'appointment',
      childId: Number(row.child_id),
      childName: row.child_name,
      title: row.purpose || row.appointment_type.replace(/_/g, ' '),
      subtitle: overdue ? 'Clinic visit overdue' : 'Upcoming clinic visit',
      status: row.status,
      dueAt: toDueAtIso(row.due_at),
      overdue,
      facilityName: row.facility_name,
      notes: row.notes,
      detailLabel: row.appointment_type.replace(/_/g, ' '),
      guidance: scheduleGuidance('appointment', overdue),
    };
  }

  const rows = await query<
    {
      id: number;
      child_id: number;
      child_name: string;
      visit_type: string;
      due_at: string;
      notes: string | null;
      plan: string | null;
      facility_name: string | null;
    }[]
  >(
    `SELECT ccv.id, ccv.child_id, cp.full_name AS child_name,
            ccv.visit_type, ccv.next_visit_date AS due_at,
            ccv.notes, ccv.plan, f.name AS facility_name
     FROM child_clinic_visits ccv
     JOIN child_profiles cp ON cp.id = ccv.child_id
     LEFT JOIN facilities f ON f.id = COALESCE(ccv.facility_id, cp.facility_id)
     WHERE ccv.id = :recordId
       AND ${accessClause}
     LIMIT 1`,
    { ...accessParams, recordId },
  ).catch(() => []);
  const row = rows[0];
  if (!row?.due_at) return null;
  const due = new Date(row.due_at);
  const overdue = !Number.isNaN(due.getTime()) && due < today;
  return {
    id: `clinic-visit-${row.id}`,
    kind: 'clinic_visit',
    childId: Number(row.child_id),
    childName: row.child_name,
    title: `${row.visit_type.replace(/_/g, ' ')} follow-up`,
    subtitle: overdue ? 'Return visit overdue' : 'Next clinic visit',
    status: overdue ? 'overdue' : 'scheduled',
    dueAt: toDueAtIso(row.due_at),
    overdue,
    facilityName: row.facility_name,
    notes: row.notes || row.plan,
    detailLabel: row.visit_type.replace(/_/g, ' '),
    guidance: scheduleGuidance('clinic_visit', overdue),
  };
}

export type CreateChildScheduleInput = {
  kind: GuardianScheduleItem['kind'];
  childId: number;
  dueAt: string;
  title: string;
  doseLabel?: string | null;
  notes?: string | null;
  appointmentType?: string | null;
  visitType?: string | null;
  facilityId?: number | null;
};

function toSqlDate(value: string): string | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function toSqlDateTime(value: string): string | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw} 09:00:00`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

/** Create a scheduled immunization, appointment, or clinic follow-up. */
export async function createChildScheduleItem(
  userId: number,
  input: CreateChildScheduleInput,
): Promise<{ itemId: string; recordId: number }> {
  const childId = Number(input.childId);
  const title = String(input.title || '').trim();
  if (!Number.isFinite(childId) || childId <= 0) {
    throw new Error('Child is required');
  }
  if (title.length < 2) {
    throw new Error('Title is required');
  }

  const dueDate = toSqlDate(input.dueAt);
  const dueDateTime = toSqlDateTime(input.dueAt);
  if (!dueDate || !dueDateTime) {
    throw new Error('A valid due date is required');
  }

  const notes = blank(input.notes);
  const facilityId = input.facilityId ?? null;

  if (input.kind === 'immunization') {
    const recordId = await createChildRelatedRecord(
      childId,
      'immunizations',
      userId,
      {
        facility_id: facilityId,
        vaccine_type: title,
        dose_label: blank(input.doseLabel),
        status: 'scheduled',
        next_scheduled_date: dueDate,
        notes,
      },
    );
    return { itemId: `immunization-${recordId}`, recordId: Number(recordId) };
  }

  if (input.kind === 'clinic_visit') {
    const recordId = await createChildRelatedRecord(
      childId,
      'clinic-visits',
      userId,
      {
        facility_id: facilityId,
        visit_at: dueDateTime,
        visit_type: blank(input.visitType) || 'follow_up',
        plan: title,
        next_visit_date: dueDate,
        notes,
      },
    );
    return { itemId: `clinic-visit-${recordId}`, recordId: Number(recordId) };
  }

  const recordId = await createChildRelatedRecord(
    childId,
    'appointments',
    userId,
    {
      facility_id: facilityId,
      scheduled_at: dueDateTime,
      appointment_type: blank(input.appointmentType) || 'clinic',
      status: 'scheduled',
      purpose: title,
      notes,
    },
  );
  return { itemId: `appointment-${recordId}`, recordId: Number(recordId) };
}

function blank(value?: string | null) {
  const text = (value || '').trim();
  return text.length ? text : null;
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

export async function listChildEncounterCases() {
  return query<ChildEncounterCaseRow[]>(
    `SELECT e.id, e.patient_user_id, u.full_name AS patient_name,
            f.name AS facility_name, e.encounter_type, e.input_mode, e.status,
            e.symptoms_json, e.notes, e.started_at, e.completed_at,
            rs.risk_level, rs.recommended_action, rs.score, rs.rationale
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     LEFT JOIN facilities f ON f.id = e.facility_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE e.encounter_type = 'child'
     ORDER BY e.started_at DESC
     LIMIT 200`,
  ).catch(() => []);
}

export async function getChildProfileById(childId: number) {
  const rows = await query<ChildProfileRow[]>(
    `SELECT cp.id, cp.system_child_id, cp.patient_user_id, cp.facility_id,
            cp.full_name,
            cp.date_of_birth, cp.sex, cp.birth_weight_kg, cp.birth_height_cm,
            cp.place_of_birth, cp.place_of_birth_name, cp.multiple_birth_type,
            cp.birth_order, cp.current_address, cp.current_location, cp.notes,
            cp.profile_confirmed_at,
            f.name AS facility_name,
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

export async function ensureChildProfileForEncounter(
  encounterId: number,
  userId: number,
) {
  const existing = await query<{ child_id: number }[]>(
    `SELECT child_id
     FROM child_encounter_links
     WHERE encounter_id = :encounterId
     LIMIT 1`,
    { encounterId },
  ).catch(() => []);

  if (existing[0]) {
    return existing[0].child_id;
  }

  const rows = await query<
    Array<{
      id: number;
      patient_user_id: number;
      facility_id: number | null;
      patient_name: string;
      patient_phone: string | null;
      symptoms_json: Record<string, unknown> | string | null;
    }>
  >(
    `SELECT e.id, e.patient_user_id, e.facility_id,
            u.full_name AS patient_name, u.phone AS patient_phone,
            e.symptoms_json
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     WHERE e.id = :encounterId
       AND e.encounter_type = 'child'
     LIMIT 1`,
    { encounterId },
  );

  const encounter = rows[0];
  if (!encounter) {
    return null;
  }

  const childId = await createChildProfile({
    patient_user_id: encounter.patient_user_id,
    facility_id: encounter.facility_id,
    full_name: `${encounter.patient_name}'s child`,
    date_of_birth: estimatedDobFromSymptoms(encounter.symptoms_json),
    sex: 'female',
    place_of_birth: 'unknown',
    multiple_birth_type: 'unknown',
    notes:
      'Generated from a child encounter case. Confirm the child name, sex, and date of birth.',
    created_by_user_id: userId,
  });

  await pool.query(
    `INSERT INTO child_encounter_links (child_id, encounter_id, created_by_user_id)
     VALUES (?, ?, ?)`,
    [childId, encounterId, userId],
  );

  const guardians = await query<{ id: number }[]>(
    `SELECT id FROM child_guardians WHERE linked_user_id = :linkedUserId LIMIT 1`,
    { linkedUserId: encounter.patient_user_id },
  ).catch(() => []);

  let guardianId = guardians[0]?.id;
  if (!guardianId) {
    const [guardianResult] = await pool.query<ResultSetHeader>(
      `INSERT INTO child_guardians (
         linked_user_id, full_name, identity_type, phone, created_by_user_id
       )
       VALUES (?, ?, 'none', ?, ?)`,
      [
        encounter.patient_user_id,
        encounter.patient_name,
        encounter.patient_phone,
        userId,
      ],
    );
    guardianId = guardianResult.insertId;
  }

  await pool.query(
    `INSERT IGNORE INTO child_guardian_links (
       child_id, guardian_id, relationship, is_primary, lives_with_child,
       has_medical_decision_authority, created_by_user_id
     )
     VALUES (?, ?, 'mother', 1, 1, 1, ?)`,
    [childId, guardianId, userId],
  );

  return childId;
}

export async function getGuardiansForPatientUser(patientUserId: number) {
  return query<GuardianRow[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, pl.relationship, 0 AS is_primary
     FROM patient_links pl
     JOIN users u ON u.id = pl.linked_user_id
     WHERE pl.patient_user_id = :patientUserId
       AND pl.status = 'active'
     ORDER BY u.full_name`,
    { patientUserId },
  );
}

export async function getGuardiansForChildEncounter(patientUserId: number) {
  const [patientRows, linkedGuardians] = await Promise.all([
    query<Array<{ id: number; full_name: string; phone: string | null; email: string | null }>>(
      `SELECT id, full_name, phone, email
       FROM users
       WHERE id = :patientUserId
       LIMIT 1`,
      { patientUserId },
    ),
    getGuardiansForPatientUser(patientUserId),
  ]);

  const patient = patientRows[0];
  if (!patient) {
    return linkedGuardians;
  }

  const guardians: GuardianRow[] = [
    {
      id: patient.id,
      full_name: patient.full_name,
      phone: patient.phone,
      email: patient.email,
      relationship: 'mother',
      is_primary: 1,
    },
  ];

  const father = linkedGuardians.find((guardian) =>
    ['father', 'spouse'].includes(String(guardian.relationship || '').toLowerCase()),
  );
  if (father && father.id !== patient.id) {
    guardians.push({
      ...father,
      relationship: 'father',
      is_primary: 0,
    });
  }

  return guardians;
}

export async function getGuardiansForChildProfile(childId: number) {
  return query<GuardianRow[]>(
    `SELECT cg.id, cg.linked_user_id, cg.full_name, cg.identity_type,
            cg.identity_number, cg.phone, cg.secondary_phone, cg.address,
            cg.location, cg.emergency_contact_name, cg.emergency_contact_phone,
            cg.emergency_contact_relationship, cg.preferred_language,
            cgl.relationship, cgl.is_primary, cgl.lives_with_child,
            cgl.has_medical_decision_authority, cgl.start_date, cgl.end_date,
            cgl.notes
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
    labResults,
    physicalFindings,
    healthRecords,
    milestones,
    nutrition,
    clinicVisits,
    sickAssessments,
    labRequests,
    appointments,
    healthEducation,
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
      `SELECT cpi.*, cd.name AS disease_name, cd.code AS disease_code
       FROM child_past_illnesses cpi
       LEFT JOIN childhood_diseases cd ON cd.id = cpi.disease_id
       WHERE cpi.child_id = :childId ORDER BY cpi.onset_date DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_risk_flags
       WHERE child_id = :childId ORDER BY detected_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_lab_results
       WHERE child_id = :childId ORDER BY result_date DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_physical_findings
       WHERE child_id = :childId ORDER BY COALESCE(detected_at, created_at) DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT chr.*
       FROM child_health_records chr
       WHERE chr.child_id = :childId ORDER BY chr.record_date DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_developmental_milestones
       WHERE child_id = :childId ORDER BY assessed_at DESC LIMIT 30`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_nutrition_assessments
       WHERE child_id = :childId ORDER BY assessed_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_clinic_visits
       WHERE child_id = :childId ORDER BY visit_at DESC LIMIT 30`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT csa.*, cd.name AS disease_name, cd.code AS disease_code
       FROM child_sick_assessments csa
       LEFT JOIN childhood_diseases cd ON cd.id = csa.disease_id
       WHERE csa.child_id = :childId ORDER BY csa.assessed_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_lab_requests
       WHERE child_id = :childId ORDER BY requested_at DESC LIMIT 20`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_appointments
       WHERE child_id = :childId ORDER BY scheduled_at DESC LIMIT 30`,
      { childId },
    ).catch(() => []),
    query<Record<string, unknown>[]>(
      `SELECT * FROM child_health_education
       WHERE child_id = :childId ORDER BY provided_at DESC LIMIT 20`,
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
    labResults,
    physicalFindings,
    healthRecords,
    milestones,
    nutrition,
    clinicVisits,
    sickAssessments,
    labRequests,
    appointments,
    healthEducation,
  };
}

export async function upsertBirthHistory(
  childId: number,
  recordedByUserId: number,
  input: Record<string, unknown>,
) {
  const existing = await query<{ id: number }[]>(
    `SELECT id FROM child_birth_histories WHERE child_id = :childId LIMIT 1`,
    { childId },
  ).catch(() => []);
  const data = cleanInput({
    gestational_age_weeks: input.gestational_age_weeks,
    delivery_method: input.delivery_method || 'unknown',
    apgar_score_1_min: input.apgar_score_1_min,
    apgar_score_5_min: input.apgar_score_5_min,
    apgar_score_10_min: input.apgar_score_10_min,
    complications_during_birth: input.complications_during_birth,
    nicu_admission: input.nicu_admission || false,
    nicu_days: input.nicu_days,
    congenital_conditions: input.congenital_conditions,
    birth_attendant: input.birth_attendant,
    source: input.source || 'caregiver_report',
  });

  if (existing[0]) {
    const updateData = { ...data, updated_by_user_id: recordedByUserId };
    await pool.query<ResultSetHeader>(
      `UPDATE child_birth_histories SET ${setClause(updateData)}
       WHERE child_id = :childId`,
      { ...updateData, childId },
    );
    return existing[0].id;
  }

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO child_birth_histories (
       child_id, gestational_age_weeks, delivery_method, apgar_score_1_min,
       apgar_score_5_min, apgar_score_10_min, complications_during_birth,
       nicu_admission, nicu_days, congenital_conditions, birth_attendant,
       source, recorded_by_user_id
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      childId,
      data.gestational_age_weeks || null,
      data.delivery_method || 'unknown',
      data.apgar_score_1_min || null,
      data.apgar_score_5_min || null,
      data.apgar_score_10_min || null,
      data.complications_during_birth || null,
      data.nicu_admission ? 1 : 0,
      data.nicu_days || null,
      data.congenital_conditions || null,
      data.birth_attendant || null,
      data.source || 'caregiver_report',
      recordedByUserId,
    ],
  );
  return result.insertId;
}

export type ChildRecordSection =
  | 'growth'
  | 'feeding'
  | 'immunizations'
  | 'lab-results'
  | 'physical-findings'
  | 'health-records'
  | 'milestones'
  | 'nutrition'
  | 'clinic-visits'
  | 'sick-assessments'
  | 'lab-requests'
  | 'appointments'
  | 'health-education';

const sectionConfig: Record<
  ChildRecordSection,
  {
    table: string;
    columns: string[];
    userColumn: string;
    dateColumn: string;
  }
> = {
  growth: {
    table: 'child_growth_measurements',
    columns: [
      'facility_id',
      'measured_at',
      'age_months',
      'weight_kg',
      'length_height_cm',
      'head_circumference_cm',
      'muac_cm',
      'growth_percentile',
      'weight_for_age_z_score',
      'nutrition_status',
      'notes',
    ],
    userColumn: 'measured_by_user_id',
    dateColumn: 'measured_at',
  },
  feeding: {
    table: 'child_feeding_records',
    columns: [
      'recorded_at',
      'age_months',
      'breastfeeding_status',
      'formula_feeding_details',
      'feeding_frequency',
      'vomiting',
      'poor_latch',
      'poor_appetite',
      'feeding_issues',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'recorded_at',
  },
  immunizations: {
    table: 'child_immunization_records',
    columns: [
      'facility_id',
      'vaccine_type',
      'dose_label',
      'status',
      'date_given',
      'next_scheduled_date',
      'batch_number',
      'clinic_name',
      'notes',
      'administered_by_user_id',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'COALESCE(date_given, next_scheduled_date)',
  },
  'lab-results': {
    table: 'child_lab_results',
    columns: [
      'facility_id',
      'test_name',
      'specimen_type',
      'result_value',
      'result_unit',
      'reference_range',
      'interpretation',
      'result_date',
      'ordered_by',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'result_date',
  },
  'physical-findings': {
    table: 'child_physical_findings',
    columns: [
      'facility_id',
      'finding_type',
      'body_system',
      'body_location',
      'finding_name',
      'description',
      'severity',
      'status',
      'detected_at',
      'action_taken',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'COALESCE(detected_at, created_at)',
  },
  'health-records': {
    table: 'child_health_records',
    columns: [
      'encounter_id',
      'facility_id',
      'record_type',
      'record_date',
      'summary',
      'clinical_notes',
      'metadata_json',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'record_date',
  },
  milestones: {
    table: 'child_developmental_milestones',
    columns: [
      'facility_id',
      'assessed_at',
      'age_months',
      'domain',
      'milestone_name',
      'status',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'assessed_at',
  },
  nutrition: {
    table: 'child_nutrition_assessments',
    columns: [
      'facility_id',
      'assessed_at',
      'age_months',
      'feeding_type',
      'meals_per_day',
      'appetite',
      'nutrition_status',
      'muac_cm',
      'counseling_given',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'assessed_at',
  },
  'clinic-visits': {
    table: 'child_clinic_visits',
    columns: [
      'facility_id',
      'visit_at',
      'visit_type',
      'chief_complaint',
      'findings',
      'plan',
      'next_visit_date',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'visit_at',
  },
  'sick-assessments': {
    table: 'child_sick_assessments',
    columns: [
      'facility_id',
      'disease_id',
      'assessed_at',
      'symptoms_summary',
      'danger_signs',
      'classification',
      'severity',
      'action_taken',
      'referral_needed',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'assessed_at',
  },
  'lab-requests': {
    table: 'child_lab_requests',
    columns: [
      'facility_id',
      'requested_at',
      'test_name',
      'reason',
      'priority',
      'status',
      'result_summary',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'requested_at',
  },
  appointments: {
    table: 'child_appointments',
    columns: [
      'facility_id',
      'scheduled_at',
      'appointment_type',
      'status',
      'purpose',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'scheduled_at',
  },
  'health-education': {
    table: 'child_health_education',
    columns: [
      'facility_id',
      'provided_at',
      'topic',
      'audience',
      'method',
      'summary',
      'follow_up_needed',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
    dateColumn: 'provided_at',
  },
};

export function isChildRecordSection(value: string): value is ChildRecordSection {
  return value in sectionConfig;
}

async function applyDiseaseNameDefaults(input: Record<string, unknown>) {
  const diseaseId = Number(input.disease_id);
  if (!Number.isFinite(diseaseId) || diseaseId <= 0) return input;

  const rows = await query<Array<{ name: string }>>(
    `SELECT name FROM childhood_diseases WHERE id = :id AND is_active = 1 LIMIT 1`,
    { id: diseaseId },
  );
  const diseaseName = rows[0]?.name;
  if (!diseaseName) return input;

  const next = { ...input };
  if (!next.classification) next.classification = diseaseName;
  if (!next.illness_name) next.illness_name = diseaseName;
  return next;
}

export async function createChildRelatedRecord(
  childId: number,
  section: ChildRecordSection,
  userId: number,
  input: Record<string, unknown>,
) {
  const config = sectionConfig[section];
  const enriched =
    section === 'sick-assessments' ? await applyDiseaseNameDefaults(input) : input;
  const data = cleanInput(
    Object.fromEntries(config.columns.map((column) => [column, enriched[column]])),
  );
  const columns = ['child_id', ...Object.keys(data), config.userColumn];
  const placeholders = columns.map(() => '?').join(', ');
  const values = [
    childId,
    ...Object.values(data).map((value) =>
      typeof value === 'object' && value !== null ? JSON.stringify(value) : value,
    ),
    userId,
  ];

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO ${config.table} (${columns.join(', ')})
     VALUES (${placeholders})`,
    values as Array<string | number | boolean | null>,
  );
  return result.insertId;
}

export async function updateChildRelatedRecord(
  childId: number,
  section: ChildRecordSection,
  recordId: number,
  input: Record<string, unknown>,
) {
  const config = sectionConfig[section];
  const enriched =
    section === 'sick-assessments' ? await applyDiseaseNameDefaults(input) : input;
  const data = cleanInput(
    Object.fromEntries(config.columns.map((column) => [column, enriched[column]])),
  );
  const normalized = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      typeof value === 'object' && value !== null ? JSON.stringify(value) : value,
    ]),
  );
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE ${config.table} SET ${setClause(normalized)}
     WHERE id = :recordId AND child_id = :childId`,
    { ...normalized, recordId, childId },
  );
  return result.affectedRows > 0;
}

export async function createGuardianForChild(
  childId: number,
  userId: number,
  input: Record<string, unknown>,
) {
  const guardianData = cleanInput({
    linked_user_id: input.linked_user_id,
    full_name: input.full_name,
    identity_type: input.identity_type || 'none',
    identity_number: input.identity_number,
    phone: input.phone,
    secondary_phone: input.secondary_phone,
    address: input.address,
    location: input.location,
    emergency_contact_name: input.emergency_contact_name,
    emergency_contact_phone: input.emergency_contact_phone,
    emergency_contact_relationship: input.emergency_contact_relationship,
    preferred_language: input.preferred_language,
    created_by_user_id: userId,
  });
  const [guardianResult] = await pool.query<ResultSetHeader>(
    `INSERT INTO child_guardians (${Object.keys(guardianData).join(', ')})
     VALUES (${Object.keys(guardianData).map(() => '?').join(', ')})`,
    Object.values(guardianData) as Array<string | number | boolean | null>,
  );

  const guardianId = guardianResult.insertId;
  await pool.query(
    `INSERT INTO child_guardian_links (
       child_id, guardian_id, relationship, is_primary, lives_with_child,
       has_medical_decision_authority, start_date, end_date, notes,
       created_by_user_id
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      childId,
      guardianId,
      input.relationship || 'guardian',
      input.is_primary ? 1 : 0,
      input.lives_with_child === false ? 0 : 1,
      input.has_medical_decision_authority === false ? 0 : 1,
      input.start_date || null,
      input.end_date || null,
      input.notes || null,
      userId,
    ],
  );

  return guardianId;
}

export async function updateGuardianForChild(
  childId: number,
  guardianId: number,
  userId: number,
  input: Record<string, unknown>,
) {
  const guardianData = cleanInput({
    linked_user_id: input.linked_user_id,
    full_name: input.full_name,
    identity_type: input.identity_type || 'none',
    identity_number: input.identity_number,
    phone: input.phone,
    secondary_phone: input.secondary_phone,
    address: input.address,
    location: input.location,
    emergency_contact_name: input.emergency_contact_name,
    emergency_contact_phone: input.emergency_contact_phone,
    emergency_contact_relationship: input.emergency_contact_relationship,
    preferred_language: input.preferred_language,
    updated_by_user_id: userId,
  });
  const [guardianResult] = await pool.query<ResultSetHeader>(
    `UPDATE child_guardians SET ${setClause(guardianData)}
     WHERE id = :guardianId`,
    { ...guardianData, guardianId },
  );

  const linkData = cleanInput({
    relationship: input.relationship || 'guardian',
    is_primary: input.is_primary ? 1 : 0,
    lives_with_child: input.lives_with_child === false ? 0 : 1,
    has_medical_decision_authority:
      input.has_medical_decision_authority === false ? 0 : 1,
    start_date: input.start_date,
    end_date: input.end_date,
    notes: input.notes,
  });
  await pool.query<ResultSetHeader>(
    `UPDATE child_guardian_links SET ${setClause(linkData)}
     WHERE child_id = :childId AND guardian_id = :guardianId`,
    { ...linkData, childId, guardianId },
  );
  return guardianResult.affectedRows > 0;
}

export type ChildAlertType =
  | 'allergies'
  | 'conditions'
  | 'medications'
  | 'illnesses'
  | 'risk-flags';

const alertConfig: Record<
  ChildAlertType,
  { table: string; columns: string[]; userColumn: string }
> = {
  allergies: {
    table: 'child_allergies',
    columns: [
      'allergen_type',
      'allergen_name',
      'reaction',
      'severity',
      'first_observed_date',
      'is_active',
    ],
    userColumn: 'recorded_by_user_id',
  },
  conditions: {
    table: 'child_chronic_conditions',
    columns: ['condition_name', 'diagnosis_date', 'severity', 'status', 'notes'],
    userColumn: 'recorded_by_user_id',
  },
  medications: {
    table: 'child_medications',
    columns: [
      'medication_name',
      'indication',
      'dose_text',
      'frequency_text',
      'start_date',
      'end_date',
      'status',
      'prescribed_by',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
  },
  illnesses: {
    table: 'child_past_illnesses',
    columns: [
      'disease_id',
      'illness_name',
      'onset_date',
      'resolved_date',
      'treatment_summary',
      'outcome',
      'notes',
    ],
    userColumn: 'recorded_by_user_id',
  },
  'risk-flags': {
    table: 'child_risk_flags',
    columns: ['flag_type', 'flag_label', 'severity', 'status', 'detected_at', 'resolved_at', 'notes'],
    userColumn: 'recorded_by_user_id',
  },
};

export function isChildAlertType(value: string): value is ChildAlertType {
  return value in alertConfig;
}

export async function createChildAlertRecord(
  childId: number,
  alertType: ChildAlertType,
  userId: number,
  input: Record<string, unknown>,
) {
  const config = alertConfig[alertType];
  const enriched =
    alertType === 'illnesses' ? await applyDiseaseNameDefaults(input) : input;
  const data = cleanInput(
    Object.fromEntries(config.columns.map((column) => [column, enriched[column]])),
  );
  const columns = ['child_id', ...Object.keys(data), config.userColumn];
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO ${config.table} (${columns.join(', ')})
     VALUES (${columns.map(() => '?').join(', ')})`,
    [childId, ...Object.values(data), userId] as Array<
      string | number | boolean | null
    >,
  );
  return result.insertId;
}

export async function updateChildAlertRecord(
  childId: number,
  alertType: ChildAlertType,
  recordId: number,
  input: Record<string, unknown>,
) {
  const config = alertConfig[alertType];
  const enriched =
    alertType === 'illnesses' ? await applyDiseaseNameDefaults(input) : input;
  const data = cleanInput(
    Object.fromEntries(config.columns.map((column) => [column, enriched[column]])),
  );
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE ${config.table} SET ${setClause(data)}
     WHERE id = :recordId AND child_id = :childId`,
    { ...data, recordId, childId },
  );
  return result.affectedRows > 0;
}
