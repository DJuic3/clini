'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiFetch, getStoredUser } from '@/lib/api';

interface ReferralRow {
  id: number;
  encounter_id: number;
  priority: string;
  reason: string;
  status: string;
  patient_user_id: number;
  encounter_type: string;
  created_at: string;
}

export default function ReferralsPage() {
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [error, setError] = useState('');
  const [encounterId, setEncounterId] = useState('');
  const [priority, setPriority] =
    useState<'routine' | 'urgent' | 'emergency'>('urgent');
  const [reason, setReason] = useState('');
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('referral:create');
  const canReview = user?.permissions.includes('referral:review');

  async function load() {
    try {
      const data = await apiFetch<{ referrals: ReferralRow[] }>('/referrals');
      setReferrals(data.referrals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load referrals');
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function review(id: number, status: 'accepted' | 'completed') {
    try {
      await apiFetch(`/referrals/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review failed');
    }
  }

  async function createReferral(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/referrals', {
        method: 'POST',
        body: JSON.stringify({
          encounterId: Number(encounterId),
          priority,
          reason,
        }),
      });
      setEncounterId('');
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create referral');
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        {canCreate ? (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Create manual referral</h2>
            <form onSubmit={createReferral} className="grid grid-4">
              <div className="field">
                <label className="label">Encounter ID</label>
                <input
                  className="input"
                  type="number"
                  min="1"
                  value={encounterId}
                  onChange={(e) => setEncounterId(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label">Priority</label>
                <select
                  className="input"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as typeof priority)}
                >
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </select>
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label">Reason</label>
                <input
                  className="input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </div>
              <button className="btn" type="submit">
                Create referral
              </button>
            </form>
          </div>
        ) : null}

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Referrals</h2>
          <p className="muted">
            High-risk cases routed for nurse/doctor review and outcome tracking.
          </p>
          {error ? <p className="error">{error}</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Patient</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {referrals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No referrals yet.
                  </td>
                </tr>
              ) : (
                referrals.map((referral) => (
                  <tr key={referral.id}>
                    <td>
                      <Link href={`/referrals/${referral.id}`}>#{referral.id}</Link>
                    </td>
                    <td>
                      User {referral.patient_user_id}
                      <div className="muted">{referral.encounter_type}</div>
                    </td>
                    <td>
                      <span className="badge high">{referral.priority}</span>
                    </td>
                    <td>{referral.status}</td>
                    <td>{referral.reason}</td>
                    <td>
                      {canReview && referral.status === 'pending' ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            className="btn"
                            type="button"
                            onClick={() => review(referral.id, 'accepted')}
                          >
                            Accept
                          </button>
                          <button
                            className="btn secondary"
                            type="button"
                            onClick={() => review(referral.id, 'completed')}
                          >
                            Complete
                          </button>
                        </div>
                      ) : (
                        <Link href={`/referrals/${referral.id}`} className="muted">
                          Details
                        </Link>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
