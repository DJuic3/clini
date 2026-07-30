import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';
import { createAnnouncement } from './notificationService';

export type CareTipCategory =
  | 'nutrition'
  | 'hygiene'
  | 'growth'
  | 'immunization'
  | 'breastfeeding'
  | 'safety'
  | 'fitness'
  | 'other';

export type CareTipAudience = 'mother' | 'caregiver' | 'all';

export type CareTipRow = {
  id: number;
  title: string;
  summary: string | null;
  body: string;
  category: CareTipCategory;
  audience: CareTipAudience;
  image_url: string | null;
  sort_order: number;
  is_active: number;
  published_at: Date | null;
  created_by_user_id: number | null;
  updated_by_user_id: number | null;
  created_at: Date;
  updated_at: Date;
};

export type CareTipInput = {
  title: string;
  summary?: string | null;
  body: string;
  category?: CareTipCategory;
  audience?: CareTipAudience;
  imageUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
  publishedAt?: string | null;
};

/** Resolve stored filename or legacy absolute URL into a client-facing path. */
export function careTipImageUrl(
  tipId: number,
  stored: string | null,
): string | null {
  if (!stored) return null;
  const value = stored.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  return `/care-tips/${tipId}/image?v=${encodeURIComponent(value)}`;
}

export function serializeCareTip(row: CareTipRow) {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    audience: row.audience,
    imageUrl: careTipImageUrl(row.id, row.image_url),
    imageStored: Boolean(row.image_url && !/^https?:\/\//i.test(row.image_url)),
    sortOrder: row.sort_order,
    isActive: Boolean(row.is_active),
    publishedAt: row.published_at,
    createdByUserId: row.created_by_user_id,
    updatedByUserId: row.updated_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function setCareTipImage(
  tipId: number,
  userId: number,
  filename: string,
) {
  const existing = await getCareTip(tipId);
  if (!existing) return null;

  await pool.query(
    `UPDATE mother_care_tips
     SET image_url = ?, updated_by_user_id = ?
     WHERE id = ?`,
    [filename, userId, tipId],
  );
  return existing.image_url;
}

export async function clearCareTipImage(tipId: number, userId: number) {
  const existing = await getCareTip(tipId);
  if (!existing) return null;

  await pool.query(
    `UPDATE mother_care_tips
     SET image_url = NULL, updated_by_user_id = ?
     WHERE id = ?`,
    [userId, tipId],
  );
  return existing.image_url;
}

function blank(value?: string | null) {
  const text = (value || '').trim();
  return text.length ? text : null;
}

export async function listCareTips(options?: { includeInactive?: boolean }) {
  const where = options?.includeInactive ? '' : 'WHERE is_active = 1';
  return query<CareTipRow[]>(
    `SELECT *
     FROM mother_care_tips
     ${where}
     ORDER BY sort_order ASC, published_at DESC, id DESC`,
  );
}

export async function listActiveCareTipsForUser(roles: string[]) {
  const isMother = roles.includes('mother');
  const isCaregiver = roles.includes('caregiver');

  const audienceParts = ["audience = 'all'"];
  if (isMother) audienceParts.push("audience = 'mother'");
  // Caregivers author tips for mothers, so they also browse mother-facing tips.
  if (isCaregiver) {
    audienceParts.push("audience = 'caregiver'");
    audienceParts.push("audience = 'mother'");
  }

  return query<CareTipRow[]>(
    `SELECT *
     FROM mother_care_tips
     WHERE is_active = 1
       AND (${audienceParts.join(' OR ')})
       AND (published_at IS NULL OR published_at <= NOW())
     ORDER BY sort_order ASC, published_at DESC, id DESC`,
  );
}

export async function getCareTip(id: number) {
  const rows = await query<CareTipRow[]>(
    `SELECT * FROM mother_care_tips WHERE id = :id LIMIT 1`,
    { id },
  );
  return rows[0] || null;
}

export async function createCareTip(userId: number, input: CareTipInput) {
  const isActive = input.isActive !== false ? 1 : 0;
  const publishedAt =
    blank(input.publishedAt) || (isActive ? new Date() : null);

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO mother_care_tips (
       title, summary, body, category, audience, image_url,
       sort_order, is_active, published_at, created_by_user_id, updated_by_user_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.title.trim(),
      blank(input.summary),
      input.body.trim(),
      input.category || 'other',
      input.audience || 'mother',
      blank(input.imageUrl),
      input.sortOrder ?? 0,
      isActive,
      publishedAt,
      userId,
      userId,
    ],
  );
  return Number(result.insertId);
}

export async function updateCareTip(
  id: number,
  userId: number,
  input: Partial<CareTipInput>,
) {
  const existing = await getCareTip(id);
  if (!existing) return false;

  const title =
    input.title !== undefined ? input.title.trim() : existing.title;
  const body = input.body !== undefined ? input.body.trim() : existing.body;
  const summary =
    input.summary !== undefined ? blank(input.summary) : existing.summary;
  const category = input.category || existing.category;
  const audience = input.audience || existing.audience;
  const imageUrl =
    input.imageUrl !== undefined ? blank(input.imageUrl) : existing.image_url;
  const sortOrder = input.sortOrder ?? existing.sort_order;
  const isActive =
    input.isActive === undefined ? existing.is_active : input.isActive ? 1 : 0;
  let publishedAt: string | Date | null = existing.published_at;
  if (input.publishedAt !== undefined) {
    publishedAt = blank(input.publishedAt);
  } else if (isActive && !existing.published_at) {
    publishedAt = new Date();
  }

  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE mother_care_tips
     SET title = ?,
         summary = ?,
         body = ?,
         category = ?,
         audience = ?,
         image_url = ?,
         sort_order = ?,
         is_active = ?,
         published_at = ?,
         updated_by_user_id = ?
     WHERE id = ?`,
    [
      title,
      summary,
      body,
      category,
      audience,
      imageUrl,
      sortOrder,
      isActive,
      publishedAt,
      userId,
      id,
    ],
  );
  return Number(result.affectedRows) > 0;
}

export async function deleteCareTip(id: number) {
  const [result] = await pool.query<ResultSetHeader>(
    `DELETE FROM mother_care_tips WHERE id = ?`,
    [id],
  );
  return Number(result.affectedRows) > 0;
}

export async function notifyCareTipAudience(input: {
  tipId: number;
  createdByUserId: number;
  facilityId?: number | null;
}) {
  const tip = await getCareTip(input.tipId);
  if (!tip || !tip.is_active) {
    return { sent: 0 };
  }

  const audience =
    tip.audience === 'all'
      ? 'all'
      : tip.audience === 'caregiver'
        ? 'caregiver'
        : 'mother';

  const result = await createAnnouncement({
    title: `New care tip: ${tip.title}`,
    message:
      tip.summary ||
      'Open CliniVoice Care to read this healthy-child tip.',
    severity: 'info',
    audience,
    facilityId: input.facilityId ?? null,
    createdByUserId: input.createdByUserId,
  });

  if (result.recipientIds.length > 0) {
    await pool.query(
      `UPDATE notifications
       SET notification_type = 'care_tip',
           resource_type = 'care_tip',
           resource_id = ?
       WHERE notification_type = 'announcement'
         AND resource_type = 'announcement'
         AND resource_id = ?
         AND created_at >= (NOW() - INTERVAL 2 MINUTE)`,
      [tip.id, input.createdByUserId],
    );
  }

  return { sent: result.sent, tipId: tip.id };
}
