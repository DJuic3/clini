'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  createAdminUser,
  type FacilityOption,
  listFacilityOptions,
} from '@/lib/user-admin';

export default function NewMotherPage() {
  const router = useRouter();
  const [facilities, setFacilities] = useState<FacilityOption[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [facilityId, setFacilityId] = useState('');
  const [languagePref, setLanguagePref] = useState<'en' | 'sn' | 'nd'>('en');
  const [continueToChild, setContinueToChild] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    listFacilityOptions()
      .then((items) => {
        setFacilities(items);
        setFacilityId(String(items[0]?.id || ''));
      })
      .catch(() => setFacilities([]));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const created = await createAdminUser({
        fullName,
        phone: phone || undefined,
        email: email || undefined,
        roleCode: 'mother',
        facilityId: facilityId ? Number(facilityId) : undefined,
        languagePref,
      });

      if (!created?.id) {
        router.push('/mothers');
        return;
      }

      if (continueToChild) {
        const params = new URLSearchParams({
          motherUserId: String(created.id),
          motherName: fullName,
        });
        router.push(`/children/new?${params.toString()}`);
        return;
      }

      router.push(`/users/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create mother');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell>
      <form onSubmit={submit} className="grid" style={{ gap: 20 }}>
        <div className="card">
          <div
            style={{
              alignItems: 'center',
              display: 'flex',
              gap: 12,
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Create mother</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Add the mother first, then create a child record linked to her.
              </p>
            </div>
            <Link className="btn secondary" href="/mothers">
              Back to mothers
            </Link>
          </div>
        </div>

        <div className="grid grid-2">
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Mother details</h3>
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
              <label className="label" htmlFor="phone">
                Phone
              </label>
              <input
                id="phone"
                className="input"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+263..."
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
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Clinic and next step</h3>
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
                Preferred language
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
            <label
              style={{
                alignItems: 'center',
                display: 'flex',
                gap: 8,
                fontWeight: 700,
              }}
            >
              <input
                type="checkbox"
                checked={continueToChild}
                onChange={(event) => setContinueToChild(event.target.checked)}
              />
              After saving, create this mother&apos;s child record
            </label>
            <p className="muted">
              New mothers get the temporary password <strong>password</strong> and
              must change it on first login.
            </p>
          </section>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={loading}>
              {loading
                ? 'Creating…'
                : continueToChild
                  ? 'Create mother and add child'
                  : 'Create mother'}
            </button>
            <Link className="btn secondary" href="/mothers">
              Cancel
            </Link>
          </div>
        </div>
      </form>
    </AppShell>
  );
}
