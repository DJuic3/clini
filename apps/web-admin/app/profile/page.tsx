'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ROLE_LABELS,
  type AuthUser,
  type RoleCode,
} from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import { getCurrentUser, setSession, updateProfile } from '@/lib/api';

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  sn: 'Shona',
  nd: 'Ndebele',
};

export default function ProfilePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [languagePref, setLanguagePref] = useState<'en' | 'sn' | 'nd'>('en');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getCurrentUser()
      .then((currentUser) => {
        setUser(currentUser);
        setFullName(currentUser.fullName);
        setPhone(currentUser.phone || '');
        setEmail(currentUser.email || '');
        setLanguagePref(
          ['en', 'sn', 'nd'].includes(currentUser.languagePref)
            ? (currentUser.languagePref as 'en' | 'sn' | 'nd')
            : 'en',
        );
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load profile'),
      )
      .finally(() => setLoading(false));
  }, []);

  const roleLabels = useMemo(
    () =>
      user?.roles
        .map((role) => ROLE_LABELS[role as RoleCode] || role)
        .join(', ') || '—',
    [user],
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await updateProfile({
        fullName,
        phone: phone || null,
        email: email || null,
        languagePref,
      });
      setSession(result.token, result.user);
      setUser(result.user);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>My Profile</h2>
          <p className="muted">
            Manage your account identity, contact details, language preference,
            roles, and access.
          </p>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Status</h3>
            <p>{user ? 'Active session' : loading ? 'Loading…' : '—'}</p>
          </div>
          <div className="stat">
            <h3>Roles</h3>
            <p>{user?.roles.length ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Permissions</h3>
            <p>{user?.permissions.length ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Password</h3>
            <p>{user?.mustChangePassword ? 'Change required' : 'Set'}</p>
          </div>
        </div>

        <div className="grid grid-2">
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Account Details</h3>
            {error ? <p className="error">{error}</p> : null}
            {message ? <p className="success">{message}</p> : null}
            <form onSubmit={submit}>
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
                <label className="label" htmlFor="language">
                  Preferred language
                </label>
                <select
                  id="language"
                  className="input"
                  value={languagePref}
                  onChange={(event) =>
                    setLanguagePref(event.target.value as 'en' | 'sn' | 'nd')
                  }
                >
                  <option value="en">English</option>
                  <option value="sn">Shona</option>
                  <option value="nd">Ndebele</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn" type="submit" disabled={saving || loading}>
                  {saving ? 'Saving…' : 'Save profile'}
                </button>
                <Link className="btn secondary" href="/change-password">
                  Change password
                </Link>
              </div>
            </form>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Access Summary</h3>
            <div className="detail-list">
              <div className="detail-row">
                <div className="detail-label">User ID</div>
                <div className="detail-value">{user?.id ?? '—'}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Roles</div>
                <div className="detail-value">{roleLabels}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Facility ID</div>
                <div className="detail-value">{user?.facilityId ?? '—'}</div>
              </div>
              <div className="detail-row">
                <div className="detail-label">Language</div>
                <div className="detail-value">
                  {LANGUAGE_LABELS[user?.languagePref || ''] || user?.languagePref || '—'}
                </div>
              </div>
            </div>
            <div style={{ marginTop: 18 }}>
              <p className="label">Permissions</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(user?.permissions || []).map((permission) => (
                  <span className="badge" key={permission}>
                    {permission}
                  </span>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
