import { apiFetch } from '@/lib/api';

export type ReportKind =
  | 'mothers'
  | 'children'
  | 'encounters'
  | 'referrals'
  | 'facilities';

export interface ReportFilters {
  from?: string;
  to?: string;
}

export interface ChartRow {
  label: string;
  total: number;
}

export interface FacilityActivity {
  facilityName: string;
  encounters: number;
  referrals: number;
}

export interface DailyActivity {
  date: string;
  encounters: number;
  referrals: number;
  highRisk: number;
}

export interface GanttTask {
  id: number;
  label: string;
  status: string;
  priority: string;
  startAt: string;
  endAt: string;
}

export interface ReportSummary {
  totals: {
    encounters: number;
    referrals: number;
    pendingReferrals: number;
    completedReferrals: number;
    assignedReferrals: number;
    escalatedReferrals: number;
    overdueFollowUps: number;
    transferredReferrals: number;
    highRiskCases: number;
    childProfiles: number;
    incompleteChildProfiles: number;
    childEncounterCases: number;
    mothers: number;
    activeUsers: number;
  };
  encounterTypes: ChartRow[];
  riskLevels: ChartRow[];
  referralStatuses: ChartRow[];
  facilityActivity: FacilityActivity[];
  dailyActivity?: DailyActivity[];
  ganttTasks?: GanttTask[];
}

export type ReportRow = Record<string, string | number | boolean | null | undefined>;

function queryString(filters: ReportFilters) {
  const params = new URLSearchParams();
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  const text = params.toString();
  return text ? `?${text}` : '';
}

export async function getReportSummary(filters: ReportFilters = {}) {
  const data = await apiFetch<{ summary: ReportSummary }>(
    `/reports/summary${queryString(filters)}`,
  );
  return data.summary;
}

export async function getReportRows(kind: ReportKind, filters: ReportFilters = {}) {
  const data = await apiFetch<{ rows: ReportRow[] }>(
    `/reports/${kind}${queryString(filters)}`,
  );
  return data.rows;
}

function escapeCsv(value: unknown) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadCsv(filename: string, rows: ReportRow[]) {
  const columns = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((key) => set.add(key));
      return set;
    }, new Set<string>()),
  );
  const csv = [
    columns.map(escapeCsv).join(','),
    ...rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function printReport() {
  window.print();
}

export function titleize(value: string) {
  return value.replace(/([A-Z])/g, ' $1').replace(/[-_]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()).trim();
}
