import type { AuthUser, PermissionCode, RoleCode } from '@clini_voice_ai/shared';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { getCaregiverWardIds } from './wardService';

interface UserRow {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  password_hash: string | null;
  pin_hash: string | null;
  facility_id: number | null;
  ward_id: number | null;
  language_pref: string;
  avatar_path?: string | null;
  is_active: number;
  must_change_password: number;
}

export async function findUserByPhoneOrEmail(
  identifier: string,
): Promise<UserRow | null> {
  const rows = await query<UserRow[]>(
    `SELECT * FROM users
     WHERE (phone = :identifier OR email = :identifier) AND is_active = 1
     LIMIT 1`,
    { identifier },
  );
  return rows[0] || null;
}

export async function findUserById(id: number): Promise<UserRow | null> {
  const rows = await query<UserRow[]>(
    `SELECT * FROM users WHERE id = :id AND is_active = 1 LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function getUserRoles(userId: number): Promise<RoleCode[]> {
  const rows = await query<{ code: RoleCode }[]>(
    `SELECT r.code
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = :userId`,
    { userId },
  );
  return rows.map((r) => r.code);
}

export async function getUserPermissions(
  userId: number,
): Promise<PermissionCode[]> {
  const rows = await query<{ code: PermissionCode }[]>(
    `SELECT DISTINCT p.code
     FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = :userId`,
    { userId },
  );
  return rows.map((r) => r.code);
}

export async function toAuthUser(user: UserRow): Promise<AuthUser> {
  const [roles, permissions, caregiverWardIds] = await Promise.all([
    getUserRoles(user.id),
    getUserPermissions(user.id),
    getCaregiverWardIds(user.id),
  ]);

  const wardIds = roles.includes('caregiver')
    ? caregiverWardIds
    : user.ward_id
      ? [user.ward_id]
      : [];

  const [facilityName, wardNames] = await Promise.all([
    getFacilityName(user.facility_id),
    getWardNames(wardIds),
  ]);

  return {
    id: user.id,
    fullName: user.full_name,
    phone: user.phone,
    email: user.email,
    facilityId: user.facility_id,
    facilityName,
    wardIds,
    wardNames,
    languagePref: user.language_pref,
    avatarUrl: user.avatar_path
      ? `/auth/avatar/${user.id}?v=${encodeURIComponent(user.avatar_path)}`
      : null,
    mustChangePassword: Boolean(user.must_change_password),
    roles,
    permissions,
  };
}

async function getFacilityName(facilityId: number | null): Promise<string | null> {
  if (!facilityId) return null;
  const rows = await query<{ name: string }[]>(
    `SELECT name FROM facilities WHERE id = :id LIMIT 1`,
    { id: facilityId },
  );
  return rows[0]?.name || null;
}

async function getWardNames(wardIds: number[]): Promise<string[]> {
  if (wardIds.length === 0) return [];
  const placeholders = wardIds.map((_, i) => `:w${i}`).join(', ');
  const params: Record<string, number> = {};
  wardIds.forEach((id, i) => {
    params[`w${i}`] = id;
  });
  const rows = await query<{ id: number; name: string }[]>(
    `SELECT id, name FROM wards WHERE id IN (${placeholders})`,
    params,
  );
  const byId = new Map(rows.map((row) => [row.id, row.name]));
  return wardIds.map((id) => byId.get(id)).filter((name): name is string => Boolean(name));
}

export async function listUsers() {
  return query<
    {
      id: number;
      full_name: string;
      phone: string | null;
      email: string | null;
      facility_id: number | null;
      facility_name: string | null;
      ward_id: number | null;
      ward_name: string | null;
      language_pref: string;
      is_active: number;
      roles: string;
      caregiver_ward_ids: string | null;
      caregiver_ward_names: string | null;
      created_at: Date;
      updated_at: Date;
    }[]
  >(
    `SELECT u.id, u.full_name, u.phone, u.email, u.facility_id,
            f.name AS facility_name, u.ward_id, w.name AS ward_name,
            u.language_pref, u.is_active,
            u.created_at, u.updated_at,
            GROUP_CONCAT(DISTINCT r.code) AS roles,
            (SELECT GROUP_CONCAT(cw.ward_id ORDER BY cw.ward_id)
               FROM caregiver_wards cw WHERE cw.user_id = u.id) AS caregiver_ward_ids,
            (SELECT GROUP_CONCAT(ww.name ORDER BY ww.name SEPARATOR ', ')
               FROM caregiver_wards cw2
               JOIN wards ww ON ww.id = cw2.ward_id
              WHERE cw2.user_id = u.id) AS caregiver_ward_names
     FROM users u
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN wards w ON w.id = u.ward_id
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     GROUP BY u.id
     ORDER BY u.id`,
  );
}

export async function getUserForAdmin(userId: number) {
  const rows = await query<
    {
      id: number;
      full_name: string;
      phone: string | null;
      email: string | null;
      facility_id: number | null;
      facility_name: string | null;
      ward_id: number | null;
      ward_name: string | null;
      language_pref: string;
      is_active: number;
      roles: string;
      caregiver_ward_ids: string | null;
      caregiver_ward_names: string | null;
      created_at: Date;
      updated_at: Date;
    }[]
  >(
    `SELECT u.id, u.full_name, u.phone, u.email, u.facility_id,
            f.name AS facility_name, u.ward_id, w.name AS ward_name,
            u.language_pref, u.is_active,
            u.created_at, u.updated_at,
            GROUP_CONCAT(DISTINCT r.code) AS roles,
            (SELECT GROUP_CONCAT(cw.ward_id ORDER BY cw.ward_id)
               FROM caregiver_wards cw WHERE cw.user_id = u.id) AS caregiver_ward_ids,
            (SELECT GROUP_CONCAT(ww.name ORDER BY ww.name SEPARATOR ', ')
               FROM caregiver_wards cw2
               JOIN wards ww ON ww.id = cw2.ward_id
              WHERE cw2.user_id = u.id) AS caregiver_ward_names
     FROM users u
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN wards w ON w.id = u.ward_id
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     WHERE u.id = :userId
     GROUP BY u.id
     LIMIT 1`,
    { userId },
  );

  return rows[0] || null;
}

export async function createUser(input: {
  fullName: string;
  phone?: string;
  email?: string;
  passwordHash?: string;
  pinHash?: string;
  facilityId?: number;
  wardId?: number | null;
  roleCode: RoleCode;
  languagePref?: string;
  mustChangePassword?: boolean;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO users (full_name, phone, email, password_hash, pin_hash, facility_id, ward_id, language_pref, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.fullName,
      input.phone || null,
      input.email || null,
      input.passwordHash || null,
      input.pinHash || null,
      input.facilityId || null,
      input.wardId || null,
      input.languagePref || 'en',
      input.mustChangePassword ? 1 : 0,
    ],
  );

  const insertId = result.insertId;

  const roleRows = await query<{ id: number }[]>(
    `SELECT id FROM roles WHERE code = :code LIMIT 1`,
    { code: input.roleCode },
  );

  if (!roleRows[0]) {
    throw new Error(`Role not found: ${input.roleCode}`);
  }

  await pool.query(
    `INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)`,
    [insertId, roleRows[0].id],
  );

  return findUserById(insertId);
}

export async function updateUser(input: {
  userId: number;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  facilityId?: number | null;
  wardId?: number | null;
  languagePref: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users
     SET full_name = ?, phone = ?, email = ?, facility_id = ?, ward_id = ?, language_pref = ?
     WHERE id = ?`,
    [
      input.fullName,
      input.phone || null,
      input.email || null,
      input.facilityId || null,
      input.wardId ?? null,
      input.languagePref,
      input.userId,
    ],
  );

  return result.affectedRows > 0;
}

