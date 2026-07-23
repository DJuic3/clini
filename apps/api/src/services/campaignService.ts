import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool, query } from '../config/db';

export type CampaignCategory =
  | 'cleanup'
  | 'conference'
  | 'health_outreach'
  | 'community'
  | 'other';

export type CampaignAudience = 'all' | 'mother' | 'caregiver' | 'staff';

export interface CampaignRow {
  id: number;
  title: string;
  summary: string | null;
  category: CampaignCategory;
  image_url: string | null;
  location: string | null;
  link_url: string | null;
  cta_label: string | null;
  audience: CampaignAudience;
  sort_order: number;
  is_active: number | boolean;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  created_at?: Date | string;
  updated_at?: Date | string;
}

export interface CampaignInput {
  title: string;
  summary?: string | null;
  category?: CampaignCategory;
  imageUrl?: string | null;
  location?: string | null;
  linkUrl?: string | null;
  ctaLabel?: string | null;
  audience?: CampaignAudience;
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}

function audienceForRoles(roles: string[]): CampaignAudience[] {
  const audiences: CampaignAudience[] = ['all'];
  if (roles.includes('mother')) audiences.push('mother');
  if (roles.includes('caregiver')) audiences.push('caregiver');
  if (
    roles.includes('admin') ||
    roles.includes('nurse_doctor') ||
    roles.includes('employee_staff')
  ) {
    audiences.push('staff');
  }
  return audiences;
}

export async function listCampaigns(options?: { includeInactive?: boolean }) {
  const includeInactive = options?.includeInactive === true;
  return query<CampaignRow & RowDataPacket>(
    `SELECT id, title, summary, category, image_url, location, link_url, cta_label,
            audience, sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM campaigns
     ${includeInactive ? '' : 'WHERE is_active = 1'}
     ORDER BY sort_order ASC, COALESCE(starts_at, created_at) ASC, id DESC`,
  );
}

export async function listActiveCampaignsForUser(roles: string[]) {
  const audiences = audienceForRoles(roles);
  const placeholders = audiences.map((_, i) => `:aud${i}`).join(', ');
  const params: Record<string, string> = {};
  audiences.forEach((aud, i) => {
    params[`aud${i}`] = aud;
  });

  return query<CampaignRow & RowDataPacket>(
    `SELECT id, title, summary, category, image_url, location, link_url, cta_label,
            audience, sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM campaigns
     WHERE is_active = 1
       AND audience IN (${placeholders})
       AND (starts_at IS NULL OR starts_at <= DATE_ADD(NOW(), INTERVAL 60 DAY))
       AND (ends_at IS NULL OR ends_at >= NOW())
     ORDER BY sort_order ASC, COALESCE(starts_at, created_at) ASC, id DESC`,
    params,
  );
}

export async function getCampaign(id: number) {
  const rows = await query<CampaignRow & RowDataPacket>(
    `SELECT id, title, summary, category, image_url, location, link_url, cta_label,
            audience, sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM campaigns
     WHERE id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createCampaign(userId: number, input: CampaignInput) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO campaigns (
      title, summary, category, image_url, location, link_url, cta_label,
      audience, sort_order, is_active, starts_at, ends_at,
      created_by_user_id, updated_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.title.trim(),
      input.summary?.trim() || null,
      input.category || 'other',
      input.imageUrl?.trim() || null,
      input.location?.trim() || null,
      input.linkUrl?.trim() || null,
      input.ctaLabel?.trim() || null,
      input.audience || 'all',
      input.sortOrder ?? 0,
      input.isActive === false ? 0 : 1,
      input.startsAt || null,
      input.endsAt || null,
      userId,
      userId,
    ],
  );
  return result.insertId;
}

export async function updateCampaign(
  id: number,
  userId: number,
  input: Partial<CampaignInput>,
) {
  const existing = await getCampaign(id);
  if (!existing) return false;

  await pool.query(
    `UPDATE campaigns SET
      title = ?,
      summary = ?,
      category = ?,
      image_url = ?,
      location = ?,
      link_url = ?,
      cta_label = ?,
      audience = ?,
      sort_order = ?,
      is_active = ?,
      starts_at = ?,
      ends_at = ?,
      updated_by_user_id = ?
     WHERE id = ?`,
    [
      input.title?.trim() ?? existing.title,
      input.summary !== undefined
        ? input.summary?.trim() || null
        : existing.summary,
      input.category ?? existing.category,
      input.imageUrl !== undefined
        ? input.imageUrl?.trim() || null
        : existing.image_url,
      input.location !== undefined
        ? input.location?.trim() || null
        : existing.location,
      input.linkUrl !== undefined
        ? input.linkUrl?.trim() || null
        : existing.link_url,
      input.ctaLabel !== undefined
        ? input.ctaLabel?.trim() || null
        : existing.cta_label,
      input.audience ?? existing.audience,
      input.sortOrder ?? existing.sort_order,
      input.isActive === undefined
        ? existing.is_active
        : input.isActive
          ? 1
          : 0,
      input.startsAt !== undefined ? input.startsAt || null : existing.starts_at,
      input.endsAt !== undefined ? input.endsAt || null : existing.ends_at,
      userId,
      id,
    ],
  );
  return true;
}

export async function deleteCampaign(id: number) {
  const [result] = await pool.query<ResultSetHeader>(
    `DELETE FROM campaigns WHERE id = ?`,
    [id],
  );
  return result.affectedRows > 0;
}

export function serializeCampaign(row: CampaignRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    imageUrl: row.image_url,
    location: row.location,
    linkUrl: row.link_url,
    ctaLabel: row.cta_label,
    audience: row.audience,
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
