import { query } from '../config/db';

export interface ReportScope {
  isAdmin: boolean;
  facilityId: number | null;
  from?: string;
  to?: string;
}

function facilityFilter(alias: string, scope: ReportScope) {
  return scope.isAdmin ? '' : ` AND ${alias}.facility_id = :facilityId`;
}

function dateFilter(alias: string, column: string, scope: ReportScope) {
  const filters: string[] = [];
  if (scope.from) filters.push(` AND ${alias}.${column} >= :from`);
  if (scope.to) filters.push(` AND ${alias}.${column} < DATE_ADD(:to, INTERVAL 1 DAY)`);
  return filters.join('');
}

function params(scope: ReportScope) {
  return {
    facilityId: scope.facilityId,
    from: scope.from || null,
    to: scope.to || null,
  };
}

function localDateKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getReportSummary(scope: ReportScope) {
  const encounterWhere = `${facilityFilter('e', scope)}${dateFilter(
    'e',
    'started_at',
    scope,
  )}`;
  const referralWhere = `${facilityFilter('r', scope)}${dateFilter(
    'r',
    'created_at',
    scope,
  )}`;
  const childProfileWhere = `${facilityFilter('cp', scope)}${dateFilter(
    'cp',
    'created_at',
    scope,
  )}`;

  const [
    encounterTypes,
    riskLevels,
    referralStatuses,
    referralWorkflow,
    childProfiles,
    incompleteChildProfiles,
    childEncounters,
    motherUsers,
    activeUsers,
    facilityActivity,
    dailyEncounters,
    dailyReferrals,
    dailyHighRisk,
    ganttTasks,
  ] = await Promise.all([
    query<Array<{ label: string; total: number }>>(
      `SELECT e.encounter_type AS label, COUNT(*) AS total
       FROM encounters e
       WHERE 1=1${encounterWhere}
       GROUP BY e.encounter_type
       ORDER BY total DESC`,
      params(scope),
    ),
    query<Array<{ label: string; total: number }>>(
      `SELECT COALESCE(rs.risk_level, 'unknown') AS label, COUNT(*) AS total
       FROM encounters e
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
       WHERE 1=1${encounterWhere}
       GROUP BY COALESCE(rs.risk_level, 'unknown')
       ORDER BY total DESC`,
      params(scope),
    ),
    query<Array<{ label: string; total: number }>>(
      `SELECT r.status AS label, COUNT(*) AS total
       FROM referrals r
       WHERE 1=1${referralWhere}
       GROUP BY r.status
       ORDER BY total DESC`,
      params(scope),
    ),
    query<Array<{ assigned: number; escalated: number; overdue: number; transferred: number }>>(
      `SELECT
          SUM(CASE WHEN r.assigned_to_user_id IS NOT NULL THEN 1 ELSE 0 END) AS assigned,
          SUM(CASE WHEN r.escalated_at IS NOT NULL THEN 1 ELSE 0 END) AS escalated,
          SUM(CASE WHEN r.follow_up_at IS NOT NULL
                    AND r.follow_up_at < NOW()
                    AND r.status NOT IN ('completed', 'cancelled')
                   THEN 1 ELSE 0 END) AS overdue,
          SUM(CASE WHEN r.transfer_facility_id IS NOT NULL THEN 1 ELSE 0 END) AS transferred
       FROM referrals r
       WHERE 1=1${referralWhere}`,
      params(scope),
    ),
    query<Array<{ total: number }>>(
      `SELECT COUNT(*) AS total
       FROM child_profiles cp
       WHERE 1=1${childProfileWhere}`,
      params(scope),
    ),
    query<Array<{ total: number }>>(
      `SELECT COUNT(*) AS total
       FROM child_profiles cp
       WHERE cp.profile_confirmed_at IS NULL${childProfileWhere}`,
      params(scope),
    ),
    query<Array<{ total: number }>>(
      `SELECT COUNT(*) AS total
       FROM encounters e
       WHERE e.encounter_type = 'child'${encounterWhere}`,
      params(scope),
    ),
    query<Array<{ total: number }>>(
      `SELECT COUNT(DISTINCT u.id) AS total
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles ro ON ro.id = ur.role_id
       WHERE ro.code = 'mother'
         AND u.is_active = 1`,
    ),
    query<Array<{ total: number }>>(
      `SELECT COUNT(*) AS total FROM users WHERE is_active = 1`,
    ),
    query<Array<{ facilityName: string; encounters: number; referrals: number }>>(
      `SELECT COALESCE(f.name, 'Unassigned') AS facilityName,
              COUNT(DISTINCT e.id) AS encounters,
              COUNT(DISTINCT r.id) AS referrals
       FROM encounters e
       LEFT JOIN facilities f ON f.id = e.facility_id
       LEFT JOIN referrals r ON r.encounter_id = e.id
       WHERE 1=1${encounterWhere}
       GROUP BY COALESCE(f.name, 'Unassigned')
       ORDER BY encounters DESC
       LIMIT 8`,
      params(scope),
    ),
    query<Array<{ day: string; total: number }>>(
      `SELECT DATE(e.started_at) AS day, COUNT(*) AS total
       FROM encounters e
       WHERE e.started_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)${facilityFilter('e', scope)}
       GROUP BY DATE(e.started_at)
       ORDER BY day ASC`,
      params(scope),
    ),
    query<Array<{ day: string; total: number }>>(
      `SELECT DATE(r.created_at) AS day, COUNT(*) AS total
       FROM referrals r
       WHERE r.created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)${facilityFilter('r', scope)}
       GROUP BY DATE(r.created_at)
       ORDER BY day ASC`,
      params(scope),
    ),
    query<Array<{ day: string; total: number }>>(
      `SELECT DATE(e.started_at) AS day, COUNT(*) AS total
       FROM encounters e
       JOIN risk_scores rs ON rs.encounter_id = e.id
       WHERE e.started_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
         AND rs.risk_level IN ('high', 'critical', 'emergency')
         ${facilityFilter('e', scope)}
       GROUP BY DATE(e.started_at)
       ORDER BY day ASC`,
      params(scope),
    ),
    query<
      Array<{
        id: number;
        label: string;
        status: string;
        priority: string;
        startAt: Date;
        endAt: Date;
      }>
    >(
      `SELECT r.id,
              CONCAT(u.full_name, ' · ', r.status) AS label,
              r.status,
              r.priority,
              r.created_at AS startAt,
              COALESCE(
                r.closed_at,
                r.follow_up_at,
                r.escalated_at,
                r.reviewed_at,
                DATE_ADD(r.created_at, INTERVAL 2 DAY)
              ) AS endAt
       FROM referrals r
       JOIN encounters e ON e.id = r.encounter_id
       JOIN users u ON u.id = e.patient_user_id
       WHERE 1=1${referralWhere}
       ORDER BY r.created_at DESC
       LIMIT 12`,
      params(scope),
    ),
  ]);

  const totalEncounters = encounterTypes.reduce((sum, row) => sum + Number(row.total), 0);
  const totalReferrals = referralStatuses.reduce((sum, row) => sum + Number(row.total), 0);
  const highRiskCases =
    riskLevels.find((row) => row.label === 'high')?.total ||
    riskLevels.find((row) => row.label === 'critical')?.total ||
    0;

  const dailyByKey = new Map<
    string,
    { date: string; encounters: number; referrals: number; highRisk: number }
  >(
    Array.from({ length: 14 }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (13 - index));
      const key = localDateKey(date);
      return [key, { date: key, encounters: 0, referrals: 0, highRisk: 0 }];
    }),
  );

  for (const row of dailyEncounters) {
    const key = localDateKey(row.day);
    const entry = dailyByKey.get(key);
    if (entry) entry.encounters = Number(row.total);
  }
  for (const row of dailyReferrals) {
    const key = localDateKey(row.day);
    const entry = dailyByKey.get(key);
    if (entry) entry.referrals = Number(row.total);
  }
  for (const row of dailyHighRisk) {
    const key = localDateKey(row.day);
    const entry = dailyByKey.get(key);
    if (entry) entry.highRisk = Number(row.total);
  }

  return {
    totals: {
      encounters: totalEncounters,
      referrals: totalReferrals,
      pendingReferrals:
        referralStatuses.find((row) => row.label === 'pending')?.total || 0,
      completedReferrals:
        referralStatuses.find((row) => row.label === 'completed')?.total || 0,
      assignedReferrals: referralWorkflow[0]?.assigned || 0,
      escalatedReferrals: referralWorkflow[0]?.escalated || 0,
      overdueFollowUps: referralWorkflow[0]?.overdue || 0,
      transferredReferrals: referralWorkflow[0]?.transferred || 0,
      highRiskCases: Number(highRiskCases),
      childProfiles: childProfiles[0]?.total || 0,
      incompleteChildProfiles: incompleteChildProfiles[0]?.total || 0,
      childEncounterCases: childEncounters[0]?.total || 0,
      mothers: motherUsers[0]?.total || 0,
      activeUsers: activeUsers[0]?.total || 0,
    },
    encounterTypes,
    riskLevels,
    referralStatuses,
    facilityActivity,
    dailyActivity: Array.from(dailyByKey.values()),
    ganttTasks: ganttTasks.map((task) => ({
      id: Number(task.id),
      label: task.label,
      status: task.status,
      priority: task.priority,
      startAt: new Date(task.startAt).toISOString(),
      endAt: new Date(task.endAt).toISOString(),
    })),
  };
}

