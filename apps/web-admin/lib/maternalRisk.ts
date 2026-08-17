import { apiFetch } from './api';

export interface MaternalVitals {
  age_years: number;
  systolic_bp_mmhg: number;
  diastolic_bp_mmhg: number;
  blood_glucose_mmol_l: number;
  body_temp_f: number;
  heart_rate_bpm: number;
}

export interface MaternalPrediction {
  risk_level: string;
  probabilities: Record<string, number>;
  high_risk_probability: number;
  features_used: Record<string, number>;
  shap_top_features_high_class?: Array<{ feature: string; shap_value: number }>;
  framework: string;
  version: string;
  note: string;
}

export interface MaternalModelInfo {
  available: boolean;
  modelPath: string;
  manifest: Record<string, unknown>;
  productionNote: string;
}

export async function getMaternalModelInfo() {
  const data = await apiFetch<{ info: MaternalModelInfo }>('/maternal-risk/info');
  return data.info;
}

export async function predictMaternalRisk(
  vitals: MaternalVitals,
  includeShap = true,
) {
  const data = await apiFetch<{ prediction: MaternalPrediction }>(
    '/maternal-risk/predict',
    {
      method: 'POST',
      body: JSON.stringify({ ...vitals, include_shap: includeShap }),
    },
  );
  return data.prediction;
}

/** Example vitals for quick testing */
export const DEMO_CASES: Array<{ label: string; vitals: MaternalVitals }> = [
  {
    label: 'Low-risk profile',
    vitals: {
      age_years: 25,
      systolic_bp_mmhg: 90,
      diastolic_bp_mmhg: 60,
      blood_glucose_mmol_l: 6.9,
      body_temp_f: 98,
      heart_rate_bpm: 70,
    },
  },
  {
    label: 'Medium-risk profile',
    vitals: {
      age_years: 32,
      systolic_bp_mmhg: 120,
      diastolic_bp_mmhg: 80,
      blood_glucose_mmol_l: 10,
      body_temp_f: 99,
      heart_rate_bpm: 85,
    },
  },
  {
    label: 'High-risk profile',
    vitals: {
      age_years: 45,
      systolic_bp_mmhg: 140,
      diastolic_bp_mmhg: 95,
      blood_glucose_mmol_l: 15,
      body_temp_f: 103,
      heart_rate_bpm: 88,
    },
  },
];
