import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export type CarePartner = {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  relationship: string | null;
  facility_name: string | null;
  ward_name: string | null;
  caregiver_ward_names: string | null;
  language_pref: string | null;
  is_active: number;
};

export async function listLinkedCaregiversForMother(motherUserId: number) {
  return query<CarePartner[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, pl.relationship,
            f.name AS facility_name, w.name AS ward_name, u.language_pref, u.is_active,
            (SELECT GROUP_CONCAT(DISTINCT w2.name ORDER BY w2.name SEPARATOR ', ')
               FROM caregiver_wards cw2
               JOIN wards w2 ON w2.id = cw2.ward_id
              WHERE cw2.user_id = u.id) AS caregiver_ward_names
     FROM patient_links pl
     JOIN users u ON u.id = pl.linked_user_id
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN wards w ON w.id = u.ward_id
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id AND r.code = 'caregiver'
     WHERE pl.patient_user_id = :motherUserId
       AND pl.status = 'active'
       AND u.is_active = 1
     GROUP BY u.id, u.full_name, u.phone, u.email, pl.relationship,
              f.name, w.name, u.language_pref, u.is_active
     ORDER BY u.full_name`,
    { motherUserId },
  );
}

export async function listLinkedMothersForCaregiver(caregiverUserId: number) {
  return query<CarePartner[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, pl.relationship,
            f.name AS facility_name, w.name AS ward_name, u.language_pref, u.is_active,
            NULL AS caregiver_ward_names
     FROM patient_links pl
     JOIN users u ON u.id = pl.patient_user_id
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN wards w ON w.id = u.ward_id
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
     WHERE pl.linked_user_id = :caregiverUserId
       AND pl.status = 'active'
       AND u.is_active = 1
     GROUP BY u.id, u.full_name, u.phone, u.email, pl.relationship,
              f.name, w.name, u.language_pref, u.is_active
     ORDER BY u.full_name`,
    { caregiverUserId },
  );
}

export async function usersAreLinked(motherUserId: number, caregiverUserId: number) {
  const rows = await query<Array<{ id: number }>>(
    `SELECT pl.id
     FROM patient_links pl
     WHERE pl.patient_user_id = :motherUserId
       AND pl.linked_user_id = :caregiverUserId
       AND pl.status = 'active'
     LIMIT 1`,
    { motherUserId, caregiverUserId },
  );
  return rows.length > 0;
}

export async function listConversationsForUser(userId: number) {
  return query<
    Array<{
      id: number;
      mother_user_id: number;
      caregiver_user_id: number;
      partner_name: string;
      partner_phone: string | null;
      last_message_at: Date | null;
      last_body: string | null;
    }>
  >(
    `SELECT c.id, c.mother_user_id, c.caregiver_user_id,
            CASE
              WHEN c.mother_user_id = :userId THEN caregiver.full_name
              ELSE mother.full_name
            END AS partner_name,
            CASE
              WHEN c.mother_user_id = :userId THEN caregiver.phone
              ELSE mother.phone
            END AS partner_phone,
            c.last_message_at,
            (
              SELECT m.body FROM care_messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.id DESC LIMIT 1
            ) AS last_body
     FROM care_conversations c
     JOIN users mother ON mother.id = c.mother_user_id
     JOIN users caregiver ON caregiver.id = c.caregiver_user_id
     WHERE c.mother_user_id = :userId
        OR c.caregiver_user_id = :userId
     ORDER BY COALESCE(c.last_message_at, c.created_at) DESC`,
    { userId },
  );
}

