'use client';

import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { AuthUser } from '@clini_voice_ai/shared';
import {
  canAccessNavItem,
  getDefaultLandingPath,
  getNavItemForPath,
} from '@clini_voice_ai/shared';
import {
  clearSession,
  getCurrentUser,
  getStoredUser,
  getToken,
  setSession,
} from '@/lib/api';
import Sidebar from '@/components/Sidebar';
import { getNotificationSummary } from '@/lib/admin-suite';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      const storedUser = getStoredUser();
      if (storedUser) {
        setUser(storedUser);
      }

      const token = getToken();
      if (!token) {
        clearSession();
        setSessionReady(true);
        router.replace('/');
        return;
      }

      try {
        const currentUser = await getCurrentUser();
        if (cancelled) return;

        // getCurrentUser refreshes permissions and may rotate the token.
        setSession(getToken() || token, currentUser);
        setUser(currentUser);
      } catch {
        if (cancelled) return;

        clearSession();
        setUser(null);
        router.replace('/');
      } finally {
        if (!cancelled) {
          setSessionReady(true);
        }
      }
    }

    verifySession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    if (!user) return;

    if (user.mustChangePassword && pathname !== '/change-password') {
      router.replace('/change-password');
      return;
    }

    const navItem = getNavItemForPath(pathname);
    if (!navItem) return;

    if (!canAccessNavItem(user.permissions, navItem)) {
      router.replace(getDefaultLandingPath(user.permissions));
    }
  }, [user, pathname, router]);

  useEffect(() => {
    if (!user) return;
    getNotificationSummary()
      .then((summary) => setUnreadNotifications(summary.unread))
      .catch(() => setUnreadNotifications(0));
  }, [user, pathname]);

  function logout() {
    clearSession();
    router.replace('/');
  }

  if (!sessionReady || !user) {
    return (
      <div className="app-loading">
        <p className="muted">Loading session…</p>
      </div>
    );
  }

  const current = getNavItemForPath(pathname);

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        onLogout={logout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="sidebar-toggle"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            ☰
          </button>
          <div>
            <h1 className="page-title">{current?.label || 'CliniVoice AI'}</h1>
            {current?.description ? (
              <p className="page-subtitle">{current.description}</p>
            ) : null}
          </div>
          <Link className="notification-pill" href="/notifications">
            Alerts
            {unreadNotifications > 0 ? <span>{unreadNotifications}</span> : null}
          </Link>
        </header>

        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
