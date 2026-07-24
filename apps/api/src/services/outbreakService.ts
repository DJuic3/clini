import { query } from '../config/db';

export interface OutbreakScope {
  isAdmin: boolean;
  facilityId: number | null;
  from?: string;
  to?: string;
  diseaseId?: number;
}

export type OutbreakLevel = 'normal' | 'watch' | 'alert' | 'critical';

export interface OutbreakDailyPoint {
  day: string;
  diseaseCode: string;
  diseaseName: string;
  category: string;
  facilityId: number | null;
  facilityName: string | null;
  wardId: number | null;
  wardName: string | null;
  cases: number;
  children: number;
}

export interface OutbreakSignal {
  id: string;
  diseaseId: number | null;
  diseaseCode: string;
  diseaseName: string;
  category: string;
  facilityId: number | null;
  facilityName: string | null;
  wardId: number | null;
  wardName: string | null;
  level: OutbreakLevel;
  recentCases7d: number;
  recentChildren7d: number;
  recentCases3d: number;
  baselineWeekly: number;
  ratio: number | null;
  plainReason: string;
  advice: string;
}

function facilityFilter(alias: string, scope: OutbreakScope) {
  return scope.isAdmin ? '' : ` AND ${alias}.facility_id = :facilityId`;
}

function params(scope: OutbreakScope) {
  return {
    facilityId: scope.facilityId,
    from: scope.from || null,
    to: scope.to || null,
    diseaseId: scope.diseaseId || null,
  };
}