export async function getOrCreateConversation(
  motherUserId: number,
  caregiverUserId: number,
) {
  const existing = await query<Array<{ id: number }>>(
    `SELECT id FROM care_conversations
     WHERE mother_user_id = :motherUserId
       AND caregiver_user_id = :caregiverUserId
     LIMIT 1`,
    { motherUserId, caregiverUserId },
  );
  if (existing[0]) return existing[0].id;

  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO care_conversations (mother_user_id, caregiver_user_id)
     VALUES (?, ?)`,
    [motherUserId, caregiverUserId],
  );
  return result.insertId;
}

export async function listAllConversations(options?: {
  q?: string;
  facilityId?: number | null;
}) {
  const q = options?.q?.trim() || '';
  const facilityId = options?.facilityId ?? null;

  return query<
    Array<{
      id: number;
      mother_user_id: number;
      caregiver_user_id: number;
      mother_name: string;
      mother_phone: string | null;
      mother_email: string | null;
      caregiver_name: string;
      caregiver_phone: string | null;
      caregiver_email: string | null;
      facility_id: number | null;
      facility_name: string | null;
      last_message_at: Date | null;
      last_body: string | null;
      message_count: number;
    }>
  >(
    `SELECT c.id, c.mother_user_id, c.caregiver_user_id,
            m.full_name AS mother_name, m.phone AS mother_phone, m.email AS mother_email,
            g.full_name AS caregiver_name, g.phone AS caregiver_phone, g.email AS caregiver_email,
            m.facility_id AS facility_id, f.name AS facility_name,
            c.last_message_at,
            (
              SELECT msg.body FROM care_messages msg
              WHERE msg.conversation_id = c.id
              ORDER BY msg.id DESC LIMIT 1
            ) AS last_body,
            (
              SELECT COUNT(*) FROM care_messages msg
              WHERE msg.conversation_id = c.id
            ) AS message_count
     FROM care_conversations c
     JOIN users m ON m.id = c.mother_user_id
     JOIN users g ON g.id = c.caregiver_user_id
     LEFT JOIN facilities f ON f.id = m.facility_id
     WHERE (:facilityId IS NULL OR m.facility_id = :facilityId OR g.facility_id = :facilityId)
       AND (
         :q = ''
         OR m.full_name LIKE CONCAT('%', :q, '%')
         OR g.full_name LIKE CONCAT('%', :q, '%')
         OR m.phone LIKE CONCAT('%', :q, '%')
         OR g.phone LIKE CONCAT('%', :q, '%')
         OR m.email LIKE CONCAT('%', :q, '%')
         OR g.email LIKE CONCAT('%', :q, '%')
       )
     ORDER BY COALESCE(c.last_message_at, c.created_at) DESC`,
    { q, facilityId },
  );
}

export async function getConversationById(conversationId: number) {
  const rows = await query<
    Array<{
      id: number;
      mother_user_id: number;
      caregiver_user_id: number;
      mother_name: string;
      mother_phone: string | null;
      mother_email: string | null;
      mother_facility_name: string | null;
      mother_ward_name: string | null;
      mother_language_pref: string | null;
      mother_is_active: number;
      caregiver_name: string;
      caregiver_phone: string | null;
      caregiver_email: string | null;
      caregiver_facility_name: string | null;
      caregiver_ward_name: string | null;
      caregiver_ward_names: string | null;
      caregiver_language_pref: string | null;
      caregiver_is_active: number;
    }>
  >(
    `SELECT c.id, c.mother_user_id, c.caregiver_user_id,
            m.full_name AS mother_name, m.phone AS mother_phone, m.email AS mother_email,
            mf.name AS mother_facility_name, mw.name AS mother_ward_name,
            m.language_pref AS mother_language_pref, m.is_active AS mother_is_active,
            g.full_name AS caregiver_name, g.phone AS caregiver_phone, g.email AS caregiver_email,
            gf.name AS caregiver_facility_name, gw.name AS caregiver_ward_name,
            (SELECT GROUP_CONCAT(DISTINCT w2.name ORDER BY w2.name SEPARATOR ', ')
               FROM caregiver_wards cw2
               JOIN wards w2 ON w2.id = cw2.ward_id
              WHERE cw2.user_id = g.id) AS caregiver_ward_names,
            g.language_pref AS caregiver_language_pref, g.is_active AS caregiver_is_active
     FROM care_conversations c
     JOIN users m ON m.id = c.mother_user_id
     JOIN users g ON g.id = c.caregiver_user_id
     LEFT JOIN facilities mf ON mf.id = m.facility_id
     LEFT JOIN facilities gf ON gf.id = g.facility_id
     LEFT JOIN wards mw ON mw.id = m.ward_id
     LEFT JOIN wards gw ON gw.id = g.ward_id
     WHERE c.id = :conversationId
     LIMIT 1`,
    { conversationId },
  );
  return rows[0] || null;
}

function isMissingColumnError(err: unknown, column: string) {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes('Unknown column') && message.includes(column);
}

export async function listMessages(conversationId: number, afterId?: number) {
  type Row = {
    id: number;
    conversation_id: number;
    sender_user_id: number;
    sender_name: string;
    sent_by_user_id: number | null;
    sent_by_name: string | null;
    body: string;
    message_type: 'text' | 'voice' | 'image' | 'file';
    media_path: string | null;
    media_mime: string | null;
    media_name: string | null;
    duration_ms: number | null;
    created_at: Date;
  };

  try {
    return await query<Row[]>(
      `SELECT m.id, m.conversation_id, m.sender_user_id, u.full_name AS sender_name,
              m.sent_by_user_id, sb.full_name AS sent_by_name,
              m.body, m.message_type, m.media_path, m.media_mime, m.media_name,
              m.duration_ms, m.created_at
       FROM care_messages m
       JOIN users u ON u.id = m.sender_user_id
       LEFT JOIN users sb ON sb.id = m.sent_by_user_id
       WHERE m.conversation_id = :conversationId
         AND (:afterId IS NULL OR m.id > :afterId)
       ORDER BY m.id ASC
       LIMIT 500`,
      { conversationId, afterId: afterId ?? null },
    );
  } catch (err) {
    // Older DBs before migration 030.
    if (!isMissingColumnError(err, 'media_name')) throw err;
    const rows = await query<Array<Omit<Row, 'media_name'>>>(
      `SELECT m.id, m.conversation_id, m.sender_user_id, u.full_name AS sender_name,
              m.sent_by_user_id, sb.full_name AS sent_by_name,
              m.body, m.message_type, m.media_path, m.media_mime,
              m.duration_ms, m.created_at
       FROM care_messages m
       JOIN users u ON u.id = m.sender_user_id
       LEFT JOIN users sb ON sb.id = m.sent_by_user_id
       WHERE m.conversation_id = :conversationId
         AND (:afterId IS NULL OR m.id > :afterId)
       ORDER BY m.id ASC
       LIMIT 500`,
      { conversationId, afterId: afterId ?? null },
    );
    return rows.map((row) => ({ ...row, media_name: null }));
  }
}

export async function getMessageById(messageId: number) {
  type Row = {
    id: number;
    conversation_id: number;
    sender_user_id: number;
    body: string;
    message_type: 'text' | 'voice' | 'image' | 'file';
    media_path: string | null;
    media_mime: string | null;
    media_name: string | null;
    duration_ms: number | null;
    mother_user_id: number;
    caregiver_user_id: number;
  };

  try {
    const rows = await query<Row[]>(
      `SELECT m.id, m.conversation_id, m.sender_user_id, m.body, m.message_type,
              m.media_path, m.media_mime, m.media_name, m.duration_ms,
              c.mother_user_id, c.caregiver_user_id
       FROM care_messages m
       JOIN care_conversations c ON c.id = m.conversation_id
       WHERE m.id = :messageId
       LIMIT 1`,
      { messageId },
    );
    return rows[0] || null;
  } catch (err) {
    if (!isMissingColumnError(err, 'media_name')) throw err;
    const rows = await query<Array<Omit<Row, 'media_name'>>>(
      `SELECT m.id, m.conversation_id, m.sender_user_id, m.body, m.message_type,
              m.media_path, m.media_mime, m.duration_ms,
              c.mother_user_id, c.caregiver_user_id
       FROM care_messages m
       JOIN care_conversations c ON c.id = m.conversation_id
       WHERE m.id = :messageId
       LIMIT 1`,
      { messageId },
    );
    const row = rows[0];
    return row ? { ...row, media_name: null } : null;
  }
}

export async function sendMessage(input: {
  conversationId: number;
  senderUserId: number;
  body: string;
  sentByUserId?: number | null;
  messageType?: 'text' | 'voice' | 'image' | 'file';
  mediaPath?: string | null;
  mediaMime?: string | null;
  mediaName?: string | null;
  durationMs?: number | null;
}) {
  try {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO care_messages (
         conversation_id, sender_user_id, sent_by_user_id, body,
         message_type, media_path, media_mime, media_name, duration_ms
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.conversationId,
        input.senderUserId,
        input.sentByUserId ?? null,
        input.body,
        input.messageType ?? 'text',
        input.mediaPath ?? null,
        input.mediaMime ?? null,
        input.mediaName ?? null,
        input.durationMs ?? null,
      ],
    );
    await pool.query(
      `UPDATE care_conversations
       SET last_message_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [input.conversationId],
    );
    return result.insertId;
  } catch (err) {
    if (!isMissingColumnError(err, 'media_name')) throw err;
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO care_messages (
         conversation_id, sender_user_id, sent_by_user_id, body,
         message_type, media_path, media_mime, duration_ms
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.conversationId,
        input.senderUserId,
        input.sentByUserId ?? null,
        input.body,
        input.messageType ?? 'text',
        input.mediaPath ?? null,
        input.mediaMime ?? null,
        input.durationMs ?? null,
      ],
    );
    await pool.query(
      `UPDATE care_conversations
       SET last_message_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [input.conversationId],
    );
    return result.insertId;
  }
}
