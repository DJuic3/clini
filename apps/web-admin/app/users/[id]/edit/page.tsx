'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  type AdminUser,
  type FacilityOption,
  type WardOption,
  getAdminUser,
  listFacilityOptions,
  listWardOptions,
  updateAdminUser,
} from '@/lib/user-admin';

export default function EditUserPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const userId = Number(params.id);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [wards, setWards] = useState<WardOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const [wardId, setWardId] = useState('');
  const [caregiverWardIds, setCaregiverWardIds] = useState<number[]>([]);
  const [languagePref, setLanguagePref] = useState<'en' | 'sn' | 'nd'>('en');

  const isCaregiver = Boolean(user?.roles.includes('caregiver'));
  const isMother = Boolean(user?.roles.includes('mother'));

  const facilityWards = useMemo(
    () =>
      wards.filter((ward) =>
        facilityId ? String(ward.facilityId) === facilityId : true,
      ),
    [facilityId, wards],
  );

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');

      try {
        const [userResult, facilityResult, wardResult] = await Promise.all([
          getAdminUser(userId),
          listFacilityOptions(),
          listWardOptions({ includeInactive: true }),
        ]);
        setUser(userResult);
        setFacilities(facilityResult);
        setWards(wardResult);
        setFullName(userResult.fullName);
        setEmail(userResult.email || '');
        setPhone(userResult.phone || '');
        setFacilityId(userResult.facilityId ? String(userResult.facilityId) : '');
        setWardId(userResult.wardId ? String(userResult.wardId) : '');
        setCaregiverWardIds(userResult.caregiverWardIds || []);
        setLanguagePref(userResult.languagePref as typeof languagePref);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load user');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [userId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');

    try {
      await updateAdminUser(userId, {
        fullName,
        email: email || null,
        phone: phone || null,
        facilityId: facilityId ? Number(facilityId) : null,
        wardId: isMother && wardId ? Number(wardId) : null,
        caregiverWardIds: isCaregiver ? caregiverWardIds : undefined,
        languagePref,
      });
      router.push(`/users/${userId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSaving(false);
    }
  }

  function toggleCaregiverWard(id: number) {
    setCaregiverWardIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <Link className="muted" href={`/users/${userId}`}>
            ← Back to user
          </Link>
          <h2 style={{ marginBottom: 0 }}>Edit user</h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            {user?.fullName || 'Loading…'}
          </p>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="muted">Loading user…</p> : null}

      {!loading && user ? (
        <form className="grid grid-2" onSubmit={onSubmit} style={{ marginTop: 18 }}>
          <div className="field">
            <label className="label" htmlFor="fullName">
              Full name
            </label>
            <input
              id="fullName"
              className="input"
              required
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="languagePref">
              Language
            </label>
            <select
              id="languagePref"
              className="input"
              value={languagePref}
              onChange={(event) =>
                setLanguagePref(event.target.value as typeof languagePref)
              }
            >
              <option value="en">English</option>
              <option value="sn">Shona</option>
              <option value="nd">Ndebele</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="phone">
              Phone
            </label>
            <input
              id="phone"
              className="input"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="facilityId">
              Facility
            </label>
            <select
              id="facilityId"
              className="input"
              value={facilityId}
              onChange={(event) => {
                setFacilityId(event.target.value);
                setWardId('');
              }}
            >
              <option value="">Not set</option>
              {facilities.map((facility) => (
                <option key={facility.id} value={String(facility.id)}>
                  {facility.name}
                </option>
              ))}
            </select>
          </div>

          {isMother ? (
            <div className="field">
              <label className="label" htmlFor="wardId">
                Ward
              </label>
              <select
                id="wardId"
                className="input"
                value={wardId}
                onChange={(event) => setWardId(event.target.value)}
              >
                <option value="">Not set</option>
                {facilityWards.map((ward) => (
                  <option key={ward.id} value={String(ward.id)}>
                    {ward.name}
                  </option>
                ))}
              </select>
              <p className="muted">Mother must be in one ward of the facility.</p>
            </div>
          ) : null}

          {isCaregiver ? (
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label">Assigned wards</label>
              <p className="muted">
                Caregivers can cover more than one ward. They only see patients in
                these wards.
              </p>
              <div className="grid grid-2" style={{ gap: 8 }}>
                {facilityWards.length === 0 ? (
                  <p className="muted">No wards for this facility yet.</p>
                ) : (
                  facilityWards.map((ward) => (
                    <label
                      key={ward.id}
                      style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                    >
                      <input
                        type="checkbox"
                        checked={caregiverWardIds.includes(ward.id)}
                        onChange={() => toggleCaregiverWard(ward.id)}
                      />
                      <span>
                        {ward.name}
                        {ward.facilityName ? ` · ${ward.facilityName}` : ''}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </button>
            <Link className="btn secondary" href={`/users/${userId}`}>
              Cancel
            </Link>
          </div>
        </form>
      ) : null}
    </div>
  );
}
