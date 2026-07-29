import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export type SuggestionCategory =
  | 'improvement'
  | 'bug'
  | 'feature'
  | 'content'
  | 'other';

export type SuggestionStatus =
  | 'new'
  | 'reviewed'
  | 'planned'
  | 'done'
  | 'dismissed';

export type SuggestionRow = {
  id: number;
  user_id: number;
  category: SuggestionCategory;
  message: string;
  status: SuggestionStatus;
  admin_note: string | null;
  created_at: Date;
  updated_at: Date;
  user_name?: string | null;
  user_phone?: string | null;
  user_email?: string | null;
  user_roles?: string | null;
  facility_name?: string | null;
};

export function serializeSuggestion(row: SuggestionRow) {
  return {
    id: row.id,
    userId: row.user_id,
    category: row.category,
    message: row.message,
    status: row.status,
    adminNote: row.admin_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    userName: row.user_name || null,
    userPhone: row.user_phone || null,
    userEmail: row.user_email || null,
    userRoles: row.user_roles
      ? String(row.user_roles)
          .split(',')
          .map((role) => role.trim())
          .filter(Boolean)
      : [],
    facilityName: row.facility_name || null,
  };
}

export async function createSuggestion(input: {
  userId: number;
  category: SuggestionCategory;
  message: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO app_suggestions (user_id, category, message, status)
     VALUES (?, ?, ?, 'new')`,
    [input.userId, input.category, input.message],
  );
  return Number(result.insertId);
}

export async function listSuggestions(filters?: {
  status?: string;
  category?: string;
}) {
  const where: string[] = [];
  const params: Record<string, unknown> = {};

  if (filters?.status && filters.status !== 'all') {
    where.push('s.status = :status');
    params.status = filters.status;
  }
  if (filters?.category && filters.category !== 'all') {
    where.push('s.category = :category');
    params.category = filters.category;
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  return query<SuggestionRow[]>(
    `SELECT
       s.*,
       u.full_name AS user_name,
       u.phone AS user_phone,
       u.email AS user_email,
       f.name AS facility_name,
       (
         SELECT GROUP_CONCAT(r.code ORDER BY r.code SEPARATOR ',')
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
         WHERE ur.user_id = u.id
       ) AS user_roles
     FROM app_suggestions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN facilities f ON f.id = u.facility_id
     ${clause}
     ORDER BY
       CASE s.status
         WHEN 'new' THEN 0
         WHEN 'reviewed' THEN 1
         WHEN 'planned' THEN 2
         WHEN 'done' THEN 3
         ELSE 4
       END,
       s.created_at DESC
     LIMIT 500`,
    params,
  );
}

export async function listMySuggestions(userId: number) {
  return query<SuggestionRow[]>(
    `SELECT s.*
     FROM app_suggestions s
     WHERE s.user_id = :userId
     ORDER BY s.created_at DESC
     LIMIT 50`,
    { userId },
  );
}

export async function updateSuggestionStatus(input: {
  id: number;
  status: SuggestionStatus;
  adminNote?: string | null;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE app_suggestions
     SET status = ?,
         admin_note = ?
     WHERE id = ?`,
    [input.status, input.adminNote ?? null, input.id],
  );
  return Number(result.affectedRows) > 0;
}