export async function getEncounterReport(scope: ReportScope) {
  const where = `${facilityFilter('e', scope)}${dateFilter('e', 'started_at', scope)}`;
  return query(
    `SELECT e.id, e.encounter_type AS encounterType, e.input_mode AS inputMode,
            e.status, e.started_at AS startedAt, e.completed_at AS completedAt,
            u.full_name AS patientName, f.name AS facilityName,
            rs.risk_level AS riskLevel, rs.recommended_action AS recommendedAction,
            rs.score
     FROM encounters e
     JOIN users u ON u.id = e.patient_user_id
     LEFT JOIN facilities f ON f.id = e.facility_id
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     WHERE 1=1${where}
     ORDER BY e.started_at DESC
     LIMIT 500`,
    params(scope),
  );
}

export async function getChildReport(scope: ReportScope) {
  const profileWhere = `${facilityFilter('cp', scope)}${dateFilter(
    'cp',
    'created_at',
    scope,
  )}`;
  const encounterWhere = `${facilityFilter('e', scope)}${dateFilter(
    'e',
    'started_at',
    scope,
  )}`;

  const [profiles, encounterCases] = await Promise.all([
    query(
      `SELECT CONCAT('profile-', cp.id) AS id, 'profile' AS sourceType,
              cp.full_name AS childName, cp.sex, cp.date_of_birth AS dateOfBirth,
              f.name AS facilityName, GROUP_CONCAT(DISTINCT cg.full_name) AS guardianNames,
              GROUP_CONCAT(DISTINCT crf.flag_label) AS activeRiskFlags,
              cp.created_at AS recordedAt
       FROM child_profiles cp
       LEFT JOIN facilities f ON f.id = cp.facility_id
       LEFT JOIN child_guardian_links cgl ON cgl.child_id = cp.id
       LEFT JOIN child_guardians cg ON cg.id = cgl.guardian_id
       LEFT JOIN child_risk_flags crf ON crf.child_id = cp.id AND crf.status = 'active'
       WHERE 1=1${profileWhere}
       GROUP BY cp.id
       ORDER BY cp.created_at DESC
       LIMIT 500`,
      params(scope),
    ),
    query(
      `SELECT CONCAT('encounter-', e.id) AS id, 'encounter' AS sourceType,
              CONCAT(u.full_name, '''s child case') AS childName,
              NULL AS sex, NULL AS dateOfBirth, f.name AS facilityName,
              u.full_name AS guardianNames, NULL AS activeRiskFlags,
              e.started_at AS recordedAt, rs.risk_level AS riskLevel
       FROM encounters e
       JOIN users u ON u.id = e.patient_user_id
       LEFT JOIN facilities f ON f.id = e.facility_id
       LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
       WHERE e.encounter_type = 'child'${encounterWhere}
       ORDER BY e.started_at DESC
       LIMIT 500`,
      params(scope),
    ),
  ]);

  return [...(profiles as unknown[]), ...(encounterCases as unknown[])];
}

