'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';

interface EncounterDetail {
  id: number;
  patient_user_id: number;
  created_by: number;
  facility_id: number | null;
  encounter_type: string;
  input_mode: string;
  symptoms_json: string | Record<string, unknown> | null;
  notes: string | null;
  transcript_text: string | null;
  nlp_predicted_symptoms_json: string | Record<string, unknown> | null;
  status: string;
  started_at: string;
  completed_at: string | null;
  risk_level: string | null;
  score: number | string | null;
  recommended_action: string | null;
  rationale: string | null;
  model_version: string | null;
}

function parseSymptoms(value: EncounterDetail['symptoms_json']) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default function EncounterDetailPage() {
  const params = useParams<{ id: string }>();
  const [encounter, setEncounter] = useState<EncounterDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ encounter: EncounterDetail }>(`/encounters/${params.id}`)
      .then((data) => setEncounter(data.encounter))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load encounter'),
      );
  }, [params.id]);

  const symptoms = useMemo(
    () => parseSymptoms(encounter?.symptoms_json || null),
    [encounter],
  );
  const nlpPredicted = useMemo(
    () => parseSymptoms(encounter?.nlp_predicted_symptoms_json || null),
    [encounter],
  );

  return (
    <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link href="/encounters" className="muted">
            ← Back to encounters
          </Link>
          <h2>Encounter #{params.id}</h2>
          {error ? <p className="error">{error}</p> : null}
          {!encounter ? (
            <p className="muted">Loading encounter…</p>
          ) : (
            <div className="grid grid-4">
              <div className="stat">
                <h3>Patient</h3>
                <p>User {encounter.patient_user_id}</p>
              </div>
              <div className="stat">
                <h3>Type</h3>
                <p>{encounter.encounter_type}</p>
              </div>
              <div className="stat">
                <h3>Status</h3>
                <p>{encounter.status}</p>
              </div>
              <div className="stat">
                <h3>Started</h3>
                <p style={{ fontSize: '1rem' }}>
                  {new Date(encounter.started_at).toLocaleString()}
                </p>
              </div>
            </div>
          )}
        </div>

        {encounter ? (
          <>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Risk result</h2>
              <div className="grid grid-4">
                <div className="stat">
                  <h3>Risk level</h3>
                  <p>
                    {encounter.risk_level ? (
                      <span className={`badge ${encounter.risk_level}`}>
                        {encounter.risk_level}
                      </span>
                    ) : (
                      '—'
                    )}
                  </p>
                </div>
                <div className="stat">
                  <h3>Score</h3>
                  <p>{encounter.score ?? '—'}</p>
                </div>
                <div className="stat">
                  <h3>Action</h3>
                  <p>
                    {encounter.recommended_action?.replace('_', ' ') || '—'}
                  </p>
                </div>
                <div className="stat">
                  <h3>Model</h3>
                  <p style={{ fontSize: '1rem' }}>
                    {encounter.model_version || '—'}
                  </p>
                </div>
              </div>
              {encounter.rationale ? <p>{encounter.rationale}</p> : null}
            </div>

            <div className="card">
              <h2 style={{ marginTop: 0 }}>Symptoms and notes</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {Object.entries(symptoms).length === 0 ? (
                  <span className="muted">No symptoms recorded.</span>
                ) : (
                  Object.entries(symptoms).map(([key, value]) => (
                    <span key={key} className="badge">
                      {key}: {Array.isArray(value) ? value.join(', ') : String(value)}
                    </span>
                  ))
                )}
              </div>
              {encounter.transcript_text ? (
                <div style={{ marginTop: 12 }}>
                  <p className="label">Transcript</p>
                  <p className="muted">{encounter.transcript_text}</p>
                </div>
              ) : null}
              {Object.keys(nlpPredicted).length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <p className="label">NLP predicted (from transcript)</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {Object.entries(nlpPredicted)
                      .filter(([, value]) => value === true)
                      .map(([key]) => (
                        <span key={key} className="badge medium">
                          {key}
                        </span>
                      ))}
                  </div>
                </div>
              ) : null}
              {encounter.notes ? <p>{encounter.notes}</p> : null}
            </div>
          </>
        ) : null}
      </div>
  );
}
