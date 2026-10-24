import { query } from '../config/db';

export type OutbreakAudience = 'community' | 'clinical';

export interface OutbreakScope {
  isAdmin: boolean;
  facilityId: number | null;
  /** When set, only assessments for children in these wards are included. */
  wardIds?: number[];
  /** Display names for the scoped wards (from the signed-in user). */
  wardNames?: string[];
  /** Display name for the user's facility. */
  facilityName?: string | null;
  /** Softens advice copy for mothers/caregivers. */
  audience?: OutbreakAudience;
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

function wardFilter(alias: string, scope: OutbreakScope) {
  const wardIds = (scope.wardIds || []).filter((id) => Number.isFinite(id) && id > 0);
  if (wardIds.length === 0) return '';
  return ` AND FIND_IN_SET(${alias}.ward_id, :wardIdsCsv)`;
}

function params(scope: OutbreakScope) {
  const wardIds = (scope.wardIds || []).filter((id) => Number.isFinite(id) && id > 0);
  return {
    facilityId: scope.facilityId,
    from: scope.from || null,
    to: scope.to || null,
    diseaseId: scope.diseaseId || null,
    wardIdsCsv: wardIds.length ? wardIds.join(',') : null,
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
  audience?: OutbreakAudience;
}): { level: OutbreakLevel; plainReason: string; advice: string; ratio: number | null } {
  const { diseaseCode, recent3, recent7, baselineWeekly } = input;
  const audience = input.audience || 'clinical';
  const ratio =
    baselineWeekly > 0 ? Number((recent7 / baselineWeekly).toFixed(2)) : null;
  const highConcern = HIGH_CONCERN.has(diseaseCode.toUpperCase());
  const disease = diseaseCode.toLowerCase();

  if (highConcern && recent3 >= 3) {
    return {
      level: 'critical',
      ratio,
      plainReason: `${recent3} children with ${disease} in the last 3 days at this place — unusual for a serious illness.`,
      advice:
        audience === 'community'
          ? 'Take your child to the clinic today if they are sick, and tell the nurse about other sick children nearby.'
          : 'Notify the clinic in-charge and district team today. Review cases for shared school, village, or water source.',
    };
  }

  if (recent7 >= 8 || (ratio != null && ratio >= 3 && recent7 >= 4)) {
    return {
      level: 'critical',
      ratio,
      plainReason: `${recent7} cases in 7 days${
        ratio != null ? ` (about ${ratio}× the usual weekly level)` : ''
      }.`,
      advice:
        audience === 'community'
          ? 'This may be an outbreak in your area. Seek clinic care promptly for sick children.'
          : 'Treat as a possible outbreak. Increase case finding and report to the district health office.',
    };
  }

  if (recent7 >= 5 || (ratio != null && ratio >= 2 && recent7 >= 3)) {
    return {
      level: 'alert',
      ratio,
      plainReason: `${recent7} cases in the last week${
        ratio != null ? `, higher than usual (${ratio}× baseline)` : ''
      }.`,
      advice:
        audience === 'community'
          ? 'Watch your child closely. Go to the clinic if symptoms worsen or more children get sick.'
          : 'Watch closely for 48 hours. Confirm diagnoses and ask about contacts in the same household or school.',
    };
  }

  if (recent7 >= 3 || (ratio != null && ratio >= 1.5 && recent7 >= 2)) {
    return {
      level: 'watch',
      ratio,
      plainReason: `${recent7} cases in 7 days — more than the quiet baseline for this clinic.`,
      advice:
        audience === 'community'
          ? 'Keep watching for fever, diarrhoea, cough, or rash. Seek care if your child looks worse.'
          : 'Keep recording sick assessments carefully. Recheck tomorrow for a rising trend.',
    };
  }

  return {
    level: 'normal',
    ratio,
    plainReason:
      recent7 === 0
        ? 'No recent sick assessments for this disease here.'
        : `${recent7} case(s) in 7 days — within the usual range.`,
    advice:
      audience === 'community'
        ? 'Continue usual care. Seek help if your child becomes very sick.'
        : 'Continue routine child clinic recording.',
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
       ${wardFilter('cp', scope)}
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

export type OutbreakEntryWindow = 'last3' | 'last7' | 'usual';

export interface OutbreakEntry {
  id: number;
  childId: number;
  childName: string;
  assessedAt: string;
  window: OutbreakEntryWindow;
  severity: string;
  classification: string | null;
  symptoms: string | null;
  dangerSigns: string | null;
  actionTaken: string | null;
  referralNeeded: boolean;
  notes: string | null;
  recordedBy: string | null;
  recordedAt: string | null;
  diseaseName: string | null;
  facilityName: string | null;
  wardName: string | null;
  childSex: string | null;
  childDateOfBirth: string | null;
}

function dateTimeKey(value: Date | string | null) {
  if (value == null) return null;
  if (!(value instanceof Date)) return String(value).replace('T', ' ').slice(0, 19);
  const time = [value.getHours(), value.getMinutes(), value.getSeconds()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
  return `${dayKey(value)} ${time}`;
}

/** Sick-child entries counted for one disease at one clinic and ward. */
export async function getOutbreakEntries(
  scope: OutbreakScope,
  group: { diseaseCode: string; facilityId: number | null; wardId: number | null },
): Promise<OutbreakEntry[]> {
  const today = scope.to ? parseDay(scope.to) || new Date() : new Date();
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const windowStart = daysAgo(end, 34);
  const nextDay = daysAgo(end, -1);

  const placeFilter = [
    group.facilityId == null
      ? ' AND COALESCE(csa.facility_id, cp.facility_id) IS NULL'
      : ' AND COALESCE(csa.facility_id, cp.facility_id) = :groupFacilityId',
    group.wardId == null ? ' AND cp.ward_id IS NULL' : ' AND cp.ward_id = :groupWardId',
  ].join('');

  const rows = await query<
    Array<{
      id: number;
      child_id: number;
      child_name: string;
      assessed_at: Date | string;
      severity: string;
      classification: string | null;
      symptoms_summary: string | null;
      danger_signs: string | null;
      action_taken: string | null;
      referral_needed: number;
      notes: string | null;
      recorded_by: string | null;
      created_at: Date | string | null;
      disease_name: string | null;
      facility_name: string | null;
      ward_name: string | null;
      child_sex: string | null;
      child_dob: Date | string | null;
    }>
  >(
    `SELECT csa.id, csa.child_id, cp.full_name AS child_name, csa.assessed_at,
            csa.severity, csa.classification, csa.symptoms_summary, csa.danger_signs,
            csa.action_taken, csa.referral_needed, csa.notes, csa.created_at,
            u.full_name AS recorded_by, cd.name AS disease_name,
            f.name AS facility_name, w.name AS ward_name,
            cp.sex AS child_sex, cp.date_of_birth AS child_dob
     FROM child_sick_assessments csa
     JOIN child_profiles cp ON cp.id = csa.child_id
     LEFT JOIN childhood_diseases cd ON cd.id = csa.disease_id
     LEFT JOIN users u ON u.id = csa.recorded_by_user_id
     LEFT JOIN facilities f ON f.id = COALESCE(csa.facility_id, cp.facility_id)
     LEFT JOIN wards w ON w.id = cp.ward_id
     WHERE COALESCE(cd.code, 'UNKNOWN') = :groupDiseaseCode
       AND csa.assessed_at >= :windowStart
       AND csa.assessed_at < :windowEnd
       ${placeFilter}
       ${facilityFilter('cp', scope)}
       ${wardFilter('cp', scope)}
     ORDER BY csa.assessed_at DESC`,
    {
      ...params(scope),
      groupDiseaseCode: group.diseaseCode,
      groupFacilityId: group.facilityId,
      groupWardId: group.wardId,
      windowStart: dayKey(windowStart),
      windowEnd: dayKey(nextDay),
    },
  );

  const start3 = daysAgo(end, 2);
  const start7 = daysAgo(end, 6);

  return rows.map((row) => {
    const day = parseDay(dayKey(row.assessed_at)) || end;
    const window: OutbreakEntryWindow =
      day >= start3 ? 'last3' : day >= start7 ? 'last7' : 'usual';
    return {
      id: Number(row.id),
      childId: Number(row.child_id),
      childName: row.child_name,
      assessedAt: dateTimeKey(row.assessed_at) || '',
      window,
      severity: row.severity,
      classification: row.classification,
      symptoms: row.symptoms_summary,
      dangerSigns: row.danger_signs,
      actionTaken: row.action_taken,
      referralNeeded: Boolean(row.referral_needed),
      notes: row.notes,
      recordedBy: row.recorded_by,
      recordedAt: dateTimeKey(row.created_at),
      diseaseName: row.disease_name,
      facilityName: row.facility_name,
      wardName: row.ward_name,
      childSex: row.child_sex,
      childDateOfBirth: row.child_dob == null ? null : dayKey(row.child_dob),
    };
  });
}

export async function getOutbreakSummary(scope: OutbreakScope) {
  const series = await getOutbreakDailySeries(scope);
  const today = scope.to ? parseDay(scope.to) || new Date() : new Date();
  const end = new Date(today);
  end.setHours(0, 0, 0, 0);
  const audience = scope.audience || 'clinical';
  const wardIds = (scope.wardIds || []).filter((id) => Number.isFinite(id) && id > 0);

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
      audience,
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

  const placeLabel = (signal: {
    facilityName: string | null;
    wardName: string | null;
  }) =>
    [signal.facilityName, signal.wardName].filter(Boolean).join(' · ') ||
    'Unknown place';

  const placeTotals = new Map<string, number>();
  for (const signal of signals) {
    const place = placeLabel(signal);
    placeTotals.set(place, (placeTotals.get(place) || 0) + signal.recentCases7d);
  }
  const heatmapPlaces = Array.from(placeTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label]) => label);
  const heatmapDiseases = Array.from(byDisease.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label]) => label);
  const heatmapCells = heatmapPlaces.flatMap((place) =>
    heatmapDiseases.map((disease) => {
      const match = signals.find(
        (signal) =>
          placeLabel(signal) === place && signal.diseaseName === disease,
      );
      return {
        place,
        disease,
        cases: match?.recentCases7d ?? 0,
        level: match?.level ?? 'normal',
      };
    }),
  );