function dayKey(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgo(from: Date, n: number) {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
}

function parseDay(value: string) {
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const HIGH_CONCERN = new Set([
  'MEASLES',
  'DIARRHOEA',
  'CHOLERA',
  'MALARIA',
  'PNEUMONIA',
]);

export function scoreOutbreak(input: {
  diseaseCode: string;
  recent3: number;
  recent7: number;
  baselineWeekly: number;
}): { level: OutbreakLevel; plainReason: string; advice: string; ratio: number | null } {
  const { diseaseCode, recent3, recent7, baselineWeekly } = input;
  const ratio =
    baselineWeekly > 0 ? Number((recent7 / baselineWeekly).toFixed(2)) : null;
  const highConcern = HIGH_CONCERN.has(diseaseCode.toUpperCase());

  if (highConcern && recent3 >= 3) {
    return {
      level: 'critical',
      ratio,
      plainReason: `${recent3} children with ${diseaseCode.toLowerCase()} in the last 3 days at this place — unusual for a serious illness.`,
      advice: 'Notify the clinic in-charge and district team today. Review cases for shared school, village, or water source.',
    };
  }

  if (recent7 >= 8 || (ratio != null && ratio >= 3 && recent7 >= 4)) {
    return {
      level: 'critical',
      ratio,
      plainReason: `${recent7} cases in 7 days${
        ratio != null ? ` (about ${ratio}× the usual weekly level)` : ''
      }.`,
      advice: 'Treat as a possible outbreak. Increase case finding and report to the district health office.',
    };
  }

  if (recent7 >= 5 || (ratio != null && ratio >= 2 && recent7 >= 3)) {
    return {
      level: 'alert',
      ratio,
      plainReason: `${recent7} cases in the last week${
        ratio != null ? `, higher than usual (${ratio}× baseline)` : ''
      }.`,
      advice: 'Watch closely for 48 hours. Confirm diagnoses and ask about contacts in the same household or school.',
    };
  }

  if (recent7 >= 3 || (ratio != null && ratio >= 1.5 && recent7 >= 2)) {
    return {
      level: 'watch',
      ratio,
      plainReason: `${recent7} cases in 7 days — more than the quiet baseline for this clinic.`,
      advice: 'Keep recording sick assessments carefully. Recheck tomorrow for a rising trend.',
    };
  }

  return {
    level: 'normal',
    ratio,
    plainReason:
      recent7 === 0
        ? 'No recent sick assessments for this disease here.'
        : `${recent7} case(s) in 7 days — within the usual range.`,
    advice: 'Continue routine child clinic recording.',
  };
}

export async function getOutbreakDailySeries(
  scope: OutbreakScope,
): Promise<OutbreakDailyPoint[]> {
  const diseaseFilter = scope.diseaseId
    ? ' AND csa.disease_id = :diseaseId'
    : '';
  const fromFilter = scope.from
    ? ' AND csa.assessed_at >= :from'
    : ' AND csa.assessed_at >= DATE_SUB(CURDATE(), INTERVAL 56 DAY)';
  const toFilter = scope.to
    ? ' AND csa.assessed_at < DATE_ADD(:to, INTERVAL 1 DAY)'
    : '';

  const rows = await query<
    Array<{
      day: Date | string;
      disease_code: string | null;
      disease_name: string | null;
      category: string | null;
      facility_id: number | null;
      facility_name: string | null;
      ward_id: number | null;
      ward_name: string | null;
      cases: number;
      children: number;
    }>
  >(
    `SELECT
       DATE(csa.assessed_at) AS day,
       COALESCE(cd.code, 'UNKNOWN') AS disease_code,
       COALESCE(cd.name, NULLIF(csa.classification, ''), 'Unknown disease') AS disease_name,
       COALESCE(cd.category, 'other') AS category,
       COALESCE(csa.facility_id, cp.facility_id) AS facility_id,
       f.name AS facility_name,
       cp.ward_id AS ward_id,
       w.name AS ward_name,
       COUNT(*) AS cases,
       COUNT(DISTINCT csa.child_id) AS children
     FROM child_sick_assessments csa
     JOIN child_profiles cp ON cp.id = csa.child_id
     LEFT JOIN childhood_diseases cd ON cd.id = csa.disease_id
     LEFT JOIN facilities f ON f.id = COALESCE(csa.facility_id, cp.facility_id)
     LEFT JOIN wards w ON w.id = cp.ward_id
     WHERE 1=1
       ${facilityFilter('cp', scope)}
       ${fromFilter}
       ${toFilter}
       ${diseaseFilter}
     GROUP BY
       DATE(csa.assessed_at),
       COALESCE(cd.code, 'UNKNOWN'),
       COALESCE(cd.name, NULLIF(csa.classification, ''), 'Unknown disease'),
       COALESCE(cd.category, 'other'),
       COALESCE(csa.facility_id, cp.facility_id),
       f.name,
       cp.ward_id,
       w.name
     ORDER BY day ASC`,
    params(scope),
  );

  return rows.map((row) => ({
    day: dayKey(row.day),
    diseaseCode: row.disease_code || 'UNKNOWN',
    diseaseName: row.disease_name || 'Unknown disease',
    category: row.category || 'other',
    facilityId: row.facility_id == null ? null : Number(row.facility_id),
    facilityName: row.facility_name,
    wardId: row.ward_id == null ? null : Number(row.ward_id),
    wardName: row.ward_name,
    cases: Number(row.cases),
    children: Number(row.children),
  }));
}

function clusterKey(point: Pick<
  OutbreakDailyPoint,
  'diseaseCode' | 'facilityId' | 'wardId'
>) {
  return [
    point.diseaseCode,
    point.facilityId ?? 'none',
    point.wardId ?? 'none',
  ].join('|');
}

export async function getOutbreakSummary(scope: OutbreakScope) {
  const series = await getOutbreakDailySeries(scope);
  const today = scope.to ? parseDay(scope.to) || new Date() : new Date();
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);

  const start7 = daysAgo(end, 6);
  const start3 = daysAgo(end, 2);
  const baselineStart = daysAgo(end, 34);
  const baselineEnd = daysAgo(end, 7);

  type Acc = {
    meta: OutbreakDailyPoint;
    recent7Cases: number;
    recent7Children: number;
    recent3Cases: number;
    baselineCases: number;
    baselineDays: Set<string>;
  };

  const clusters = new Map<string, Acc>();

  for (const point of series) {
    const key = clusterKey(point);
    const day = parseDay(point.day);
    if (!day) continue;

    let acc = clusters.get(key);
    if (!acc) {
      acc = {
        meta: point,
        recent7Cases: 0,
        recent7Children: 0,
        recent3Cases: 0,
        baselineCases: 0,
        baselineDays: new Set(),
      };
      clusters.set(key, acc);
    }

    if (day >= start7 && day <= end) {
      acc.recent7Cases += point.cases;
      acc.recent7Children += point.children;
    }
    if (day >= start3 && day <= end) {
      acc.recent3Cases += point.cases;
    }
    if (day >= baselineStart && day <= baselineEnd) {
      acc.baselineCases += point.cases;
      acc.baselineDays.add(point.day);
    }
  }

  // Attach disease ids for filters / links
  const diseaseRows = await query<Array<{ id: number; code: string }>>(
    `SELECT id, code FROM childhood_diseases`,
  );
  const diseaseIds = new Map(
    diseaseRows.map((row) => [row.code, Number(row.id)]),
  );

  const signals: OutbreakSignal[] = [];
  for (const [key, acc] of clusters) {
    const weeks = Math.max(1, acc.baselineDays.size / 7);
    const baselineWeekly = Number((acc.baselineCases / weeks).toFixed(2));
    const scored = scoreOutbreak({
      diseaseCode: acc.meta.diseaseCode,
      recent3: acc.recent3Cases,
      recent7: acc.recent7Cases,
      baselineWeekly,
    });

    signals.push({
      id: key,
      diseaseId: diseaseIds.get(acc.meta.diseaseCode) ?? null,
      diseaseCode: acc.meta.diseaseCode,
      diseaseName: acc.meta.diseaseName,
      category: acc.meta.category,
      facilityId: acc.meta.facilityId,
      facilityName: acc.meta.facilityName,
      wardId: acc.meta.wardId,
      wardName: acc.meta.wardName,
      level: scored.level,
      recentCases7d: acc.recent7Cases,
      recentChildren7d: acc.recent7Children,
      recentCases3d: acc.recent3Cases,
      baselineWeekly,
      ratio: scored.ratio,
      plainReason: scored.plainReason,
      advice: scored.advice,
    });
  }

  const levelRank: Record<OutbreakLevel, number> = {
    critical: 4,
    alert: 3,
    watch: 2,
    normal: 1,
  };

  signals.sort((a, b) => {
    const byLevel = levelRank[b.level] - levelRank[a.level];
    if (byLevel !== 0) return byLevel;
    return b.recentCases7d - a.recentCases7d;
  });

  const byDisease = new Map<string, number>();
  const byDay = new Map<string, number>();
  for (const point of series) {
    byDisease.set(
      point.diseaseName,
      (byDisease.get(point.diseaseName) || 0) + point.cases,
    );
    byDay.set(point.day, (byDay.get(point.day) || 0) + point.cases);
  }

  const alerts = signals.filter((s) => s.level !== 'normal');

  return {
    generatedAt: new Date().toISOString(),
    model: {
      name: 'child_disease_outbreak',
      versionLabel: 'v0.1-rules',
      type: 'outbreak',
      explanation:
        'Looks at sick-child entries already recorded in the system. Compares the last 7 days with the usual weekly level for the same disease and clinic/ward.',
    },
    totals: {
      assessmentsInWindow: series.reduce((sum, row) => sum + row.cases, 0),
      clustersWatched: signals.length,
      watch: signals.filter((s) => s.level === 'watch').length,
      alert: signals.filter((s) => s.level === 'alert').length,
      critical: signals.filter((s) => s.level === 'critical').length,
    },
    signals,
    alerts,
    charts: {
      casesByDisease: Array.from(byDisease.entries())
        .map(([label, total]) => ({ label, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 12),
      casesByDay: Array.from(byDay.entries())
        .map(([label, total]) => ({ label, total }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      alertLevels: [
        { label: 'Critical', total: signals.filter((s) => s.level === 'critical').length },
        { label: 'Alert', total: signals.filter((s) => s.level === 'alert').length },
        { label: 'Watch', total: signals.filter((s) => s.level === 'watch').length },
        { label: 'Normal', total: signals.filter((s) => s.level === 'normal').length },
      ],
    },
    series,
  };
}
