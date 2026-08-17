'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DEMO_CASES,
  getMaternalModelInfo,
  predictMaternalRisk,
  type MaternalModelInfo,
  type MaternalPrediction,
  type MaternalVitals,
} from '@/lib/maternalRisk';

const INITIAL: MaternalVitals = DEMO_CASES[1]!.vitals;

function badgeClass(level: string) {
  if (level === 'high') return 'badge high';
  if (level === 'medium') return 'badge medium';
  return 'badge low';
}

export default function MaternalRiskPage() {
  const [info, setInfo] = useState<MaternalModelInfo | null>(null);
  const [vitals, setVitals] = useState<MaternalVitals>(INITIAL);
  const [prediction, setPrediction] = useState<MaternalPrediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMaternalModelInfo()
      .then(setInfo)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load model info'),
      );
  }, []);

  async function runPredict(nextVitals: MaternalVitals = vitals) {
    setLoading(true);
    setError('');
    try {
      const result = await predictMaternalRisk(nextVitals, true);
      setPrediction(result);
    } catch (err) {
      setPrediction(null);
      setError(err instanceof Error ? err.message : 'Prediction failed');
    } finally {
      setLoading(false);
    }
  }

  function updateField<K extends keyof MaternalVitals>(key: K, value: string) {
    setVitals((prev) => ({ ...prev, [key]: Number(value) }));
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
            alignItems: 'flex-start',
          }}
        >
          <div>
            <h2 style={{ marginTop: 0 }}>Maternal risk assessment</h2>
            <p className="muted" style={{ maxWidth: 640 }}>
              Enter six vital signs to get a predicted risk level, class
              probabilities, and the top feature drivers for the high-risk class.
            </p>
            {info ? (
              <p className="muted">
                Model available: <strong>{info.available ? 'Yes' : 'No'}</strong>
                {' · '}
                {String((info.manifest as { version?: string }).version || 'v1.0-uci-optuna')}
              </p>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/models">
              Model registry
            </Link>
            <Link className="btn secondary" href="/monitoring">
              Monitoring
            </Link>
          </div>
        </div>
      </div>

      <div className="grid two-col">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Patient vitals</h3>
          <div className="grid" style={{ gap: 12 }}>
            {(
              [
                ['age_years', 'Age (years)'],
                ['systolic_bp_mmhg', 'Systolic BP (mmHg)'],
                ['diastolic_bp_mmhg', 'Diastolic BP (mmHg)'],
                ['blood_glucose_mmol_l', 'Blood glucose (mmol/L)'],
                ['body_temp_f', 'Body temp (°F)'],
                ['heart_rate_bpm', 'Heart rate (bpm)'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="label">
                {label}
                <input
                  className="input"
                  type="number"
                  step="any"
                  value={vitals[key]}
                  onChange={(e) => updateField(key, e.target.value)}
                />
              </label>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
              marginTop: 16,
            }}
          >
            <button
              type="button"
              className="btn"
              disabled={loading}
              onClick={() => runPredict()}
            >
              {loading ? 'Predicting…' : 'Run prediction'}
            </button>
          </div>

          <div style={{ marginTop: 16 }}>
            <p className="label" style={{ marginBottom: 8 }}>
              Quick demo cases
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {DEMO_CASES.map((demo) => (
                <button
                  key={demo.label}
                  type="button"
                  className="btn secondary"
                  disabled={loading}
                  onClick={() => {
                    setVitals(demo.vitals);
                    runPredict(demo.vitals);
                  }}
                >
                  {demo.label}
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p style={{ color: 'var(--danger)', marginTop: 16 }}>{error}</p>
          ) : null}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Prediction</h3>
          {!prediction ? (
            <p className="muted">Run a prediction to see results.</p>
          ) : (
            <div className="grid" style={{ gap: 16 }}>
              <div>
                <p className="label">Risk level</p>
                <span className={badgeClass(prediction.risk_level)}>
                  {prediction.risk_level}
                </span>
              </div>

              <div>
                <p className="label">High-risk probability</p>
                <strong style={{ fontSize: 24 }}>
                  {(prediction.high_risk_probability * 100).toFixed(1)}%
                </strong>
              </div>

              <div>
                <p className="label">Class probabilities</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {Object.entries(prediction.probabilities).map(([level, prob]) => (
                    <li key={level}>
                      {level}: {(prob * 100).toFixed(1)}%
                    </li>
                  ))}
                </ul>
              </div>

              {prediction.shap_top_features_high_class?.length ? (
                <div>
                  <p className="label">Top SHAP drivers (high-risk class)</p>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Feature</th>
                        <th>SHAP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {prediction.shap_top_features_high_class.map((row) => (
                        <tr key={row.feature}>
                          <td>{row.feature.replace(/_/g, ' ')}</td>
                          <td>{row.shap_value.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
