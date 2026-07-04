'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import {
  createAdminUser,
  type FacilityOption,
  listFacilityOptions,
} from '@/lib/user-admin';

export default function NewUserPage() {
  const router = useRouter();
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Password123!');
  const [pin, setPin] = useState('1234');
  const [facilityId, setFacilityId] = useState('');
  const [languagePref, setLanguagePref] = useState<'en' | 'sn' | 'nd'>('en');
  const [roleCode, setRoleCode] = useState<RoleCode>('employee_staff');

  useEffect(() => {
    listFacilityOptions()
      .then((items) => {
        setFacilities(items);
        setFacilityId(String(items[0]?.id || ''));
      })
      .catch(() => setFacilities([]));
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const created = await createAdminUser({
        fullName,
        email: email || undefined,
        phone: phone || undefined,
        password: password || undefined,
        pin: pin || undefined,
        roleCode,
        facilityId: facilityId ? Number(facilityId) : undefined,
        languagePref,
      });

      router.push(created?.id ? `/users/${created.id}` : '/users');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <form onSubmit={onSubmit} className="grid" style={{ gap: 20 }}>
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
              <h2 style={{ margin: 0 }}>Create user</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Add a new mother, caregiver, staff member, clinician, or admin.
              </p>
            </div>
            <Link className="btn secondary" href="/users">
              Back to users
            </Link>
          </div>
        </div>

        <div className="grid grid-2">
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Identity</h3>
            <p className="muted">
              Basic profile information used across the admin and clinical views.
            </p>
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
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Access credentials</h3>
            <p className="muted">
              Provide at least one sign-in method. Defaults are for demo users.
            </p>
            <div className="field">
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="pin">
                PIN
              </label>
              <input
                id="pin"
                className="input"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                minLength={4}
                maxLength={6}
              />
            </div>
          </section>
        </div>

        <div className="grid grid-2">
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Facility and language</h3>
            <p className="muted">
              Assign the user to their clinic or leave blank for global accounts.
            </p>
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
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Role and permissions</h3>
            <p className="muted">
              Choose the first role. More roles can be added from the user detail page.
            </p>
            <div className="field">
              <label className="label" htmlFor="role">
                Role
              </label>
              <select
                id="role"
                className="input"
                value={roleCode}
                onChange={(event) => setRoleCode(event.target.value as RoleCode)}
              >
                {ROLE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {ROLE_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>
          </section>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={loading}>
              {loading ? 'Creating…' : 'Create user'}
            </button>
            <Link className="btn secondary" href="/users">
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
