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

  const dismissals = await query<{
    source_key: string;
    dismissed_at: string;
    is_deleted: number | boolean;
  }[]>(
    `SELECT source_key, dismissed_at, COALESCE(is_deleted, 0) AS is_deleted
     FROM notification_dismissals
     WHERE user_id = :userId`,
    { userId },
  ).catch(() => []);
  const dismissedAtByKey = new Map(
    dismissals.map((row) => [String(row.source_key), String(row.dismissed_at)]),
  );
  const deletedKeys = new Set(
    dismissals
      .filter((row) => Number(row.is_deleted) === 1)
      .map((row) => String(row.source_key)),
  );

  let referralAlerts: Record<string, unknown>[] = [];
  let profileAlerts: Record<string, unknown>[] = [];
  let immunizationAlerts: Record<string, unknown>[] = [];
  let sosAlerts: Record<string, unknown>[] = [];
  let careChatAlerts: Record<string, unknown>[] = [];

  const canReadAll =
    user.permissions.includes('patient:read_all') ||
    user.permissions.includes('user:manage')
      ? 1
      : 0;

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
        canReadAll,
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
        canReadAll,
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
        canReadAll,
      },
    ).catch(() => []);

    // Open mobile SOS / critical assistance — so admin web Alerts always show them
    // even if this user was not in the original fan-out.
    sosAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('sos-incident-', i.id) AS id,
              CASE
                WHEN i.category = 'domestic_abuse' THEN 'safety_alert'
                WHEN LOWER(i.title) LIKE '%sos%' OR i.severity = 'critical'
                  THEN 'sos_alert'
                ELSE 'assistance_request'
              END AS type,
              CASE
                WHEN LOWER(i.title) LIKE '%sos%'
                  THEN CONCAT('SOS: ', COALESCE(mother.full_name, 'a mother'))
                ELSE i.title
              END AS title,
              COALESCE(i.description, i.title) AS message,
              'incident' AS resourceType,
              i.id AS resourceId,
              i.severity AS severity,
              NULL AS readAt,
              i.occurred_at AS createdAt,
              'derived' AS source
       FROM incidents i
       LEFT JOIN users mother ON mother.id = i.mother_user_id
       WHERE i.status IN ('open', 'monitoring')
         AND (
           i.category = 'domestic_abuse'
           OR (
             i.category = 'assistance_request'
             AND (i.severity = 'critical' OR LOWER(i.title) LIKE '%sos%')
           )
         )
         AND (
           :canReadAll = 1
           OR (:facilityId IS NOT NULL AND i.facility_id = :facilityId)
         )
       ORDER BY i.occurred_at DESC
       LIMIT 40`,
      {
        facilityId: user.facilityId,
        canReadAll,
      },
    ).catch(() => []);

    // Recent mother↔caregiver chats so admin Alerts / Care chat stay in sync.
    careChatAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('care-convo-', c.id) AS id,
              'care_message' AS type,
              CONCAT('Care chat: ', m.full_name, ' ↔ ', g.full_name) AS title,
              COALESCE(
                (
                  SELECT msg.body FROM care_messages msg
                  WHERE msg.conversation_id = c.id
                  ORDER BY msg.id DESC LIMIT 1
                ),
                'New care messages'
              ) AS message,
              'care_conversation' AS resourceType,
              c.id AS resourceId,
              'info' AS severity,
              NULL AS readAt,
              c.last_message_at AS createdAt,
              'derived' AS source
       FROM care_conversations c
       JOIN users m ON m.id = c.mother_user_id
       JOIN users g ON g.id = c.caregiver_user_id
       WHERE c.last_message_at IS NOT NULL
         AND c.last_message_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)
         AND (
           :canReadAll = 1
           OR (
             :facilityId IS NOT NULL
             AND (m.facility_id = :facilityId OR g.facility_id = :facilityId)
           )
         )
       ORDER BY c.last_message_at DESC
       LIMIT 40`,
      {
        facilityId: user.facilityId,
        canReadAll,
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
              CASE
                WHEN cir.next_scheduled_date < CURDATE() THEN 'missed_immunization'
                ELSE 'upcoming_immunization'
              END AS type,
              CASE
                WHEN cir.next_scheduled_date < CURDATE()
                  THEN CONCAT('Missed immunization: ', cir.vaccine_type)
                ELSE CONCAT('Immunization due: ', cir.vaccine_type)
              END AS title,
              CASE
                WHEN cir.next_scheduled_date < CURDATE()
                  THEN CONCAT('A scheduled immunization is overdue for ', COALESCE(cp.full_name, 'your child'))
                ELSE CONCAT(
                  COALESCE(cp.full_name, 'Your child'),
                  ' has a vaccine scheduled on ',
                  DATE_FORMAT(cir.next_scheduled_date, '%d/%m/%Y')
                )
              END AS message,
              'child_profile' AS resourceType,
              cir.child_id AS resourceId,
              CASE
                WHEN cir.next_scheduled_date < CURDATE() THEN 'warning'
                ELSE 'info'
              END AS severity,
              NULL AS readAt,
              COALESCE(cir.next_scheduled_date, cir.created_at) AS createdAt,
              'derived' AS source
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
         AND (cp.patient_user_id = :userId OR cg.linked_user_id = :userId)
       GROUP BY cir.id
       ORDER BY cir.next_scheduled_date DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    const motherAppointmentAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('appointment-', ca.id) AS id,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE() THEN 'missed_appointment'
                ELSE 'upcoming_appointment'
              END AS type,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE()
                  THEN CONCAT('Missed clinic visit: ', COALESCE(NULLIF(ca.purpose, ''), ca.appointment_type))
                ELSE CONCAT('Clinic visit: ', COALESCE(NULLIF(ca.purpose, ''), ca.appointment_type))
              END AS title,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE()
                  THEN CONCAT('A clinic visit is overdue for ', COALESCE(cp.full_name, 'your child'))
                ELSE CONCAT(
                  COALESCE(cp.full_name, 'Your child'),
                  ' has a clinic visit on ',
                  DATE_FORMAT(ca.scheduled_at, '%d/%m/%Y')
                )
              END AS message,
              'child_profile' AS resourceType,
              ca.child_id AS resourceId,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE() THEN 'warning'
                ELSE 'info'
              END AS severity,
              NULL AS readAt,
              ca.scheduled_at AS createdAt,
              'derived' AS source
       FROM child_appointments ca
       JOIN child_profiles cp ON cp.id = ca.child_id
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE ca.status IN ('scheduled', 'rescheduled')
         AND ca.scheduled_at IS NOT NULL
         AND DATE(ca.scheduled_at) <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
         AND (cp.patient_user_id = :userId OR cg.linked_user_id = :userId)
       GROUP BY ca.id
       ORDER BY ca.scheduled_at DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    const motherClinicVisitAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('clinic-visit-', ccv.id) AS id,
              CASE
                WHEN ccv.next_visit_date < CURDATE() THEN 'missed_clinic_visit'
                ELSE 'upcoming_clinic_visit'
              END AS type,
              CASE
                WHEN ccv.next_visit_date < CURDATE()
                  THEN 'Return clinic visit overdue'
                ELSE 'Return clinic visit coming up'
              END AS title,
              CASE
                WHEN ccv.next_visit_date < CURDATE()
                  THEN CONCAT('A return visit is overdue for ', COALESCE(cp.full_name, 'your child'))
                ELSE CONCAT(
                  COALESCE(cp.full_name, 'Your child'),
                  ' should return to clinic by ',
                  DATE_FORMAT(ccv.next_visit_date, '%d/%m/%Y')
                )
              END AS message,
              'child_profile' AS resourceType,
              ccv.child_id AS resourceId,
              CASE
                WHEN ccv.next_visit_date < CURDATE() THEN 'warning'
                ELSE 'info'
              END AS severity,
              NULL AS readAt,
              ccv.next_visit_date AS createdAt,
              'derived' AS source
       FROM child_clinic_visits ccv
       JOIN child_profiles cp ON cp.id = ccv.child_id
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       WHERE ccv.next_visit_date IS NOT NULL
         AND ccv.next_visit_date <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
         AND (cp.patient_user_id = :userId OR cg.linked_user_id = :userId)
       GROUP BY ccv.id
       ORDER BY ccv.next_visit_date DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    immunizationAlerts = [
      ...immunizationAlerts,
      ...motherAppointmentAlerts,
      ...motherClinicVisitAlerts,
    ];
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
              CASE
                WHEN cir.next_scheduled_date < CURDATE() THEN 'missed_immunization'
                ELSE 'upcoming_immunization'
              END AS type,
              CASE
                WHEN cir.next_scheduled_date < CURDATE()
                  THEN CONCAT('Missed immunization: ', cir.vaccine_type)
                ELSE CONCAT('Immunization due: ', cir.vaccine_type)
              END AS title,
              CASE
                WHEN cir.next_scheduled_date < CURDATE()
                  THEN CONCAT('A scheduled immunization is overdue for ', COALESCE(cp.full_name, CONCAT('child #', cir.child_id)))
                ELSE CONCAT(
                  COALESCE(cp.full_name, CONCAT('Child #', cir.child_id)),
                  ' has a vaccine scheduled on ',
                  DATE_FORMAT(cir.next_scheduled_date, '%d/%m/%Y')
                )
              END AS message,
              'child_profile' AS resourceType,
              cir.child_id AS resourceId,
              CASE
                WHEN cir.next_scheduled_date < CURDATE() THEN 'warning'
                ELSE 'info'
              END AS severity,
              NULL AS readAt,
              COALESCE(cir.next_scheduled_date, cir.created_at) AS createdAt,
              'derived' AS source
       FROM child_immunization_records cir
       JOIN child_profiles cp ON cp.id = cir.child_id
       WHERE cir.status IN ('scheduled', 'missed')
         AND cir.next_scheduled_date IS NOT NULL
         AND cir.next_scheduled_date <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
         AND cp.patient_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       ORDER BY cir.next_scheduled_date DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    const caregiverAppointmentAlerts = await query<Record<string, unknown>[]>(
      `SELECT CONCAT('appointment-', ca.id) AS id,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE() THEN 'missed_appointment'
                ELSE 'upcoming_appointment'
              END AS type,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE()
                  THEN CONCAT('Missed clinic visit: ', COALESCE(NULLIF(ca.purpose, ''), ca.appointment_type))
                ELSE CONCAT('Clinic visit: ', COALESCE(NULLIF(ca.purpose, ''), ca.appointment_type))
              END AS title,
              CONCAT(
                COALESCE(cp.full_name, CONCAT('Child #', ca.child_id)),
                ' — ',
                DATE_FORMAT(ca.scheduled_at, '%d/%m/%Y')
              ) AS message,
              'child_profile' AS resourceType,
              ca.child_id AS resourceId,
              CASE
                WHEN DATE(ca.scheduled_at) < CURDATE() THEN 'warning'
                ELSE 'info'
              END AS severity,
              NULL AS readAt,
              ca.scheduled_at AS createdAt,
              'derived' AS source
       FROM child_appointments ca
       JOIN child_profiles cp ON cp.id = ca.child_id
       WHERE ca.status IN ('scheduled', 'rescheduled')
         AND ca.scheduled_at IS NOT NULL
         AND DATE(ca.scheduled_at) <= DATE_ADD(CURDATE(), INTERVAL 14 DAY)
         AND cp.patient_user_id IN (
           SELECT patient_user_id FROM patient_links
           WHERE linked_user_id = :userId AND status = 'active'
         )
       ORDER BY ca.scheduled_at DESC
       LIMIT 40`,
      { userId },
    ).catch(() => []);

    immunizationAlerts = [...immunizationAlerts, ...caregiverAppointmentAlerts];
  }

  // Avoid duplicate SOS / care-chat rows when the user already has a stored alert.
  const storedIncidentIds = new Set(
    stored
      .filter(
        (row) =>
          String(row.resourceType || '') === 'incident' && row.resourceId != null,
      )
      .map((row) => String(row.resourceId)),
  );
  const storedCareConvoIds = new Set(
    stored
      .filter(
        (row) =>
          String(row.resourceType || '') === 'care_conversation' &&
          row.resourceId != null,
      )
      .map((row) => String(row.resourceId)),
  );
  const sosAlertsDeduped = sosAlerts.filter(
    (row) => !storedIncidentIds.has(String(row.resourceId)),
  );
  const careChatAlertsDeduped = careChatAlerts.filter(
    (row) => !storedCareConvoIds.has(String(row.resourceId)),
  );

  return [
    ...stored,
    ...referralAlerts,
    ...profileAlerts,
    ...immunizationAlerts,
    ...sosAlertsDeduped,
    ...careChatAlertsDeduped,
  ]
    .map((notification) => {
      if (notification.source === 'stored') return notification;
      const key = String(notification.id);
      if (deletedKeys.has(key)) return null;
      const dismissedAt = dismissedAtByKey.get(key);
      if (!dismissedAt) return notification;
      // New chat activity after dismiss should show as unread again.
      if (
        String(notification.resourceType || '') === 'care_conversation' &&
        notification.createdAt
      ) {
        const createdMs = new Date(String(notification.createdAt)).getTime();
        const dismissedMs = new Date(dismissedAt).getTime();
        if (
          Number.isFinite(createdMs) &&
          Number.isFinite(dismissedMs) &&
          createdMs > dismissedMs
        ) {
          return notification;
        }
      }
      return { ...notification, readAt: dismissedAt };
    })
    .filter((notification): notification is Record<string, unknown> => {
      if (!notification) return false;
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
    `INSERT INTO notification_dismissals (user_id, source_key, dismissed_at, is_deleted)
     VALUES (?, ?, NOW(), 0)
     ON DUPLICATE KEY UPDATE
       dismissed_at = VALUES(dismissed_at),
       is_deleted = IF(is_deleted = 1, 1, 0)`,
    [userId, key],
  );
  return true;
}

