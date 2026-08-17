'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getMonitoringSummary,
  pct,
  titleize,
  type MonitoringSummary,
} from '@/lib/monitoring';

function MiniBars({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; total: number }>;
}) {
  const max = Math.max(1, ...rows.map((row) => Number(row.total)));
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <div className="grid" style={{ gap: 10 }}>
        {rows.length === 0 ? <p className="muted">No data yet.</p> : null}
        {rows.map((row) => (
          <div key={row.label}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 4,
              }}
            >
              <span>{titleize(row.label)}</span>
              <strong>{row.total}</strong>
            </div>
            <div
              style={{
                height: 8,
                borderRadius: 999,
                background: 'var(--border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${(Number(row.total) / max) * 100}%`,
                  height: '100%',
                  background: 'var(--primary)',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function MonitoringPage() {
  const [summary, setSummary] = useState<MonitoringSummary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getMonitoringSummary()
      .then(setSummary)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load monitoring'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ marginTop: 0 }}>Model & pilot monitoring</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Safety signals for triage: clinician overrides, missed high-risk
              candidates, assistant quality, and weekly volume drift.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/maternal-risk">
              Maternal risk
            </Link>
            <Link className="btn secondary" href="/models">
              Models
            </Link>
            <Link className="btn secondary" href="/reports">
              Reports
            </Link>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading monitoring…</p> : null}
        {summary ? (
          <p className="muted">
            Generated {new Date(summary.generatedAt).toLocaleString()}
          </p>
        ) : null}
      </div>

      {summary ? (
        <>
          <div className="grid grid-4">
            <div className="stat">
              <h3>Labeled outcomes</h3>
              <p>{summary.safety.labeledOutcomes}</p>
            </div>
            <div className="stat">
              <h3>Override rate</h3>
              <p>{pct(summary.safety.overrideRate)}</p>
            </div>
            <div className="stat">
              <h3>FN candidates</h3>
              <p>{summary.safety.falseNegativeCandidates}</p>
            </div>
            <div className="stat">
              <h3>FP candidates</h3>
              <p>{summary.safety.falsePositiveCandidates}</p>
            </div>
          </div>

          <div className="grid grid-4">
            <div className="stat">
              <h3>Encounters</h3>
              <p>{summary.volume.encounters}</p>
            </div>
            <div className="stat">
              <h3>With transcript</h3>
              <p>{pct(summary.volume.transcriptRate)}</p>
            </div>
            <div className="stat">
              <h3>Assistant asks</h3>
              <p>{summary.assistant.total}</p>
            </div>
            <div className="stat">
              <h3>Assistant unmatched</h3>
              <p>{pct(summary.assistant.unmatchedRate)}</p>
            </div>
          </div>

          <div className="grid grid-2">
            <MiniBars title="Model risk mix" rows={summary.distributions.modelRisk} />
            <MiniBars
              title="Clinician risk mix"
              rows={summary.distributions.clinicianRisk}
            />
            <MiniBars
              title="Final dispositions"
              rows={summary.distributions.dispositions}
            />
            <MiniBars
              title="Encounters by language"
              rows={summary.distributions.byLanguage}
            />
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Weekly volume (8 weeks)</h3>
            {summary.weeklyVolume.length === 0 ? (
              <p className="muted">No recent encounters.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Week start</th>
                      <th>Encounters</th>
                      <th>High risk</th>
                      <th>High-risk share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.weeklyVolume.map((row) => (
                      <tr key={row.weekStart}>
                        <td>{row.weekStart}</td>
                        <td>{row.encounters}</td>
                        <td>{row.highRisk}</td>
                        <td>
                          {row.encounters
                            ? pct(row.highRisk / row.encounters)
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Facilities</h3>
            {summary.facilities.length === 0 ? (
              <p className="muted">No facility data.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Facility</th>
                      <th>Encounters</th>
                      <th>High risk</th>
                      <th>Labeled</th>
                      <th>Overrides</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.facilities.map((row) => (
                      <tr key={row.facilityName}>
                        <td>{row.facilityName}</td>
                        <td>{row.encounters}</td>
                        <td>{row.highRisk}</td>
                        <td>{row.labeled}</td>
                        <td>{row.overrides}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>
              High-risk false-negative candidates
            </h3>
            <p className="muted">
              Model said low/medium; clinician labeled high. Review these first.
            </p>
            {summary.safety.falseNegativeSamples.length === 0 ? (
              <p className="muted">No FN candidates in the current filter.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Encounter</th>
                      <th>Model</th>
                      <th>Clinician</th>
                      <th>Disposition</th>
                      <th>Facility</th>
                      <th>Labeled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.safety.falseNegativeSamples.map((row) => (
                      <tr key={row.encounter_id}>
                        <td>
                          <Link href={`/encounters/${row.encounter_id}`}>
                            #{row.encounter_id}
                          </Link>
                        </td>
                        <td>
                          <span className={`badge ${row.model_risk_level}`}>
                            {row.model_risk_level}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${row.clinician_risk_level}`}>
                            {row.clinician_risk_level}
                          </span>
                        </td>
                        <td>{titleize(row.final_disposition)}</td>
                        <td>{row.facility_name || '—'}</td>
                        <td>
                          {new Date(row.recorded_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Registered risk models</h3>
            {summary.models.length === 0 ? (
              <p className="muted">No model versions registered.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Version</th>
                      <th>Active</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.models.map((row) => (
                      <tr key={`${row.name}-${row.versionLabel}`}>
                        <td>{row.name}</td>
                        <td>{row.versionLabel}</td>
                        <td>{row.isActive ? 'Yes' : 'No'}</td>
                        <td>{new Date(row.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
