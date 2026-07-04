'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/admin-suite';

function hrefFor(notification: Record<string, unknown>) {
  const type = String(notification.resourceType || '');
  const id = notification.resourceId;
  if (type === 'referral') return `/referrals/${id}`;
  if (type === 'child_profile') return `/children/profile-${id}`;
  if (type === 'user') return `/users/${id}`;
  return '';
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [status, setStatus] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [type, setType] = useState('all');
  const [error, setError] = useState('');

  function loadNotifications() {
    listNotifications({ status, severity, type })
      .then(setNotifications)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load notifications'),
      );
  }

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, severity, type]);

  async function markRead(notification: Record<string, unknown>) {
    const id = Number(notification.id);
    if (!Number.isFinite(id)) return;
    await markNotificationRead(id);
    await loadNotifications();
  }

  async function markAllRead() {
    await markAllNotificationsRead();
    await loadNotifications();
  }

  const types = Array.from(
    new Set(notifications.map((notification) => String(notification.type || 'all'))),
  );

  const unread = notifications.filter((notification) => !notification.readAt).length;

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Notifications</h2>
          <p className="muted">
            System alerts for referrals, follow-ups, immunizations, child profile
            completion, and security events.
          </p>
          <div className="filters">
            <select
              className="input"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
            </select>
            <select
              className="input"
              value={severity}
              onChange={(event) => setSeverity(event.target.value)}
            >
              <option value="all">All severities</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
            <select
              className="input"
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <option value="all">All types</option>
              {types.map((option) => (
                <option key={option} value={option}>
                  {option.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <button className="btn secondary" type="button" onClick={markAllRead}>
              Mark stored alerts read
            </button>
          </div>
          <p className="muted">Unread in this view: {unread}</p>
        </div>
        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {notifications.length === 0 ? (
            <p className="muted">No notifications found.</p>
          ) : (
            <div className="grid" style={{ gap: 12 }}>
              {notifications.map((notification) => {
                const href = hrefFor(notification);
                return (
                  <div className="stat" key={String(notification.id)}>
                    <span className={`badge ${notification.severity === 'critical' ? 'high' : 'medium'}`}>
                      {String(notification.severity || 'info')}
                    </span>
                    <h3>{String(notification.title || 'Notification')}</h3>
                    <p style={{ fontSize: '1rem' }}>
                      {String(notification.message || 'No details')}
                    </p>
                    <p className="muted">
                      {new Date(String(notification.createdAt)).toLocaleString()}
                    </p>
                    {href ? (
                      <Link className="btn secondary" href={href}>
                        Open record
                      </Link>
                    ) : null}
                    {notification.source === 'stored' && !notification.readAt ? (
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => markRead(notification)}
                      >
                        Mark read
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
