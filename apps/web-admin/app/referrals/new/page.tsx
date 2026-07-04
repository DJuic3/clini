'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

export default function NewReferralPage() {
  const router = useRouter();
  const [encounterId, setEncounterId] = useState('');
  const [priority, setPriority] =
    useState<'routine' | 'urgent' | 'emergency'>('urgent');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function createReferral(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const data = await apiFetch<{ referralId: number }>('/referrals', {
        method: 'POST',
        body: JSON.stringify({
          encounterId: Number(encounterId),
          priority,
          reason,
        }),
      });
      router.push(`/referrals/${data.referralId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create referral');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Create manual referral</h2>
          <p className="muted">
            Create a referral from an existing encounter. The referral can be
            reviewed from its own edit page.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <form onSubmit={createReferral} className="grid grid-4">
            <div className="field">
              <label className="label" htmlFor="encounter-id">
                Encounter ID
              </label>
              <input
                id="encounter-id"
                className="input"
                type="number"
                min="1"
                value={encounterId}
                onChange={(e) => setEncounterId(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="priority">
                Priority
              </label>
              <select
                id="priority"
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
              <label className="label" htmlFor="reason">
                Reason
              </label>
              <input
                id="reason"
                className="input"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Creating…' : 'Create referral'}
              </button>
              <Link className="btn secondary" href="/referrals">
                Cancel
              </Link>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
