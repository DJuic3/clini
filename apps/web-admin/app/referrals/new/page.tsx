'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface EncounterOption {
  id: number;
  patientName: string;
  encounterType: string;
  status: string;
  startedAt: string;
  riskLevel: string | null;
  recommendedAction: string | null;
  facilityName: string | null;
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function encounterLabel(encounter: EncounterOption) {
  const date = new Date(encounter.startedAt).toLocaleString();
  const risk = encounter.riskLevel ? `${titleize(encounter.riskLevel)} risk` : 'Risk pending';
  const facility = encounter.facilityName ? ` · ${encounter.facilityName}` : '';
  return `${encounter.patientName} · ${titleize(encounter.encounterType)} · ${date} · ${risk}${facility}`;
}

export default function NewReferralPage() {
  const router = useRouter();
  const [encounterId, setEncounterId] = useState('');
  const [encounters, setEncounters] = useState<EncounterOption[]>([]);
  const [priority, setPriority] =
    useState<'routine' | 'urgent' | 'emergency'>('urgent');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [loadingEncounters, setLoadingEncounters] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextEncounterId = params.get('encounterId');
    if (nextEncounterId) {
      setEncounterId(nextEncounterId);
    }
  }, []);

  useEffect(() => {
    setLoadingEncounters(true);
    apiFetch<{ encounters: EncounterOption[] }>('/referrals/encounter-options')
      .then((data) => setEncounters(data.encounters))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load encounters'),
      )
      .finally(() => setLoadingEncounters(false));
  }, []);

  const selectedEncounter = useMemo(
    () => encounters.find((encounter) => String(encounter.id) === encounterId) || null,
    [encounterId, encounters],
  );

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
            Choose the triage encounter to refer, then set priority and reason.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <form onSubmit={createReferral} className="grid" style={{ gap: 16 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="encounter-select">
                Triage encounter
              </label>
              <select
                id="encounter-select"
                className="input"
                value={encounterId}
                onChange={(e) => setEncounterId(e.target.value)}
                required
                disabled={loadingEncounters}
              >
                <option value="">
                  {loadingEncounters ? 'Loading encounters…' : 'Select an encounter'}
                </option>
                {encounters.map((encounter) => (
                  <option key={encounter.id} value={String(encounter.id)}>
                    {encounterLabel(encounter)}
                  </option>
                ))}
              </select>
              {selectedEncounter ? (
                <p className="muted" style={{ margin: '8px 0 0', fontSize: '0.875rem' }}>
                  Patient: <strong>{selectedEncounter.patientName}</strong>
                  {' · '}
                  Type: {titleize(selectedEncounter.encounterType)}
                  {' · '}
                  Status: {titleize(selectedEncounter.status)}
                  {selectedEncounter.riskLevel
                    ? ` · Risk: ${titleize(selectedEncounter.riskLevel)}`
                    : ''}
                </p>
              ) : null}
            </div>

            <div className="grid grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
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
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="reason">
                  Reason
                </label>
                <input
                  id="reason"
                  className="input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Why is this patient being referred?"
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={saving || !encounterId}>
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
