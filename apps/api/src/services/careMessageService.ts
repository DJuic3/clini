import type { ResultSetHeader } from 'mysql2';
import { pool, query } from '../config/db';

export type CarePartner = {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  relationship: string | null;
};

export async function listLinkedCaregiversForMother(motherUserId: number) {
  return query<CarePartner[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, pl.relationship
     FROM patient_links pl
     JOIN users u ON u.id = pl.linked_user_id
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id AND r.code = 'caregiver'
     WHERE pl.patient_user_id = :motherUserId
       AND pl.status = 'active'
       AND u.is_active = 1
     GROUP BY u.id, u.full_name, u.phone, u.email, pl.relationship
     ORDER BY u.full_name`,
    { motherUserId },
  );
}

export async function listLinkedMothersForCaregiver(caregiverUserId: number) {
  return query<CarePartner[]>(
    `SELECT u.id, u.full_name, u.phone, u.email, pl.relationship
     FROM patient_links pl
     JOIN users u ON u.id = pl.patient_user_id
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id AND r.code = 'mother'
     WHERE pl.linked_user_id = :caregiverUserId
       AND pl.status = 'active'
       AND u.is_active = 1
     GROUP BY u.id, u.full_name, u.phone, u.email, pl.relationship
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

export async function listConversationsForUser(userId: number, isMother: boolean) {
  if (isMother) {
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
              u.full_name AS partner_name, u.phone AS partner_phone,
              c.last_message_at,
              (
                SELECT m.body FROM care_messages m
                WHERE m.conversation_id = c.id
                ORDER BY m.id DESC LIMIT 1
              ) AS last_body
       FROM care_conversations c
       JOIN users u ON u.id = c.caregiver_user_id
       WHERE c.mother_user_id = :userId
       ORDER BY COALESCE(c.last_message_at, c.created_at) DESC`,
      { userId },
    );
  }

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
            u.full_name AS partner_name, u.phone AS partner_phone,
            c.last_message_at,
            (
              SELECT m.body FROM care_messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.id DESC LIMIT 1
            ) AS last_body
     FROM care_conversations c
     JOIN users u ON u.id = c.mother_user_id
     WHERE c.caregiver_user_id = :userId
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

export async function getConversationById(conversationId: number) {
  const rows = await query<
    Array<{
      id: number;
      mother_user_id: number;
      caregiver_user_id: number;
    }>
  >(
    `SELECT id, mother_user_id, caregiver_user_id
     FROM care_conversations WHERE id = :conversationId LIMIT 1`,
    { conversationId },
  );
  return rows[0] || null;
}

export async function listMessages(conversationId: number, afterId?: number) {
  return query<
    Array<{
      id: number;
      conversation_id: number;
      sender_user_id: number;
      sender_name: string;
      body: string;
      created_at: Date;
    }>
  >(
    `SELECT m.id, m.conversation_id, m.sender_user_id, u.full_name AS sender_name,
            m.body, m.created_at
     FROM care_messages m
     JOIN users u ON u.id = m.sender_user_id
     WHERE m.conversation_id = :conversationId
       AND (:afterId IS NULL OR m.id > :afterId)
     ORDER BY m.id ASC
     LIMIT 200`,
    { conversationId, afterId: afterId ?? null },
  );
}

export async function sendMessage(input: {
  conversationId: number;
  senderUserId: number;
  body: string;
}) {
  const [result] = await pool.query<ResultSetHeader>(
    `INSERT INTO care_messages (conversation_id, sender_user_id, body)
     VALUES (?, ?, ?)`,
    [input.conversationId, input.senderUserId, input.body],
  );

  await pool.query(
    `UPDATE care_conversations
     SET last_message_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [input.conversationId],
  );

  return result.insertId;
}
