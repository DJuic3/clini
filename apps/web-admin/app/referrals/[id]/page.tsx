'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { apiFetch, getStoredUser } from '@/lib/api';

interface ReferralDetail {
  id: number;
  encounter_id: number;
  patient_user_id: number;
  priority: string;
  reason: string;
  status: string;
  outcome_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
  closed_at: string | null;
  encounter_type: string;
  input_mode: string;
  encounter_status: string;
  symptoms_json: string | Record<string, unknown> | null;
  encounter_notes: string | null;
  risk_level: string | null;
  score: number | string | null;
  recommended_action: string | null;
  rationale: string | null;
  model_version: string | null;
}

function parseSymptoms(value: ReferralDetail['symptoms_json']) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default function ReferralDetailPage() {
  const params = useParams<{ id: string }>();
  const [referral, setReferral] = useState<ReferralDetail | null>(null);
  const [status, setStatus] =
    useState<'accepted' | 'completed' | 'cancelled'>('accepted');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [error, setError] = useState('');
  const user = getStoredUser();
  const canReview = user?.permissions.includes('referral:review');

  async function load() {
    try {
      const data = await apiFetch<{ referral: ReferralDetail }>(
        `/referrals/${params.id}`,
      );
      setReferral(data.referral);
      setOutcomeNotes(data.referral.outcome_notes || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load referral');
    }
  }

  useEffect(() => {
    load();
  }, [params.id]);

  const symptoms = useMemo(
    () => parseSymptoms(referral?.symptoms_json || null),
    [referral],
  );

  async function onReview(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/referrals/${params.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          outcomeNotes: outcomeNotes || undefined,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update referral');
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link href="/referrals" className="muted">
            ← Back to referrals
          </Link>
          <h2>Referral #{params.id}</h2>
          {error ? <p className="error">{error}</p> : null}
          {!referral ? (
            <p className="muted">Loading referral…</p>
          ) : (
            <div className="grid grid-4">
              <div className="stat">
                <h3>Priority</h3>
                <p>{referral.priority}</p>
              </div>
              <div className="stat">
                <h3>Status</h3>
                <p>{referral.status}</p>
              </div>
              <div className="stat">
                <h3>Patient</h3>
                <p>User {referral.patient_user_id}</p>
              </div>
              <div className="stat">
                <h3>Encounter</h3>
                <p>
                  <Link href={`/encounters/${referral.encounter_id}`}>
                    #{referral.encounter_id}
                  </Link>
                </p>
              </div>
            </div>
          )}
        </div>

        {referral ? (
          <>
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Reason and outcome</h2>
              <p>{referral.reason}</p>
              {referral.outcome_notes ? (
                <p className="muted">Outcome: {referral.outcome_notes}</p>
              ) : null}
              <p className="muted">
                Created {new Date(referral.created_at).toLocaleString()}
                {referral.reviewed_at
                  ? ` · Reviewed ${new Date(referral.reviewed_at).toLocaleString()}`
                  : ''}
              </p>
            </div>

            {canReview ? (
              <div className="card">
                <h2 style={{ marginTop: 0 }}>Review referral</h2>
                <form onSubmit={onReview} className="grid" style={{ gap: 0 }}>
                  <div className="field">
                    <label className="label">Status</label>
                    <select
                      className="input"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as typeof status)}
                    >
                      <option value="accepted">Accepted</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label">Outcome notes</label>
                    <textarea
                      className="input"
                      rows={4}
                      value={outcomeNotes}
                      onChange={(e) => setOutcomeNotes(e.target.value)}
                    />
                  </div>
                  <button className="btn" type="submit">
                    Save review
                  </button>
                </form>
              </div>
            ) : null}

            <div className="card">
              <h2 style={{ marginTop: 0 }}>Encounter context</h2>
              <div className="grid grid-4">
                <div className="stat">
                  <h3>Risk</h3>
                  <p>
                    {referral.risk_level ? (
                      <span className={`badge ${referral.risk_level}`}>
                        {referral.risk_level}
                      </span>
                    ) : (
                      '—'
                    )}
                  </p>
                </div>
                <div className="stat">
                  <h3>Action</h3>
                  <p>{referral.recommended_action?.replace('_', ' ') || '—'}</p>
                </div>
                <div className="stat">
                  <h3>Score</h3>
                  <p>{referral.score ?? '—'}</p>
                </div>
                <div className="stat">
                  <h3>Model</h3>
                  <p style={{ fontSize: '1rem' }}>
                    {referral.model_version || '—'}
                  </p>
                </div>
              </div>
              {referral.rationale ? <p>{referral.rationale}</p> : null}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {Object.entries(symptoms).map(([key, value]) => (
                  <span key={key} className="badge">
                    {key}: {Array.isArray(value) ? value.join(', ') : String(value)}
                  </span>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
