'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getDefaultLandingPath } from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import { changePassword, setSession } from '@/lib/api';

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    if (newPassword.toLowerCase() === 'password') {
      setError('Choose a password that is different from the default password.');
      return;
    }

    setSaving(true);
    try {
      const result = await changePassword(currentPassword, newPassword);
      setSession(result.token, result.user);
      router.replace(getDefaultLandingPath(result.user.permissions));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Change your password</h2>
          <p className="muted">
            Your account was created with the default password. Set a new password
            before continuing.
          </p>
        </div>

        <div className="card" style={{ maxWidth: 560 }}>
          <form onSubmit={submit}>
            <div className="field">
              <label className="label" htmlFor="current-password">
                Current password
              </label>
              <input
                id="current-password"
                className="input"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="new-password">
                New password
              </label>
              <input
                id="new-password"
                className="input"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="confirm-password">
                Confirm new password
              </label>
              <input
                id="confirm-password"
                className="input"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>

            <label
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                marginBottom: 16,
                color: 'var(--muted)',
                fontWeight: 700,
              }}
            >
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(event) => setShowPasswords(event.target.checked)}
              />
              Show passwords
            </label>

            {error ? <p className="error">{error}</p> : null}

            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
