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

export type NotificationUser = {
  id: number;
  roles: string[];
  permissions: string[];
  facilityId: number | null;
};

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

function isPrivileged(user: NotificationUser) {
  return (
    user.permissions.includes('user:manage') ||
    user.permissions.includes('patient:read_all') ||
    user.permissions.includes('patient:read_facility')
  );
}

function isMother(user: NotificationUser) {
  return user.roles.includes('mother');
}

function isCaregiver(user: NotificationUser) {
  return user.roles.includes('caregiver');
}

export async function listNotifications(
  user: NotificationUser,
  filters: NotificationFilters = {},
) {
  const userId = user.id;

  // Personal inbox only — never include unscoped/broadcast rows for other people.
  const stored = await query<Record<string, unknown>[]>(
    `SELECT id, notification_type AS type, title, message, resource_type AS resourceType,
            resource_id AS resourceId, severity, read_at AS readAt, created_at AS createdAt,
            'stored' AS source
     FROM notifications
     WHERE user_id = :userId
     ORDER BY created_at DESC
     LIMIT 80`,
    { userId },
  ).catch(() => []);

  const dismissals = await query<{ source_key: string; dismissed_at: string }[]>(
    `SELECT source_key, dismissed_at
     FROM notification_dismissals
     WHERE user_id = :userId`,
    { userId },
  ).catch(() => []);
  const dismissedAtByKey = new Map(
    dismissals.map((row) => [String(row.source_key), String(row.dismissed_at)]),
  );

  let referralAlerts: Record<string, unknown>[] = [];
  let profileAlerts: Record<string, unknown>[] = [];
  let immunizationAlerts: Record<string, unknown>[] = [];

  if (isPrivileged(user)) {
    referralAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('referral-', r.id) AS id,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN 'referral_escalated'
                ELSE 'referral_follow_up_overdue'
              END AS type,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN CONCAT('Referral #', r.id, ' escalated')
                ELSE CONCAT('Referral #', r.id, ' follow-up overdue')
              END AS title,
              COALESCE(r.escalation_reason, r.reason) AS message,
              'referral' AS resourceType,
              r.id AS resourceId,
              CASE WHEN r.escalated_at IS NOT NULL THEN 'critical' ELSE 'warning' END AS severity,
              NULL AS readAt,
              COALESCE(r.escalated_at, r.follow_up_at, r.created_at) AS createdAt,
              'derived' AS source
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       WHERE (r.escalated_at IS NOT NULL OR (r.follow_up_at IS NOT NULL AND r.follow_up_at < NOW()))
         AND r.status NOT IN ('completed', 'cancelled')
         AND (
           :facilityId IS NULL
           OR e.facility_id = :facilityId
           OR :canReadAll = 1
         )
       ORDER BY createdAt DESC
       LIMIT 40`,
      {
        facilityId: user.facilityId,
        canReadAll: user.permissions.includes('patient:read_all') ||
          user.permissions.includes('user:manage')
          ? 1
          : 0,
      },
    ).catch(() => []);

    profileAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('child-profile-', cp.id) AS id,
              'child_profile_incomplete' AS type,
              CONCAT('Confirm child profile: ', cp.full_name) AS title,
              'This child profile was generated or still needs confirmation.' AS message,
              'child_profile' AS resourceType,
              cp.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              cp.created_at AS createdAt,
              'derived' AS source
       FROM child_profiles cp
       WHERE cp.profile_confirmed_at IS NULL
         AND (
           :canReadAll = 1
           OR (:facilityId IS NOT NULL AND cp.facility_id = :facilityId)
         )
       ORDER BY cp.created_at DESC
       LIMIT 40`,
      {
        facilityId: user.facilityId,
        canReadAll: user.permissions.includes('patient:read_all') ||
          user.permissions.includes('user:manage')
          ? 1
          : 0,
      },
    ).catch(() => []);

    immunizationAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('immunization-', cir.id) AS id,
              'missed_immunization' AS type,
              CONCAT('Missed immunization: ', cir.vaccine_type) AS title,
              CONCAT('A scheduled immunization is overdue for ', COALESCE(cp.full_name, CONCAT('child #', cir.child_id))) AS message,
              'child_immunization' AS resourceType,
              cir.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              COALESCE(cir.next_scheduled_date, cir.created_at) AS createdAt,
              'derived' AS source
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date < CURDATE()
         AND (
           :canReadAll = 1
           OR (:facilityId IS NOT NULL AND cp.facility_id = :facilityId)
         )
       ORDER BY cir.next_scheduled_date DESC
       LIMIT 40`,
      {
        facilityId: user.facilityId,
        canReadAll: user.permissions.includes('patient:read_all') ||
          user.permissions.includes('user:manage')
          ? 1
          : 0,
      },
    ).catch(() => []);
  } else if (isMother(user)) {
    referralAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('referral-', r.id) AS id,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN 'referral_escalated'
                ELSE 'referral_follow_up_overdue'
              END AS type,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN CONCAT('Referral #', r.id, ' escalated')
                ELSE CONCAT('Referral #', r.id, ' follow-up overdue')
              END AS title,
              COALESCE(r.escalation_reason, r.reason) AS message,
              'referral' AS resourceType,
              r.id AS resourceId,
              CASE WHEN r.escalated_at IS NOT NULL THEN 'critical' ELSE 'warning' END AS severity,
              NULL AS readAt,
              COALESCE(r.escalated_at, r.follow_up_at, r.created_at) AS createdAt,
              'derived' AS source
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       WHERE e.patient_user_id = :userId
         AND (r.escalated_at IS NOT NULL OR (r.follow_up_at IS NOT NULL AND r.follow_up_at < NOW()))
         AND r.status NOT IN ('completed', 'cancelled')
       ORDER BY createdAt DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    profileAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('child-profile-', cp.id) AS id,
              'child_profile_incomplete' AS type,
              CONCAT('Confirm child profile: ', cp.full_name) AS title,
              'This child profile still needs confirmation.' AS message,
              'child_profile' AS resourceType,
              cp.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              cp.created_at AS createdAt,
              'derived' AS source
       FROM child_profiles cp
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE cp.profile_confirmed_at IS NULL
         AND (cp.patient_user_id = :userId OR cg.linked_user_id = :userId)
       GROUP BY cp.id
       ORDER BY cp.created_at DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    immunizationAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('immunization-', cir.id) AS id,
              'missed_immunization' AS type,
              CONCAT('Missed immunization: ', cir.vaccine_type) AS title,
              CONCAT('A scheduled immunization is overdue for ', COALESCE(cp.full_name, 'your child')) AS message,
              'child_immunization' AS resourceType,
              cir.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              COALESCE(cir.next_scheduled_date, cir.created_at) AS createdAt,
              'derived' AS source
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date < CURDATE()
         AND (cp.patient_user_id = :userId OR cg.linked_user_id = :userId)
       GROUP BY cir.id
       ORDER BY cir.next_scheduled_date DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);
  } else if (isCaregiver(user)) {
    referralAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('referral-', r.id) AS id,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN 'referral_escalated'
                ELSE 'referral_follow_up_overdue'
              END AS type,
              CASE
                WHEN r.escalated_at IS NOT NULL THEN CONCAT('Referral #', r.id, ' escalated')
                ELSE CONCAT('Referral #', r.id, ' follow-up overdue')
              END AS title,
              COALESCE(r.escalation_reason, r.reason) AS message,
              'referral' AS resourceType,
              r.id AS resourceId,
              CASE WHEN r.escalated_at IS NOT NULL THEN 'critical' ELSE 'warning' END AS severity,
              NULL AS readAt,
              COALESCE(r.escalated_at, r.follow_up_at, r.created_at) AS createdAt,
              'derived' AS source
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       WHERE (r.escalated_at IS NOT NULL OR (r.follow_up_at IS NOT NULL AND r.follow_up_at < NOW()))
         AND r.status NOT IN ('completed', 'cancelled')
         AND e.patient_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       ORDER BY createdAt DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    profileAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('child-profile-', cp.id) AS id,
              'child_profile_incomplete' AS type,
              CONCAT('Confirm child profile: ', cp.full_name) AS title,
              'A linked patient child profile still needs confirmation.' AS message,
              'child_profile' AS resourceType,
              cp.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              cp.created_at AS createdAt,
              'derived' AS source
       FROM child_profiles cp
       WHERE cp.profile_confirmed_at IS NULL
         AND cp.patient_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       ORDER BY cp.created_at DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    immunizationAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('immunization-', cir.id) AS id,
              'missed_immunization' AS type,
              CONCAT('Missed immunization: ', cir.vaccine_type) AS title,
              CONCAT('A scheduled immunization is overdue for ', COALESCE(cp.full_name, CONCAT('child #', cir.child_id))) AS message,
              'child_immunization' AS resourceType,
              cir.id AS resourceId,
              'warning' AS severity,
              NULL AS readAt,
              COALESCE(cir.next_scheduled_date, cir.created_at) AS createdAt,
              'derived' AS source
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date < CURDATE()
         AND cp.patient_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       ORDER BY cir.next_scheduled_date DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);
  }

  return [...stored, ...referralAlerts, ...profileAlerts, ...immunizationAlerts]
    .map((notification) => {
      if (notification.source === 'stored') return notification;
      const key = String(notification.id);
      const dismissedAt = dismissedAtByKey.get(key);
      if (!dismissedAt) return notification;
      return { ...notification, readAt: dismissedAt };
    })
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

export async function markNotificationRead(id: string | number, userId: number) {
  const key = String(id);
  const numeric = Number(key);
  if (Number.isFinite(numeric) && numeric > 0 && /^\d+$/.test(key)) {
    const [result] = await pool.query(
      `UPDATE notifications SET read_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [numeric, userId],
    );
    return Number((result as { affectedRows?: number }).affectedRows || 0) > 0;
  }

  await pool.query(
    `INSERT INTO notification_dismissals (user_id, source_key, dismissed_at)
     VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE dismissed_at = VALUES(dismissed_at)`,
    [userId, key],
  );
  return true;
}

