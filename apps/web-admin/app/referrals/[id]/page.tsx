'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch, getStoredUser } from '@/lib/api';
import { isOverdueFollowUp } from '@/lib/referrals';

interface ReferralDetail {
  id: number;
  encounter_id: number;
  patient_user_id: number;
  patient_name: string | null;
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
  facility_name: string | null;
  assigned_to_user_id: number | null;
  assigned_to_name: string | null;
  transfer_facility_id: number | null;
  transfer_facility_name: string | null;
  follow_up_at: string | null;
  escalated_at: string | null;
  escalation_reason: string | null;
  workflow_notes: string | null;
  clinician_risk_level: string | null;
  final_disposition: string | null;
  outcome_source: string | null;
  clinical_outcome_notes: string | null;
  outcome_recorded_at: string | null;
  risk_overridden: number | boolean | null;
  override_risk_level: string | null;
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
  const [error, setError] = useState('');
  const user = getStoredUser();
  const canReview = user?.permissions.includes('referral:review');

  async function load() {
    try {
      const data = await apiFetch<{ referral: ReferralDetail }>(
        `/referrals/${params.id}`,
      );
      setReferral(data.referral);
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
              <Link href="/referrals" className="muted">
                ← Back to referrals
              </Link>
              <h2>Referral #{params.id}</h2>
            </div>
            {canReview ? (
              <Link className="btn" href={`/referrals/${params.id}/edit`}>
                Edit referral
              </Link>
            ) : null}
          </div>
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
                <p>
                  {referral.patient_name?.trim() || 'Unknown patient'}
                </p>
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
              {referral.clinician_risk_level || referral.final_disposition ? (
                <div className="grid grid-4" style={{ marginTop: 12 }}>
                  <div className="stat">
                    <h3>Clinician risk</h3>
                    <p>
                      {referral.clinician_risk_level ? (
                        <span className={`badge ${referral.clinician_risk_level}`}>
                          {referral.clinician_risk_level}
                        </span>
                      ) : (
                        '—'
                      )}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Disposition</h3>
                    <p style={{ fontSize: '1.05rem' }}>
                      {referral.final_disposition?.replace(/_/g, ' ') || '—'}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Source</h3>
                    <p style={{ fontSize: '1.05rem' }}>
                      {referral.outcome_source || '—'}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Override</h3>
                    <p style={{ fontSize: '1.05rem' }}>
                      {referral.risk_overridden ? 'Yes' : 'No'}
                    </p>
                  </div>
                </div>
              ) : null}
              <p className="muted">
                Created {new Date(referral.created_at).toLocaleString()}
                {referral.reviewed_at
                  ? ` · Reviewed ${new Date(referral.reviewed_at).toLocaleString()}`
                  : ''}
                {referral.outcome_recorded_at
                  ? ` · Labeled ${new Date(referral.outcome_recorded_at).toLocaleString()}`
                  : ''}
              </p>
            </div>

            <div className="card">
              <h2 style={{ marginTop: 0 }}>Workflow</h2>
              <div className="grid grid-4">
                <div className="stat">
                  <h3>Assigned to</h3>
                  <p style={{ fontSize: '1.1rem' }}>
                    {referral.assigned_to_name || 'Unassigned'}
                  </p>
                </div>
                <div className="stat">
                  <h3>Transfer facility</h3>
                  <p style={{ fontSize: '1.1rem' }}>
                    {referral.transfer_facility_name || referral.facility_name || '—'}
                  </p>
                </div>
                <div className="stat">
                  <h3>Follow-up</h3>
                  <p style={{ fontSize: '1rem' }}>
                    {referral.follow_up_at
                      ? new Date(referral.follow_up_at).toLocaleString()
                      : '—'}
                  </p>
                </div>
                <div className="stat">
                  <h3>Escalation</h3>
                  <p style={{ fontSize: '1.1rem' }}>
                    {referral.escalated_at ? 'Escalated' : 'Not escalated'}
                  </p>
                </div>
              </div>
              {isOverdueFollowUp(referral.follow_up_at) &&
              !['completed', 'cancelled'].includes(referral.status) ? (
                <p className="error">This referral follow-up is overdue.</p>
              ) : null}
              {referral.escalation_reason ? (
                <p>
                  <strong>Escalation reason:</strong> {referral.escalation_reason}
                </p>
              ) : null}
              {referral.workflow_notes ? (
                <p className="muted">Workflow notes: {referral.workflow_notes}</p>
              ) : null}
            </div>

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
  );
}
