import { apiFetch } from '@/lib/api';

export interface MonitoringSummary {
  generatedAt: string;
  safety: {
    labeledOutcomes: number;
    overrideRate: number;
    agreementRate: number;
    falseNegativeCandidates: number;
    falsePositiveCandidates: number;
    falseNegativeSamples: Array<{
      encounter_id: number;
      model_risk_level: string;
      clinician_risk_level: string;
      final_disposition: string;
      facility_name: string | null;
      recorded_at: string;
    }>;
  };
  volume: {
    encounters: number;
    withTranscript: number;
    voiceOrMixed: number;
    transcriptRate: number;
  };
  distributions: {
    modelRisk: Array<{ label: string; total: number }>;
    clinicianRisk: Array<{ label: string; total: number }>;
    dispositions: Array<{ label: string; total: number }>;
    byLanguage: Array<{ label: string; total: number }>;
  };
  facilities: Array<{
    facilityName: string;
    encounters: number;
    highRisk: number;
    labeled: number;
    overrides: number;
  }>;
  weeklyVolume: Array<{
    weekStart: string;
    encounters: number;
    highRisk: number;
  }>;
  assistant: {
    total: number;
    unmatchedRate: number;
    voiceShare: number;
    avgScore: number | null;
  };
  models: Array<{
    name: string;
    versionLabel: string;
    isActive: boolean;
    createdAt: string;
    notes: string | null;
  }>;
}

export async function getMonitoringSummary() {
  const data = await apiFetch<{ summary: MonitoringSummary }>('/monitoring/summary');
  return data.summary;
}

export function pct(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export function titleize(value: string) {
  return value.replace(/_/g, ' ');
}
