'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { requestPasswordReset } from '@/lib/admin-suite';

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [resetUrl, setResetUrl] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await requestPasswordReset(identifier);
      setResetUrl(result.resetUrl || '');
      setDeliveryStatus(result.deliveryStatus || '');
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-shell forgot-shell">
        <section className="login-hero forgot-hero">
          <div className="login-brand">
            <img src="/logo.png" alt="CliniVoice AI logo" className="login-logo" />
            <div>
              <p className="login-kicker">Account recovery</p>
              <h1 className="hero-title">Reset Access</h1>
            </div>
          </div>
          <p className="login-hero-copy">
            Protecting clinical records matters. Password resets should be
            verified by an administrator before access is restored.
          </p>
          <div className="login-feature-grid">
            <div className="login-feature">
              <span>01</span>
              <strong>Submit account</strong>
              <p>Enter the email or phone number linked to your profile.</p>
            </div>
            <div className="login-feature">
              <span>02</span>
              <strong>Admin verifies</strong>
              <p>A system admin confirms your identity and role.</p>
            </div>
            <div className="login-feature">
              <span>03</span>
              <strong>Access restored</strong>
              <p>Your password or PIN can then be reset securely.</p>
            </div>
          </div>
        </section>

        <section className="card login-card">
          <div className="login-card-header">
            <img src="/logo.png" alt="" className="login-card-logo" />
            <div>
              <h2>Forgot password?</h2>
              <p className="muted">Request help to recover your account.</p>
            </div>
          </div>

          {!submitted ? (
            <form onSubmit={submit} style={{ marginTop: 22 }}>
              <div className="field">
                <label className="label" htmlFor="identifier">
                  Email or phone
                </label>
                <input
                  id="identifier"
                  className="input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your email or phone"
                  required
                />
              </div>
              {error ? <p className="error">{error}</p> : null}
              <button className="btn login-submit" type="submit" disabled={loading}>
                {loading ? 'Requesting...' : 'Request reset'}
              </button>
            </form>
          ) : (
            <div className="login-demo recovery-message">
              <span>
                {resetUrl ? 'Reset link created' : 'Reset request submitted'}
              </span>
              <p>
                {resetUrl
                  ? `A local reset link was created for ${identifier}.`
                  : 'If the account exists, reset instructions will be delivered through the configured channel.'}
              </p>
              {deliveryStatus ? (
                <p className="muted">Delivery status: {deliveryStatus}</p>
              ) : null}
              {resetUrl ? (
                <Link className="btn" href={resetUrl}>
                  Open reset link
                </Link>
              ) : null}
            </div>
          )}

          <div style={{ marginTop: 18 }}>
            <Link className="login-inline-link" href="/">
              Back to sign in
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