export async function updateUserPassword(input: {
  userId: number;
  passwordHash: string;
  mustChangePassword?: boolean;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users
     SET password_hash = ?, must_change_password = ?
     WHERE id = ?`,
    [
      input.passwordHash,
      input.mustChangePassword ? 1 : 0,
      input.userId,
    ],
  );

  return result.affectedRows > 0;
}

export async function updateUserPin(input: {
  userId: number;
  pinHash: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users SET pin_hash = ? WHERE id = ?`,
    [input.pinHash, input.userId],
  );
  return result.affectedRows > 0;
}

export async function updateUserAvatar(input: {
  userId: number;
  avatarPath: string | null;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users SET avatar_path = ? WHERE id = ?`,
    [input.avatarPath, input.userId],
  );
  return result.affectedRows > 0;
}

export async function getUserAvatarPath(userId: number): Promise<string | null> {
  const rows = await query<Array<{ avatar_path: string | null }>>(
    `SELECT avatar_path FROM users WHERE id = :userId AND is_active = 1 LIMIT 1`,
    { userId },
  );
  return rows[0]?.avatar_path || null;
}

export async function assignRole(userId: number, roleCode: RoleCode) {
  const roleRows = await query<{ id: number }[]>(
    `SELECT id FROM roles WHERE code = :code LIMIT 1`,
    { code: roleCode },
  );
  if (!roleRows[0]) throw new Error(`Role not found: ${roleCode}`);

  await query(
    `INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (:userId, :roleId)`,
    { userId, roleId: roleRows[0].id },
  );
}

export async function updateUserStatus(userId: number, isActive: boolean) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users SET is_active = ? WHERE id = ?`,
    [isActive ? 1 : 0, userId],
  );

  return result.affectedRows > 0;
}

