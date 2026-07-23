import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool, query } from '../config/db';

export interface WardRow {
  id: number;
  facility_id: number;
  facility_name?: string | null;
  name: string;
  code: string | null;
  description: string | null;
  is_active: number | boolean;
  caregiver_count?: number;
  patient_count?: number;
}

export async function listWards(options?: {
  facilityId?: number | null;
  activeOnly?: boolean;
}) {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (options?.facilityId) {
    clauses.push('w.facility_id = :facilityId');
    params.facilityId = options.facilityId;
  }
  if (options?.activeOnly !== false) {
    clauses.push('w.is_active = 1');
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

  return query<(WardRow & RowDataPacket)[]>(
    `SELECT w.id, w.facility_id, f.name AS facility_name, w.name, w.code,
            w.description, w.is_active,
            (SELECT COUNT(*) FROM caregiver_wards cw WHERE cw.ward_id = w.id) AS caregiver_count,
            (SELECT COUNT(*) FROM users u
              JOIN user_roles ur ON ur.user_id = u.id
              JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
             WHERE u.ward_id = w.id AND u.is_active = 1) AS patient_count
     FROM wards w
     JOIN facilities f ON f.id = w.facility_id
     ${where}
     ORDER BY f.name, w.name`,
    params,
  );
}

export async function getWard(id: number) {
  const rows = await listWards({ activeOnly: false });
  return rows.find((ward) => Number(ward.id) === id) || null;
}

export async function getWardDetail(id: number) {
  const ward = await getWard(id);
  if (!ward) return null;

  const [caregivers, patients] = await Promise.all([
    query<
      Array<{
        id: number;
        full_name: string;
        phone: string | null;
        email: string | null;
      }>
    >(
      `SELECT u.id, u.full_name, u.phone, u.email
       FROM caregiver_wards cw
       JOIN users u ON u.id = cw.user_id
       WHERE cw.ward_id = :wardId AND u.is_active = 1
       ORDER BY u.full_name`,
      { wardId: id },
    ),
    query<
      Array<{
        id: number;
        full_name: string;
        phone: string | null;
        email: string | null;
      }>
    >(
      `SELECT u.id, u.full_name, u.phone, u.email
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
       WHERE u.ward_id = :wardId AND u.is_active = 1
       ORDER BY u.full_name`,
      { wardId: id },
    ),
  ]);

  return { ward, caregivers, patients };
}

export async function createWard(input: {
  facilityId: number;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO wards (facility_id, name, code, description, is_active)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.facilityId,
      input.name.trim(),
      input.code?.trim() || null,
      input.description?.trim() || null,
      input.isActive === false ? 0 : 1,
    ],
  );
  return result.insertId;
}

export async function updateWard(
  id: number,
  input: {
    facilityId?: number;
    name?: string;
    code?: string | null;
    description?: string | null;
    isActive?: boolean;
  },
) {
  const existing = await getWard(id);
  if (!existing) return false;

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE wards
     SET facility_id = ?, name = ?, code = ?, description = ?, is_active = ?
     WHERE id = ?`,
    [
      input.facilityId ?? existing.facility_id,
      (input.name ?? existing.name).trim(),
      input.code !== undefined ? input.code : existing.code,
      input.description !== undefined ? input.description : existing.description,
      input.isActive === undefined
        ? existing.is_active
          ? 1
          : 0
        : input.isActive
          ? 1
          : 0,
      id,
    ],
  );
  return result.affectedRows > 0;
}

export async function getCaregiverWardIds(userId: number): Promise<number[]> {
  const rows = await query<{ ward_id: number }[]>(
    `SELECT ward_id FROM caregiver_wards WHERE user_id = :userId`,
    { userId },
  );
  return rows.map((row) => Number(row.ward_id));
}

export async function listCaregiverWards(userId: number) {
  return query<(WardRow & RowDataPacket)[]>(
    `SELECT w.id, w.facility_id, f.name AS facility_name, w.name, w.code,
            w.description, w.is_active
     FROM caregiver_wards cw
     JOIN wards w ON w.id = cw.ward_id
     JOIN facilities f ON f.id = w.facility_id
     WHERE cw.user_id = :userId
     ORDER BY f.name, w.name`,
    { userId },
  );
}

export async function setCaregiverWards(
  userId: number,
  wardIds: number[],
  assignedByUserId?: number | null,
) {
  await pool.query(`DELETE FROM caregiver_wards WHERE user_id = ?`, [userId]);
  const uniqueIds = Array.from(new Set(wardIds.map(Number).filter((id) => id > 0)));
  for (const wardId of uniqueIds) {
    await pool.query(
      `INSERT INTO caregiver_wards (user_id, ward_id, assigned_by_user_id)
       VALUES (?, ?, ?)`,
      [userId, wardId, assignedByUserId || null],
    );
  }
  return uniqueIds;
}

export async function assertWardBelongsToFacility(
  wardId: number,
  facilityId: number | null | undefined,
) {
  if (!wardId) return true;
  const rows = await query<{ facility_id: number }[]>(
    `SELECT facility_id FROM wards WHERE id = :id LIMIT 1`,
    { id: wardId },
  );
  if (!rows[0]) return false;
  if (facilityId == null) return true;
  return Number(rows[0].facility_id) === Number(facilityId);
}

/** Caregiver may access a mother/patient if the patient's ward is one of theirs. */
export async function caregiverCanAccessPatientWard(
  caregiverUserId: number,
  patientUserId: number,
): Promise<boolean> {
  const rows = await query<{ ok: number }[]>(
    `SELECT 1 AS ok
     FROM users patient
     JOIN caregiver_wards cw ON cw.ward_id = patient.ward_id AND cw.user_id = :caregiverUserId
     WHERE patient.id = :patientUserId
       AND patient.ward_id IS NOT NULL
     LIMIT 1`,
    { caregiverUserId, patientUserId },
  );
  return Boolean(rows[0]);
}

export async function caregiverCanAccessChildWard(
  caregiverUserId: number,
  childId: number,
): Promise<boolean> {
  const rows = await query<{ ok: number }[]>(
    `SELECT 1 AS ok
     FROM child_profiles cp
     LEFT JOIN users mother ON mother.id = cp.patient_user_id
     JOIN caregiver_wards cw
       ON cw.user_id = :caregiverUserId
      AND cw.ward_id = COALESCE(cp.ward_id, mother.ward_id)
     WHERE cp.id = :childId
       AND COALESCE(cp.ward_id, mother.ward_id) IS NOT NULL
     LIMIT 1`,
    { caregiverUserId, childId },
  );
  return Boolean(rows[0]);
}