export async function getMotherReport(_scope: ReportScope) {
  return query(
    `SELECT u.id, u.full_name AS fullName, u.phone, u.email,
            f.name AS facilityName, u.is_active AS isActive,
            COUNT(DISTINCT e.id) AS encounters,
            COUNT(DISTINCT cp.id) AS childProfiles,
            COUNT(DISTINCT r.id) AS referrals
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles ro ON ro.id = ur.role_id
     LEFT JOIN facilities f ON f.id = u.facility_id
     LEFT JOIN encounters e ON e.patient_user_id = u.id
     LEFT JOIN referrals r ON r.encounter_id = e.id
     LEFT JOIN child_guardians cg ON cg.linked_user_id = u.id
     LEFT JOIN child_guardian_links cgl ON cgl.guardian_id = cg.id
     LEFT JOIN child_profiles cp ON cp.id = cgl.child_id
     WHERE ro.code = 'mother'
     GROUP BY u.id
     ORDER BY u.full_name
     LIMIT 500`,
  );
}

export async function getReferralReport(scope: ReportScope) {
  const where = `${facilityFilter('r', scope)}${dateFilter('r', 'created_at', scope)}`;
  return query(
    `SELECT r.id, r.priority, r.status, r.reason,
            r.created_at AS createdAt, r.reviewed_at AS reviewedAt,
            r.closed_at AS closedAt, r.outcome_notes AS outcomeNotes,
            r.follow_up_at AS followUpAt, r.escalated_at AS escalatedAt,
            r.escalation_reason AS escalationReason,
            r.workflow_notes AS workflowNotes,
            e.encounter_type AS encounterType, u.full_name AS patientName,
            f.name AS facilityName,
            assigned.full_name AS assignedTo,
            tf.name AS transferFacility
     FROM referrals r
     JOIN encounters e ON e.id = r.encounter_id
     JOIN users u ON u.id = e.patient_user_id
     LEFT JOIN facilities f ON f.id = r.facility_id
     LEFT JOIN users assigned ON assigned.id = r.assigned_to_user_id
     LEFT JOIN facilities tf ON tf.id = r.transfer_facility_id
     WHERE 1=1${where}
     ORDER BY r.created_at DESC
     LIMIT 500`,
    params(scope),
  );
}

