'use client';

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
  const [identifier, setIdentifier] = useState('admin@clinivoice.local');
  const [password, setPassword] = useState('Password123!');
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

        setSession(token, user);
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
      <div className="card login-card">
        <h1 className="hero-title">CliniVoice AI</h1>
        <p className="muted">
          Admin & clinical console for Senga, Gweru maternal and under-5 child
          health triage.
        </p>
        <form onSubmit={onSubmit} style={{ marginTop: 20 }}>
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
            <label className="label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
          {error ? <p className="error">{error}</p> : null}
        </form>
        <p className="muted" style={{ marginTop: 16, fontSize: '0.9rem' }}>
          Demo: admin@clinivoice.local / Password123!
        </p>
      </div>
    </div>
  );
}
