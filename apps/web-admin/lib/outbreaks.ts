import { apiFetch } from '@/lib/api';

export type OutbreakLevel = 'normal' | 'watch' | 'alert' | 'critical';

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

export interface OutbreakSummary {
  generatedAt: string;
  model: {
    name: string;
    versionLabel: string;
    type: string;
    explanation: string;
  };
  totals: {
    assessmentsInWindow: number;
    clustersWatched: number;
    watch: number;
    alert: number;
    critical: number;
  };
  signals: OutbreakSignal[];
  alerts: OutbreakSignal[];
  charts: {
    casesByDisease: Array<{ label: string; total: number }>;
    casesByDay: Array<{ label: string; total: number }>;
    alertLevels: Array<{ label: string; total: number }>;
    heatmap?: {
      places: string[];
      diseases: string[];
      cells: Array<{
        place: string;
        disease: string;
        cases: number;
        level: OutbreakLevel;
      }>;
    };
    correlation?: {
      diseases: string[];
      matrix: Array<{
        diseaseA: string;
        diseaseB: string;
        coefficient: number | null;
      }>;
      topPairs: Array<{
        diseaseA: string;
        diseaseB: string;
        coefficient: number;
      }>;
    };
  };
}

export async function getOutbreakSummary(filters?: {
  from?: string;
  to?: string;
  diseaseId?: number;
}) {
  const params = new URLSearchParams();
  if (filters?.from) params.set('from', filters.from);
  if (filters?.to) params.set('to', filters.to);
  if (filters?.diseaseId) params.set('diseaseId', String(filters.diseaseId));
  const qs = params.toString();
  const data = await apiFetch<{ summary: OutbreakSummary }>(
    `/outbreaks/summary${qs ? `?${qs}` : ''}`,
  );
  return data.summary;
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

export const OUTBREAK_ENTRY_PERMISSIONS = [
  'user:manage',
  'patient:create',
  'baby_clinic:manage',
  'baby_clinic:read',
] as const;

export async function getOutbreakEntries(
  signal: Pick<OutbreakSignal, 'diseaseCode' | 'facilityId' | 'wardId'>,
  to?: string,
) {
  const params = new URLSearchParams({
    diseaseCode: signal.diseaseCode,
    facilityId: signal.facilityId == null ? 'none' : String(signal.facilityId),
    wardId: signal.wardId == null ? 'none' : String(signal.wardId),
  });
  if (to) params.set('to', to);
  const data = await apiFetch<{ entries: OutbreakEntry[] }>(
    `/outbreaks/entries?${params.toString()}`,
  );
  return data.entries;
}

export function outbreakEntryWindowLabel(window: OutbreakEntryWindow) {
  switch (window) {
    case 'last3':
      return 'Last 3 days';
    case 'last7':
      return 'Last 7 days';
    default:
      return 'Usual period';
  }
}

export function outbreakLevelLabel(level: OutbreakLevel) {
  switch (level) {
    case 'critical':
      return 'Urgent attention';
    case 'alert':
      return 'Rising cases';
    case 'watch':
      return 'Keep watching';
    default:
      return 'Usual level';
  }
}

export function outbreakLevelBadge(level: OutbreakLevel) {
  switch (level) {
    case 'critical':
      return 'high';
    case 'alert':
      return 'warn';
    case 'watch':
      return 'info';
    default:
      return 'ok';
  }
}
