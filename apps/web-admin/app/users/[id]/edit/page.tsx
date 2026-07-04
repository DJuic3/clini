'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  type AdminUser,
  type FacilityOption,
  getAdminUser,
  listFacilityOptions,
  updateAdminUser,
} from '@/lib/user-admin';

export default function EditUserPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const userId = Number(params.id);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const [languagePref, setLanguagePref] = useState<'en' | 'sn' | 'nd'>('en');

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');

      try {
        const [userResult, facilityResult] = await Promise.all([
          getAdminUser(userId),
          listFacilityOptions(),
        ]);
        setUser(userResult);
        setFacilities(facilityResult);
        setFullName(userResult.fullName);
        setEmail(userResult.email || '');
        setPhone(userResult.phone || '');
        setFacilityId(userResult.facilityId ? String(userResult.facilityId) : '');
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
        languagePref,
      });
      router.push(`/users/${userId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div>
            <h2 style={{ margin: 0 }}>Edit user</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Update account contact, facility, and language details.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/users">
              Back to users
            </Link>
            {user ? (
              <Link className="btn secondary" href={`/users/${user.id}`}>
                View user
              </Link>
            ) : null}
          </div>
        </div>

        {loading ? <p className="muted">Loading user…</p> : null}
        {error ? <p className="error">{error}</p> : null}

        {!loading && user ? (
          <form
            onSubmit={onSubmit}
            className="grid"
            style={{ gap: 0, marginTop: 18 }}
          >
            <div className="field">
              <label className="label" htmlFor="full-name">
                Full name
              </label>
              <input
                id="full-name"
                className="input"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
              />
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
              <label className="label" htmlFor="facility">
                Facility
              </label>
              <select
                id="facility"
                className="input"
                value={facilityId}
                onChange={(event) => setFacilityId(event.target.value)}
              >
                <option value="">No facility</option>
                {facilities.map((facility) => (
                  <option key={facility.id} value={facility.id}>
                    {facility.name} ({facility.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="label" htmlFor="language">
                Language
              </label>
              <select
                id="language"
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

            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        ) : null}
      </div>
    </AppShell>
  );
}
