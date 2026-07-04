import type { AuthUser, PermissionCode, RoleCode } from '@clini_voice_ai/shared';
import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

interface UserRow {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  password_hash: string | null;
  pin_hash: string | null;
  facility_id: number | null;
  language_pref: string;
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
  const [roles, permissions] = await Promise.all([
    getUserRoles(user.id),
    getUserPermissions(user.id),
  ]);

  return {
    id: user.id,
    fullName: user.full_name,
    phone: user.phone,
    email: user.email,
    facilityId: user.facility_id,
    languagePref: user.language_pref,
    mustChangePassword: Boolean(user.must_change_password),
    roles,
    permissions,
  };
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
      language_pref: string;
      is_active: number;
      roles: string;
    }[]
  >(
    `SELECT u.id, u.full_name, u.phone, u.email, u.facility_id,
            f.name AS facility_name, u.language_pref, u.is_active,
            GROUP_CONCAT(r.code) AS roles
     FROM users u
     LEFT JOIN facilities f ON f.id = u.facility_id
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
      language_pref: string;
      is_active: number;
      roles: string;
      created_at: Date;
      updated_at: Date;
    }[]
  >(
    `SELECT u.id, u.full_name, u.phone, u.email, u.facility_id,
            f.name AS facility_name, u.language_pref, u.is_active,
            u.created_at, u.updated_at,
            GROUP_CONCAT(r.code) AS roles
     FROM users u
     LEFT JOIN facilities f ON f.id = u.facility_id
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
  roleCode: RoleCode;
  languagePref?: string;
  mustChangePassword?: boolean;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO users (full_name, phone, email, password_hash, pin_hash, facility_id, language_pref, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.fullName,
      input.phone || null,
      input.email || null,
      input.passwordHash || null,
      input.pinHash || null,
      input.facilityId || null,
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
  languagePref: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE users
     SET full_name = ?, phone = ?, email = ?, facility_id = ?, language_pref = ?
     WHERE id = ?`,
    [
      input.fullName,
      input.phone || null,
      input.email || null,
      input.facilityId || null,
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
