import { pool, query } from '../config/db';

export interface NotificationInput {
  userId?: number | null;
  type: string;
  title: string;
  message?: string | null;
  resourceType?: string | null;
  resourceId?: number | null;
  severity?: 'info' | 'warning' | 'critical';
}

export async function createNotification(input: NotificationInput) {
  await pool.query(
    `INSERT INTO notifications (
       user_id, notification_type, title, message, resource_type, resource_id, severity
     )
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.userId || null,
      input.type,
      input.title,
      input.message || null,
      input.resourceType || null,
      input.resourceId || null,
      input.severity || 'info',
    ],
  );
}

export interface NotificationFilters {
  status?: 'all' | 'read' | 'unread';
  severity?: string;
  type?: string;
}

export async function listNotifications(
  userId: number,
  filters: NotificationFilters = {},
) {
  const stored = await query<Record<string, unknown>[]>(
    `SELECT id, notification_type AS type, title, message, resource_type AS resourceType,
            resource_id AS resourceId, severity, read_at AS readAt, created_at AS createdAt,
            'stored' AS source
     FROM notifications
     WHERE user_id IS NULL OR user_id = :userId
     ORDER BY created_at DESC
     LIMIT 80`,
    { userId },
  ).catch(() => []);

  const referralAlerts = await query<Record<string, unknown>[]>(
    `SELECT CONCAT('referral-', id) AS id,
            CASE
              WHEN escalated_at IS NOT NULL THEN 'referral_escalated'
              ELSE 'referral_follow_up_overdue'
            END AS type,
            CASE
              WHEN escalated_at IS NOT NULL THEN CONCAT('Referral #', id, ' escalated')
              ELSE CONCAT('Referral #', id, ' follow-up overdue')
            END AS title,
            COALESCE(escalation_reason, reason) AS message,
            'referral' AS resourceType,
            id AS resourceId,
            CASE WHEN escalated_at IS NOT NULL THEN 'critical' ELSE 'warning' END AS severity,
            NULL AS readAt,
            COALESCE(escalated_at, follow_up_at, created_at) AS createdAt,
            'derived' AS source
     FROM referrals
     WHERE (escalated_at IS NOT NULL OR (follow_up_at IS NOT NULL AND follow_up_at < NOW()))
       AND status NOT IN ('completed', 'cancelled')
     ORDER BY createdAt DESC
     LIMIT 40`,
  ).catch(() => []);

  const profileAlerts = await query<Record<string, unknown>[]>(
    `SELECT CONCAT('child-profile-', id) AS id,
            'child_profile_incomplete' AS type,
            CONCAT('Confirm child profile: ', full_name) AS title,
            'This child profile was generated or still needs confirmation.' AS message,
            'child_profile' AS resourceType,
            id AS resourceId,
            'warning' AS severity,
            NULL AS readAt,
            created_at AS createdAt,
            'derived' AS source
     FROM child_profiles
     WHERE profile_confirmed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 40`,
  ).catch(() => []);

  const immunizationAlerts = await query<Record<string, unknown>[]>(
    `SELECT CONCAT('immunization-', id) AS id,
            'missed_immunization' AS type,
            CONCAT('Missed immunization: ', vaccine_type) AS title,
            CONCAT('A scheduled immunization is overdue for child #', child_id) AS message,
            'child_immunization' AS resourceType,
            id AS resourceId,
            'warning' AS severity,
            NULL AS readAt,
            COALESCE(next_scheduled_date, created_at) AS createdAt,
            'derived' AS source
     FROM child_immunization_records
     WHERE status IN ('scheduled', 'missed')
       AND next_scheduled_date IS NOT NULL
       AND next_scheduled_date < CURDATE()
     ORDER BY next_scheduled_date DESC
     LIMIT 40`,
  ).catch(() => []);

  return [...stored, ...referralAlerts, ...profileAlerts, ...immunizationAlerts]
    .filter((notification) => {
      if (filters.status === 'read' && !notification.readAt) return false;
      if (filters.status === 'unread' && notification.readAt) return false;
      if (
        filters.severity &&
        filters.severity !== 'all' &&
        notification.severity !== filters.severity
      ) {
        return false;
      }
      if (filters.type && filters.type !== 'all' && notification.type !== filters.type) {
        return false;
      }
      return true;
    })
    .sort(
      (a, b) =>
        new Date(String(b.createdAt)).getTime() -
        new Date(String(a.createdAt)).getTime(),
    )
    .slice(0, 100);
}

export async function markNotificationRead(id: number, userId: number) {
  const [result] = await pool.query(
    `UPDATE notifications SET read_at = NOW()
     WHERE id = ? AND (user_id IS NULL OR user_id = ?)`,
    [id, userId],
  );
  return Number((result as { affectedRows?: number }).affectedRows || 0) > 0;
}

export async function markAllNotificationsRead(userId: number) {
  const [result] = await pool.query(
    `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
     WHERE user_id IS NULL OR user_id = ?`,
    [userId],
  );
  return Number((result as { affectedRows?: number }).affectedRows || 0);
}
