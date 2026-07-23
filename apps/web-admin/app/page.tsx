'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getDefaultLandingPath, type AuthUser } from '@clini_voice_ai/shared';
import {
  clearSession,
  getCurrentUser,
  getToken,
  login,
  setSession,
} from '@/lib/api';

function getPostLoginPath(user: AuthUser) {
  if (user.mustChangePassword) return '/change-password';

  const defaultPath = getDefaultLandingPath(user.permissions);
  if (typeof window === 'undefined') return defaultPath;

  const nextPath = new URLSearchParams(window.location.search).get('next');
  if (nextPath && nextPath !== '/' && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
    return nextPath;
  }

  return defaultPath;
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function resumeSession() {
      const token = getToken();
      if (!token) {
        setCheckingSession(false);
        return;
      }

      try {
        const user = await getCurrentUser();
        if (cancelled) return;

        setSession(getToken() || token, user);
        router.replace(getPostLoginPath(user));
      } catch {
        if (cancelled) return;

        clearSession();
        setCheckingSession(false);
      }
    }

    resumeSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await login(identifier, password);
      setSession(result.token, result.user);
      router.push(getPostLoginPath(result.user));
    } catch (err) {
      clearSession();
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="app-loading">
        <p className="muted">Checking session…</p>
      </div>
    );
  }

  return (
    <div className="login-wrap">
      <div className="login-lottie-corner" aria-hidden="true">
        <iframe
          title="CliniVoice animation"
          src="https://lottie.host/embed/e444931b-1d31-4961-8c13-20c06a9d9c3c/XpDIyMStJQ.lottie"
        />
      </div>
      <div className="login-shell">
        <section className="login-hero">
          <div className="login-brand">
            <img src="/logo.png" alt="CliniVoice AI logo" className="login-logo" />
            <div>
              <p className="login-kicker">CliniVoice AI platform</p>
              <h1 className="hero-title">
                Clinical operations, triage and records in one secure console
              </h1>
            </div>
          </div>
          <p className="login-hero-copy">
            Support maternal and under-5 child care with voice-assisted triage,
            structured patient records, clinical protocols, referrals, and
            operational reporting.
          </p>
          <div className="login-feature-grid">
            <div className="login-feature">
              <span>Clinical</span>
              <strong>Guided triage</strong>
              <p>Capture symptoms, flag danger signs, and support care decisions.</p>
            </div>
            <div className="login-feature">
              <span>Records</span>
              <strong>Mother and child profiles</strong>
              <p>Review users, children, visits, guardians, and linked cases.</p>
            </div>
            <div className="login-feature">
              <span>Admin</span>
              <strong>Facility management</strong>
              <p>Manage roles, protocols, models, facilities, and referrals.</p>
            </div>
          </div>
        </section>

        <section className="card login-card">
          <div className="login-card-header">
            <img src="/logo.png" alt="" className="login-card-logo" />
            <div>
              <h2>Sign in</h2>
              <p className="muted">Access your CliniVoice AI workspace.</p>
            </div>
          </div>
          <form onSubmit={onSubmit} style={{ marginTop: 22 }}>
            <div className="field">
              <label className="label" htmlFor="identifier">
                Email or phone
              </label>
              <input
                id="identifier"
                className="input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <div className="login-field-heading">
                <label className="label" htmlFor="password">
                  Password
                </label>
                <Link className="login-inline-link" href="/forgot-password">
                  Forgot password?
                </Link>
              </div>
              <div className="password-input-wrap">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="input password-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <button className="btn login-submit" type="submit" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
            {error ? <p className="error">{error}</p> : null}
          </form>
        </section>
      </div>
    </div>
  );
}
