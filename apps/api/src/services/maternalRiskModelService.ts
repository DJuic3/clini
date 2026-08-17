import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const DEFAULT_PYTHON = path.join(REPO_ROOT, '.venv/bin/python');
const PREDICT_SCRIPT = path.join(REPO_ROOT, 'ml/inference/predict_maternal.py');
const DEFAULT_MODEL = path.join(
  REPO_ROOT,
  'ml/results/maternal/cross_validation/final_model.joblib',
);
const MANIFEST_PATH = path.join(
  REPO_ROOT,
  'ml/risk-model/models/maternal_uci_manifest.json',
);

export interface MaternalVitalsInput {
  age_years: number;
  systolic_bp_mmhg: number;
  diastolic_bp_mmhg: number;
  blood_glucose_mmol_l: number;
  body_temp_f: number;
  heart_rate_bpm: number;
  include_shap?: boolean;
}

export interface MaternalPrediction {
  risk_level: string;
  probabilities: Record<string, number>;
  high_risk_probability: number;
  features_used: Record<string, number>;
  shap_top_features_high_class?: Array<{ feature: string; shap_value: number }>;
  model_path: string;
  framework: string;
  version: string;
  note: string;
}

function resolvePython(): string {
  if (process.env.MATERNAL_MODEL_PYTHON && fs.existsSync(process.env.MATERNAL_MODEL_PYTHON)) {
    return process.env.MATERNAL_MODEL_PYTHON;
  }
  if (fs.existsSync(DEFAULT_PYTHON)) return DEFAULT_PYTHON;
  return 'python3';
}

function resolveModelPath(): string {
  return process.env.MATERNAL_MODEL_PATH || DEFAULT_MODEL;
}

export function getMaternalModelInfo() {
  const modelPath = resolveModelPath();
  let manifest: Record<string, unknown> = {};
  if (fs.existsSync(MANIFEST_PATH)) {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) as Record<string, unknown>;
  }
  return {
    available: fs.existsSync(modelPath),
    modelPath,
    predictScript: PREDICT_SCRIPT,
    python: resolvePython(),
    manifest,
    demoEndpoint: '/maternal-risk/predict',
    adminPage: '/maternal-risk',
    productionNote:
      'Live encounter triage uses rule-based scoring. This page runs the trained risk model separately.',
  };
}

export async function predictMaternalRisk(
  input: MaternalVitalsInput,
): Promise<MaternalPrediction> {
  const modelPath = resolveModelPath();
  if (!fs.existsSync(modelPath)) {
    throw new Error(
      `Maternal model not found at ${modelPath}. Run: python ml/experiments/run_cross_validation.py`,
    );
  }
  if (!fs.existsSync(PREDICT_SCRIPT)) {
    throw new Error(`Missing inference script: ${PREDICT_SCRIPT}`);
  }

  const python = resolvePython();
  const payload = JSON.stringify({
    ...input,
    include_shap: input.include_shap !== false,
  });

  return new Promise((resolve, reject) => {
    const proc = spawn(python, [PREDICT_SCRIPT, '--model', modelPath], {
      cwd: REPO_ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      try {
        const parsed = JSON.parse(stdout.trim() || '{}') as MaternalPrediction & {
          error?: string;
        };
        if (code !== 0 || parsed.error) {
          reject(new Error(parsed.error || stderr || `Python exited with code ${code}`));
          return;
        }
        resolve(parsed);
      } catch {
        reject(new Error(stderr || stdout || 'Failed to parse model output'));
      }
    });
    proc.stdin.write(payload);
    proc.stdin.end();
  });
}