  // Daily case vectors per disease → Pearson correlation (core relation).
  const daysSorted = Array.from(byDay.keys()).sort();
  const diseaseDaily = new Map<string, number[]>();
  for (const disease of heatmapDiseases) {
    diseaseDaily.set(
      disease,
      daysSorted.map((day) =>
        series
          .filter((point) => point.day === day && point.diseaseName === disease)
          .reduce((sum, point) => sum + point.cases, 0),
      ),
    );
  }
  const correlationPairs: Array<{
    diseaseA: string;
    diseaseB: string;
    coefficient: number;
  }> = [];
  const correlationMatrix: Array<{
    diseaseA: string;
    diseaseB: string;
    coefficient: number | null;
  }> = [];
  for (let i = 0; i < heatmapDiseases.length; i += 1) {
    for (let j = 0; j < heatmapDiseases.length; j += 1) {
      const diseaseA = heatmapDiseases[i];
      const diseaseB = heatmapDiseases[j];
      const coefficient = pearsonCorrelation(
        diseaseDaily.get(diseaseA) || [],
        diseaseDaily.get(diseaseB) || [],
      );
      correlationMatrix.push({ diseaseA, diseaseB, coefficient });
      if (i < j && coefficient != null) {
        correlationPairs.push({ diseaseA, diseaseB, coefficient });
      }
    }
  }
  correlationPairs.sort(
    (a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient),
  );

