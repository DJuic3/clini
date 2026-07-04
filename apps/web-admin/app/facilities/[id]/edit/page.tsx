'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  getFacility,
  type FacilityPayload,
  updateFacility,
} from '@/lib/admin-resources';

export default function EditFacilityPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const facilityId = Number(params.id);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [district, setDistrict] = useState('');
  const [ward, setWard] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    getFacility(facilityId)
      .then((facility) => {
        setName(facility.name);
        setCode(facility.code);
        setDistrict(facility.district);
        setWard(facility.ward || '');
        setAddress(facility.address || '');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load facility'),
      )
      .finally(() => setLoading(false));
  }, [facilityId]);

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
      await updateFacility(facilityId, payload);
      router.push(`/facilities/${facilityId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update facility');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Edit facility</h2>
        <p className="muted">Update facility details on a dedicated edit page.</p>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading facility…</p> : null}
        {!loading ? (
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
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <Link className="btn secondary" href={`/facilities/${facilityId}`}>
                Cancel
              </Link>
            </div>
          </form>
        ) : null}
      </div>
    </AppShell>
  );
}