export async function markAllNotificationsRead(user: NotificationUser) {
  const unread = await listNotifications(user, { status: 'unread' });

  const [result] = await pool.query(
    `UPDATE notifications SET read_at = COALESCE(read_at, NOW())
     WHERE user_id = ? AND read_at IS NULL`,
    [user.id],
  );

  for (const notification of unread) {
    const id = String(notification.id ?? '');
    if (!/^\d+$/.test(id)) {
      await markNotificationRead(id, user.id);
    }
  }

  return Number((result as { affectedRows?: number }).affectedRows || 0);
}

export async function markNotificationsForResource(
  userId: number,
  resourceType: string,
  resourceId: number,
) {
  const [result] = await pool.query(
    `UPDATE notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE user_id = ?
       AND resource_type = ?
       AND resource_id = ?
       AND read_at IS NULL`,
    [userId, resourceType, resourceId],
  );
  return Number((result as { affectedRows?: number }).affectedRows || 0);
}

export type AnnouncementAudience = 'all' | 'mother' | 'caregiver' | 'staff';

export interface AnnouncementInput {
  title: string;
  message?: string | null;
  severity?: 'info' | 'warning' | 'critical';
  audience: AnnouncementAudience;
  facilityId?: number | null;
  createdByUserId: number;
}

async function listAnnouncementRecipientIds(input: {
  audience: AnnouncementAudience;
  facilityId?: number | null;
}): Promise<number[]> {
  const params: Record<string, unknown> = {};
  const facilityFilter =
    input.facilityId != null && input.facilityId > 0
      ? 'AND u.facility_id = :facilityId'
      : '';
  if (input.facilityId != null && input.facilityId > 0) {
    params.facilityId = input.facilityId;
  }

  let roleFilter = '';
  if (input.audience === 'mother') {
    roleFilter = `AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = u.id AND r.code = 'mother'
    )`;
  } else if (input.audience === 'caregiver') {
    roleFilter = `AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = u.id AND r.code = 'caregiver'
    )`;
  } else if (input.audience === 'staff') {
    roleFilter = `AND EXISTS (
      SELECT 1 FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = u.id
        AND r.code IN ('employee_staff', 'nurse_doctor', 'admin')
    )`;
  }

  const rows = await query<Array<{ id: number }>>(
    `SELECT DISTINCT u.id
     FROM users u
     WHERE u.is_active = 1
       ${facilityFilter}
       ${roleFilter}
     ORDER BY u.id`,
    params,
  );
  return rows.map((row) => row.id);
}

/** Fan-out an admin announcement into each recipient's personal inbox. */
export async function createAnnouncement(input: AnnouncementInput) {
  const recipientIds = await listAnnouncementRecipientIds({
    audience: input.audience,
    facilityId: input.facilityId,
  });

  if (recipientIds.length === 0) {
    return { sent: 0, recipientIds: [] as number[] };
  }

  const title = input.title.trim();
  const message = input.message?.trim() || null;
  const severity = input.severity || 'info';
  const type = 'announcement';

  // Batch insert in chunks to keep packet size reasonable.
  const chunkSize = 200;
  for (let i = 0; i < recipientIds.length; i += chunkSize) {
    const chunk = recipientIds.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?)').join(', ');
    const values: unknown[] = [];
    for (const userId of chunk) {
      values.push(
        userId,
        type,
        title,
        message,
        'announcement',
        input.createdByUserId,
        severity,
      );
    }
    await pool.query(
      `INSERT INTO notifications (
         user_id, notification_type, title, message, resource_type, resource_id, severity
       ) VALUES ${placeholders}`,
      values,
    );
  }

  return { sent: recipientIds.length, recipientIds };
}
