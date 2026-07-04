'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { createFacility, type FacilityPayload } from '@/lib/admin-resources';

export default function NewFacilityPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [district, setDistrict] = useState('Gweru');
  const [ward, setWard] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload: FacilityPayload = {
        name,
        code,
        district,
        ward: ward || null,
        address: address || null,
      };
      const id = await createFacility(payload);
      router.push(`/facilities/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create facility');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Create facility</h2>
        <p className="muted">
          Add a facility record, then manage it from its dedicated detail page.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <form onSubmit={submit} className="grid grid-4">
          <div className="field">
            <label className="label">Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label">Code</label>
            <input
              className="input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label">District</label>
            <input
              className="input"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label">Ward</label>
            <input
              className="input"
              value={ward}
              onChange={(e) => setWard(e.target.value)}
            />
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label className="label">Address</label>
            <input
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Creating…' : 'Create facility'}
            </button>
            <Link className="btn secondary" href="/facilities">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
