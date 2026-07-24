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