export async function getPatientLabResults(userId: number) {
  return query<Record<string, unknown>[]>(
    `SELECT * FROM patient_lab_results
     WHERE patient_user_id = :userId
     ORDER BY result_date DESC
     LIMIT 50`,
    { userId },
  ).catch(() => []);
}

export async function getPatientPhysicalFindings(userId: number) {
  return query<Record<string, unknown>[]>(
    `SELECT * FROM patient_physical_findings
     WHERE patient_user_id = :userId
     ORDER BY COALESCE(detected_at, created_at) DESC
     LIMIT 50`,
    { userId },
  ).catch(() => []);
}

export async function createPatientLabResult(
  patientUserId: number,
  recordedByUserId: number,
  input: Record<string, unknown>,
) {
  const data = {
    patient_user_id: patientUserId,
    facility_id: input.facility_id || null,
    encounter_id: input.encounter_id || null,
    test_name: input.test_name,
    specimen_type: input.specimen_type || null,
    result_value: input.result_value || null,
    result_unit: input.result_unit || null,
    reference_range: input.reference_range || null,
    interpretation: input.interpretation || 'unknown',
    result_date: input.result_date || new Date(),
    ordered_by: input.ordered_by || null,
    notes: input.notes || null,
    recorded_by_user_id: recordedByUserId,
  };
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO patient_lab_results (${Object.keys(data).join(', ')})
     VALUES (${Object.keys(data).map(() => '?').join(', ')})`,
    Object.values(data) as Array<string | number | Date | null>,
  );
  return result.insertId;
}

export async function createPatientPhysicalFinding(
  patientUserId: number,
  recordedByUserId: number,
  input: Record<string, unknown>,
) {
  const data = {
    patient_user_id: patientUserId,
    facility_id: input.facility_id || null,
    encounter_id: input.encounter_id || null,
    finding_type: input.finding_type || 'other',
    body_system: input.body_system || null,
    body_location: input.body_location || null,
    finding_name: input.finding_name,
    description: input.description || null,
    severity: input.severity || 'unknown',
    status: input.status || 'active',
    detected_at: input.detected_at || null,
    action_taken: input.action_taken || null,
    notes: input.notes || null,
    recorded_by_user_id: recordedByUserId,
  };
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO patient_physical_findings (${Object.keys(data).join(', ')})
     VALUES (${Object.keys(data).map(() => '?').join(', ')})`,
    Object.values(data) as Array<string | number | null>,
  );
  return result.insertId;
}