export async function getFacilityReport(scope: ReportScope) {
  const encounterDate = dateFilter('e', 'started_at', scope);
  const facilityScope = scope.isAdmin ? '' : ' AND f.id = :facilityId';
  return query(
    `SELECT f.id, f.name, f.code, f.district, f.ward,
            COUNT(DISTINCT u.id) AS users,
            COUNT(DISTINCT e.id) AS encounters,
            COUNT(DISTINCT CASE WHEN e.encounter_type = 'maternal' THEN e.id END) AS maternalEncounters,
            COUNT(DISTINCT CASE WHEN e.encounter_type = 'child' THEN e.id END) AS childEncounters,
            COUNT(DISTINCT r.id) AS referrals,
            COUNT(DISTINCT CASE WHEN rs.risk_level = 'high' THEN e.id END) AS highRiskCases
     FROM facilities f
     LEFT JOIN users u ON u.facility_id = f.id
     LEFT JOIN encounters e ON e.facility_id = f.id${encounterDate}
     LEFT JOIN risk_scores rs ON rs.encounter_id = e.id
     LEFT JOIN referrals r ON r.facility_id = f.id
     WHERE 1=1${facilityScope}
     GROUP BY f.id
     ORDER BY encounters DESC, f.name
     LIMIT 500`,
    params(scope),
  );
}
