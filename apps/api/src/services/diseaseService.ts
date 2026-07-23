import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool, query } from '../config/db';

export interface ChildhoodDiseaseRow {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string | null;
  common_symptoms: string | null;
  is_active: number | boolean;
  created_at?: string;
  updated_at?: string;
}

export async function listChildhoodDiseases(options?: { activeOnly?: boolean }) {
  const activeOnly = options?.activeOnly !== false;
  return query<ChildhoodDiseaseRow & RowDataPacket>(
    `SELECT id, code, name, category, description, common_symptoms, is_active, created_at, updated_at
     FROM childhood_diseases
     ${activeOnly ? 'WHERE is_active = 1' : ''}
     ORDER BY name`,
  );
}

export async function getChildhoodDisease(id: number) {
  const rows = await query<ChildhoodDiseaseRow & RowDataPacket>(
    `SELECT id, code, name, category, description, common_symptoms, is_active, created_at, updated_at
     FROM childhood_diseases
     WHERE id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createChildhoodDisease(
  userId: number,
  input: {
    code: string;
    name: string;
    category: string;
    description?: string | null;
    commonSymptoms?: string | null;
    isActive?: boolean;
  },
) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO childhood_diseases (
      code, name, category, description, common_symptoms, is_active,
      created_by_user_id, updated_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.code.trim().toUpperCase(),
      input.name.trim(),
      input.category,
      input.description || null,
      input.commonSymptoms || null,
      input.isActive === false ? 0 : 1,
      userId,
      userId,
    ],
  );
  return result.insertId;
}

export async function updateChildhoodDisease(
  id: number,
  userId: number,
  input: {
    code?: string;
    name?: string;
    category?: string;
    description?: string | null;
    commonSymptoms?: string | null;
    isActive?: boolean;
  },
) {
  const existing = await getChildhoodDisease(id);
  if (!existing) return false;

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE childhood_diseases
     SET code = ?, name = ?, category = ?, description = ?, common_symptoms = ?,
         is_active = ?, updated_by_user_id = ?
     WHERE id = ?`,
    [
      (input.code ?? existing.code).trim().toUpperCase(),
      (input.name ?? existing.name).trim(),
      input.category ?? existing.category,
      input.description !== undefined ? input.description : existing.description,
      input.commonSymptoms !== undefined
        ? input.commonSymptoms
        : existing.common_symptoms,
      input.isActive === undefined
        ? existing.is_active
          ? 1
          : 0
        : input.isActive
          ? 1
          : 0,
      userId,
      id,
    ],
  );
  return result.affectedRows > 0;
}
