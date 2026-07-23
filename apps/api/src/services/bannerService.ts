import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool, query } from '../config/db';

export type BannerPlacement = 'home' | 'care' | 'all';
export type BannerAudience = 'all' | 'mother' | 'caregiver' | 'staff';

export interface AdBannerRow {
  id: number;
  title: string;
  body: string | null;
  image_url: string | null;
  link_url: string | null;
  cta_label: string | null;
  placement: BannerPlacement;
  audience: BannerAudience;
  sort_order: number;
  is_active: number | boolean;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  created_at?: Date | string;
  updated_at?: Date | string;
}

export interface AdBannerInput {
  title: string;
  body?: string | null;
  imageUrl?: string | null;
  linkUrl?: string | null;
  ctaLabel?: string | null;
  placement?: BannerPlacement;
  audience?: BannerAudience;
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}

function audienceForRoles(roles: string[]): BannerAudience[] {
  const audiences: BannerAudience[] = ['all'];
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

export async function listAdBanners(options?: { includeInactive?: boolean }) {
  const includeInactive = options?.includeInactive === true;
  return query<AdBannerRow & RowDataPacket>(
    `SELECT id, title, body, image_url, link_url, cta_label, placement, audience,
            sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM ad_banners
     ${includeInactive ? '' : 'WHERE is_active = 1'}
     ORDER BY sort_order ASC, id DESC`,
  );
}

export async function listActiveAdBannersForUser(input: {
  roles: string[];
  placement?: BannerPlacement | 'home';
}) {
  const placement = input.placement || 'home';
  const audiences = audienceForRoles(input.roles);
  const placeholders = audiences.map((_, i) => `:aud${i}`).join(', ');
  const params: Record<string, string> = {};
  audiences.forEach((aud, i) => {
    params[`aud${i}`] = aud;
  });

  return query<AdBannerRow & RowDataPacket>(
    `SELECT id, title, body, image_url, link_url, cta_label, placement, audience,
            sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM ad_banners
     WHERE is_active = 1
       AND audience IN (${placeholders})
       AND (placement = :placement OR placement = 'all')
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
     ORDER BY sort_order ASC, id DESC`,
    { ...params, placement },
  );
}

export async function getAdBanner(id: number) {
  const rows = await query<AdBannerRow & RowDataPacket>(
    `SELECT id, title, body, image_url, link_url, cta_label, placement, audience,
            sort_order, is_active, starts_at, ends_at, created_at, updated_at
     FROM ad_banners
     WHERE id = :id
     LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createAdBanner(userId: number, input: AdBannerInput) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO ad_banners (
      title, body, image_url, link_url, cta_label, placement, audience,
      sort_order, is_active, starts_at, ends_at, created_by_user_id, updated_by_user_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.title.trim(),
      input.body?.trim() || null,
      input.imageUrl?.trim() || null,
      input.linkUrl?.trim() || null,
      input.ctaLabel?.trim() || null,
      input.placement || 'home',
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

export async function updateAdBanner(
  id: number,
  userId: number,
  input: Partial<AdBannerInput>,
) {
  const existing = await getAdBanner(id);
  if (!existing) return false;

  await pool.query(
    `UPDATE ad_banners SET
      title = ?,
      body = ?,
      image_url = ?,
      link_url = ?,
      cta_label = ?,
      placement = ?,
      audience = ?,
      sort_order = ?,
      is_active = ?,
      starts_at = ?,
      ends_at = ?,
      updated_by_user_id = ?
     WHERE id = ?`,
    [
      input.title?.trim() ?? existing.title,
      input.body !== undefined ? input.body?.trim() || null : existing.body,
      input.imageUrl !== undefined
        ? input.imageUrl?.trim() || null
        : existing.image_url,
      input.linkUrl !== undefined
        ? input.linkUrl?.trim() || null
        : existing.link_url,
      input.ctaLabel !== undefined
        ? input.ctaLabel?.trim() || null
        : existing.cta_label,
      input.placement ?? existing.placement,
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

export async function deleteAdBanner(id: number) {
  const [result] = await pool.query<ResultSetHeader>(
    `DELETE FROM ad_banners WHERE id = ?`,
    [id],
  );
  return result.affectedRows > 0;
}

export function serializeAdBanner(row: AdBannerRow) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    imageUrl: row.image_url,
    linkUrl: row.link_url,
    ctaLabel: row.cta_label,
    placement: row.placement,
    audience: row.audience,
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
