'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { resetPassword } from '@/lib/admin-suite';

export default function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') || '');
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await resetPassword(token, newPassword);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="login-wrap">
      <section className="card login-card" style={{ maxWidth: 520, margin: 'auto' }}>
        <div className="login-card-header">
          <img src="/logo.png" alt="" className="login-card-logo" />
          <div>
            <h2>Reset password</h2>
            <p className="muted">Choose a new secure password.</p>
          </div>
        </div>
        {done ? (
          <div className="login-demo recovery-message">
            <span>Password updated</span>
            <p>You can now sign in with your new password.</p>
            <Link className="btn" href="/">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} style={{ marginTop: 22 }}>
            <div className="field">
              <label className="label" htmlFor="token">
                Reset token
              </label>
              <input
                id="token"
                className="input"
                value={token}
                onChange={(event) => setToken(event.target.value)}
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
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="confirm-password">
                Confirm password
              </label>
              <input
                id="confirm-password"
                className="input"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                minLength={8}
                required
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="btn login-submit" type="submit" disabled={saving}>
              {saving ? 'Resetting...' : 'Reset password'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