  const alerts = signals.filter((s) => s.level !== 'normal');
  const scopeLevel = scope.isAdmin
    ? 'system'
    : wardIds.length > 0
      ? 'ward'
      : 'facility';

  const wardNames = Array.from(
    new Set(
      [
        ...(scope.wardNames || []),
        ...signals
          .map((signal) => signal.wardName?.trim())
          .filter((name): name is string => Boolean(name)),
      ].map((name) => name.trim())
        .filter(Boolean),
    ),
  );
  const facilityNames = Array.from(
    new Set(
      [
        scope.facilityName?.trim(),
        ...signals
          .map((signal) => signal.facilityName?.trim())
          .filter((name): name is string => Boolean(name)),
      ]
        .filter((name): name is string => Boolean(name))
        .map((name) => name.trim()),
    ),
  );

  return {
    generatedAt: new Date().toISOString(),
    scope: {
      level: scopeLevel,
      audience,
      facilityId: scope.isAdmin ? null : scope.facilityId,
      facilityNames,
      wardIds,
      wardNames,
      label:
        scopeLevel === 'system'
          ? 'All facilities'
          : scopeLevel === 'ward'
            ? wardNames.length
              ? `Your ward${wardNames.length === 1 ? '' : 's'}: ${wardNames.join(', ')}`
              : 'Your ward'
            : facilityNames[0]
              ? `Your clinic: ${facilityNames[0]}`
              : 'Your clinic',
    },
    model: {
      name: 'child_disease_outbreak',
      versionLabel: 'v0.1-rules',
      type: 'outbreak',
      explanation:
        scopeLevel === 'ward'
          ? 'Looks at sick-child entries for your ward. Compares the last 7 days with the usual weekly level for the same disease.'
          : scopeLevel === 'facility'
            ? 'Looks at sick-child entries for your clinic. Compares the last 7 days with the usual weekly level for the same disease and ward.'
            : 'Looks at sick-child entries already recorded in the system. Compares the last 7 days with the usual weekly level for the same disease and clinic/ward.',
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
      heatmap: {
        places: heatmapPlaces,
        diseases: heatmapDiseases,
        cells: heatmapCells,
      },
      correlation: {
        diseases: heatmapDiseases,
        matrix: correlationMatrix,
        topPairs: correlationPairs.slice(0, 8),
      },
    },
    series,
  };
}

function pearsonCorrelation(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i += 1) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i += 1) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA === 0 || denB === 0) return null;
  return Number((num / Math.sqrt(denA * denB)).toFixed(2));
}