export async function deleteNotification(id: string | number, userId: number) {
  const key = String(id);
  const numeric = Number(key);
  if (Number.isFinite(numeric) && numeric > 0 && /^\d+$/.test(key)) {
    const [result] = await pool.query(
      `DELETE FROM notifications WHERE id = ? AND user_id = ?`,
      [numeric, userId],
    );
    return Number((result as { affectedRows?: number }).affectedRows || 0) > 0;
  }

  await pool.query(
    `INSERT INTO notification_dismissals (user_id, source_key, dismissed_at, is_deleted)
     VALUES (?, ?, NOW(), 1)
     ON DUPLICATE KEY UPDATE dismissed_at = VALUES(dismissed_at), is_deleted = 1`,
    [userId, key],
  );
  return true;
}

export async function deleteAllNotifications(user: NotificationUser) {
  const unreadAndRead = await listNotifications(user, { status: 'all' });

  const [result] = await pool.query(
    `DELETE FROM notifications WHERE user_id = ?`,
    [user.id],
  );

  for (const notification of unreadAndRead) {
    const id = String(notification.id ?? '');
    if (!/^\d+$/.test(id)) {
      await deleteNotification(id, user.id);
    }
  }

  return Number((result as { affectedRows?: number }).affectedRows || 0);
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
