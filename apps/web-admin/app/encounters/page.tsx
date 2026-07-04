'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiFetch, getStoredUser } from '@/lib/api';

interface EncounterRow {
  id: number;
  patient_user_id: number;
  encounter_type: string;
  input_mode: string;
  status: string;
  risk_level?: string;
  recommended_action?: string;
  score?: number;
  started_at: string;
}

export default function EncountersPage() {
  const [encounters, setEncounters] = useState<EncounterRow[]>([]);
  const [error, setError] = useState('');
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('encounter:create');

  useEffect(() => {
    apiFetch<{ encounters: EncounterRow[] }>('/encounters')
      .then((data) => setEncounters(data.encounters))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load encounters'),
      );
  }, []);

  return (
    <AppShell>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h2 style={{ marginTop: 0 }}>Triage encounters</h2>
            <p className="muted">
              Sessions visible to you based on your role scope (own, linked,
              facility, or all).
            </p>
          </div>
          {canCreate ? (
            <Link className="btn" href="/encounters/new">
              New encounter
            </Link>
          ) : null}
        </div>
        {error ? <p className="error">{error}</p> : null}
        <table className="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Patient</th>
              <th>Type</th>
              <th>Risk</th>
              <th>Action</th>
              <th>Status</th>
              <th>Started</th>
            </tr>
          </thead>
          <tbody>
            {encounters.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  No encounters yet.
                </td>
              </tr>
            ) : (
              encounters.map((encounter) => (
                <tr key={encounter.id}>
                  <td>
                    <Link href={`/encounters/${encounter.id}`}>#{encounter.id}</Link>
                  </td>
                  <td>User {encounter.patient_user_id}</td>
                  <td>{encounter.encounter_type}</td>
                  <td>
                    {encounter.risk_level ? (
                      <span className={`badge ${encounter.risk_level}`}>
                        {encounter.risk_level}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{encounter.recommended_action?.replace('_', ' ') || '—'}</td>
                  <td>{encounter.status}</td>
                  <td>{new Date(encounter.started_at).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
