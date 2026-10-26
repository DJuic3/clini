'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  createAnnouncement,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AnnouncementAudience,
} from '@/lib/admin-suite';
import { listFacilities, type Facility } from '@/lib/admin-resources';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

type AnnounceForm = {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  audience: AnnouncementAudience;
  facilityId: string;
};

const emptyAnnounceForm = (): AnnounceForm => ({
  title: '',
  message: '',
  severity: 'info',
  audience: 'all',
  facilityId: '',
});

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function hrefFor(notification: Record<string, unknown>) {
  const type = String(notification.resourceType || '');
  const id = notification.resourceId;
  if (type === 'referral') return `/referrals/${id}`;
  if (type === 'incident') return `/incidents/${id}`;
  if (type === 'child_profile') return `/children/profile-${id}`;
  if (type === 'care_conversation' && id != null) {
    return `/care-chat?c=${id}`;
  }
  if (type === 'user') return `/users/${id}`;
  return '';
}

function severityBadgeClass(severity: unknown) {
  const value = String(severity || 'info');
  if (value === 'critical') return 'high';
  if (value === 'warning') return 'medium';
  return 'info';
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [status, setStatus] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showAnnounce, setShowAnnounce] = useState(false);
  const [announceForm, setAnnounceForm] = useState<AnnounceForm>(emptyAnnounceForm);
  const [announceError, setAnnounceError] = useState('');
  const [announceSuccess, setAnnounceSuccess] = useState('');
  const [announceSaving, setAnnounceSaving] = useState(false);
  const [facilities, setFacilities] = useState<Facility[]>([]);

  function loadNotifications() {
    setLoading(true);
    listNotifications({ status, severity, type })
      .then((data) => {
        setNotifications(data);
        setError('');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load notifications'),
      )
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, severity, type]);

  useEffect(() => {
    setPage(1);
  }, [status, severity, type, pageSize]);

  useEffect(() => {
    listFacilities()
      .then(setFacilities)
      .catch(() => setFacilities([]));
  }, []);

  const types = useMemo(
    () =>
      Array.from(
        new Set(notifications.map((notification) => String(notification.type || 'all'))),
      ).sort(),
    [notifications],
  );

  const unread = notifications.filter((notification) => !notification.readAt).length;
  const critical = notifications.filter(
    (notification) => notification.severity === 'critical',
  ).length;

  const totalPages = Math.max(1, Math.ceil(notifications.length / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedNotifications = useMemo(() => {
    const start = (page - 1) * pageSize;
    return notifications.slice(start, start + pageSize);
  }, [notifications, page, pageSize]);

  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    let start = Math.max(1, page - Math.floor(maxButtons / 2));
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, totalPages]);

  const rangeStart = notifications.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, notifications.length);

  async function markRead(notification: Record<string, unknown>) {
    const id = Number(notification.id);
    if (!Number.isFinite(id)) return;
    await markNotificationRead(id);
    loadNotifications();
  }

  async function markAllRead() {
    await markAllNotificationsRead();
    loadNotifications();
  }

  function clearFilters() {
    setStatus('all');
    setSeverity('all');
    setType('all');
  }

  function openAnnounce() {
    setAnnounceForm(emptyAnnounceForm());
    setAnnounceError('');
    setAnnounceSuccess('');
    setShowAnnounce(true);
  }

  async function submitAnnounce() {
    const title = announceForm.title.trim();
    if (title.length < 3) {
      setAnnounceError('Title must be at least 3 characters.');
      return;
    }

    setAnnounceSaving(true);
    setAnnounceError('');
    setAnnounceSuccess('');
    try {
      const facilityId = announceForm.facilityId
        ? Number(announceForm.facilityId)
        : null;
      const result = await createAnnouncement({
        title,
        message: announceForm.message.trim() || null,
        severity: announceForm.severity,
        audience: announceForm.audience,
        facilityId: Number.isFinite(facilityId) && facilityId! > 0 ? facilityId : null,
      });
      setAnnounceSuccess(
        result.sent === 0
          ? 'No matching recipients for that audience.'
          : `Sent to ${result.sent} recipient${result.sent === 1 ? '' : 's'}.`,
      );
      loadNotifications();
      if (result.sent > 0) {
        setTimeout(() => {
          setShowAnnounce(false);
          setAnnounceForm(emptyAnnounceForm());
          setAnnounceSuccess('');
        }, 1200);
      }
    } catch (err) {
      setAnnounceError(
        err instanceof Error ? err.message : 'Failed to send announcement',
      );
    } finally {
      setAnnounceSaving(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
        <div className="card" style={{ padding: 18 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              alignItems: 'flex-start',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>Notifications</h2>
              <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                Mobile SOS, care chats, assistance alerts, referrals, follow-ups,
                child profile tasks, and announcements.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn"
                type="button"
                onClick={openAnnounce}
                style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
              >
                Send announcement
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={markAllRead}
                style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
              >
                Mark all read
              </button>
            </div>
          </div>

          <div className="metrics-row" style={{ marginTop: 16 }}>
            <span>
              <strong>{loading ? '—' : notifications.length}</strong> total
            </span>
            <span>
              <strong>{loading ? '—' : unread}</strong> unread
            </span>
            <span>
              <strong>{loading ? '—' : critical}</strong> critical
            </span>
            <span>
              <strong>{loading ? '—' : types.length}</strong> types
            </span>
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div className="grid grid-4" style={{ marginBottom: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" style={{ fontSize: '0.8rem' }}>
                Status
              </label>
              <select
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="unread">Unread</option>
                <option value="read">Read</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" style={{ fontSize: '0.8rem' }}>
                Severity
              </label>
              <select
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
              >
                <option value="all">All severities</option>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" style={{ fontSize: '0.8rem' }}>
                Type
              </label>
              <select
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="all">All types</option>
                {types.map((option) => (
                  <option key={option} value={option}>
                    {titleize(option)}
                  </option>
                ))}
              </select>
            </div>
            <div
              className="field"
              style={{ marginBottom: 0, display: 'flex', alignItems: 'flex-end' }}
            >
              <button
                className="btn secondary"
                type="button"
                onClick={clearFilters}
                style={{ fontSize: '0.8125rem', padding: '8px 12px', width: '100%' }}
              >
                Clear filters
              </button>
            </div>
          </div>

          <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
            Showing {rangeStart}–{rangeEnd} of {notifications.length}
          </p>
        </div>

        <div className="card" style={{ padding: 18 }}>
          {error ? <p className="error">{error}</p> : null}
          {loading ? (
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              Loading notifications…
            </p>
          ) : null}

          {!loading && notifications.length === 0 ? (
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              No notifications match these filters.
            </p>
          ) : null}

          {!loading && notifications.length > 0 ? (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>Status</th>
                      <th>Severity</th>
                      <th>Alert</th>
                      <th>Type</th>
                      <th>When</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedNotifications.map((notification) => {
                      const href = hrefFor(notification);
                      const isUnread = !notification.readAt;
                      const canMarkRead =
                        notification.source === 'stored' && isUnread;

                      return (
                        <tr
                          key={String(notification.id)}
                          className={isUnread ? 'notification-row-unread' : undefined}
                        >
                          <td>
                            <span
                              className="badge"
                              style={
                                isUnread
                                  ? { background: '#dbeafe', color: '#1d4ed8' }
                                  : { background: '#f2f4f7', color: 'var(--muted)' }
                              }
                            >
                              {isUnread ? 'Unread' : 'Read'}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`badge ${severityBadgeClass(notification.severity)}`}
                            >
                              {titleize(String(notification.severity || 'info'))}
                            </span>
                          </td>
                          <td style={{ minWidth: 220 }}>
                            <p className="notification-title">
                              {String(notification.title || 'Notification')}
                            </p>
                            <p className="notification-message">
                              {String(notification.message || 'No details')}
                            </p>
                          </td>
                          <td>{titleize(String(notification.type || '—'))}</td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '0.8125rem' }}>
                            {new Date(String(notification.createdAt)).toLocaleString()}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {href ? (
                                <Link
                                  className="btn secondary"
                                  href={href}
                                  style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                                >
                                  Open
                                </Link>
                              ) : null}
                              {canMarkRead ? (
                                <button
                                  className="btn secondary"
                                  type="button"
                                  onClick={() => markRead(notification)}
                                  style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                                >
                                  Mark read
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="pagination-bar">
                <div className="pagination-size">
                  <label htmlFor="notification-page-size">Rows per page</label>
                  <select
                    id="notification-page-size"
                    className="input"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pagination-controls">
                  <button
                    className="pagination-btn"
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(1)}
                  >
                    First
                  </button>
                  <button
                    className="pagination-btn"
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => current - 1)}
                  >
                    Prev
                  </button>
                  {pageNumbers.map((pageNumber) => (
                    <button
                      key={pageNumber}
                      className={`pagination-btn ${pageNumber === page ? 'active' : ''}`}
                      type="button"
                      onClick={() => setPage(pageNumber)}
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button
                    className="pagination-btn"
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((current) => current + 1)}
                  >
                    Next
                  </button>
                  <button
                    className="pagination-btn"
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage(totalPages)}
                  >
                    Last
                  </button>
                </div>

                <span className="muted" style={{ fontSize: '0.8125rem' }}>
                  Page {page} of {totalPages}
                </span>
              </div>
            </>
          ) : null}
        </div>

      {showAnnounce ? (
        <div className="modal-backdrop" role="presentation">
          <div className="modal-panel" role="dialog" aria-modal="true">
            <div className="modal-header">
              <h3>Send announcement</h3>
              <button
                className="modal-close"
                type="button"
                onClick={() => setShowAnnounce(false)}
                disabled={announceSaving}
              >
                ×
              </button>
            </div>
            <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.875rem' }}>
              Choose who should receive this message. It is delivered to each matching
              user&apos;s inbox.
            </p>
            {announceError ? <p className="error">{announceError}</p> : null}
            {announceSuccess ? (
              <p style={{ color: 'var(--success, #15803d)', fontSize: '0.875rem' }}>
                {announceSuccess}
              </p>
            ) : null}
            <form
              className="grid grid-2"
              onSubmit={(event) => {
                event.preventDefault();
                void submitAnnounce();
              }}
            >
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label className="label" htmlFor="announce-title">
                  Title
                </label>
                <input
                  id="announce-title"
                  className="input"
                  required
                  maxLength={150}
                  value={announceForm.title}
                  onChange={(e) =>
                    setAnnounceForm({ ...announceForm, title: e.target.value })
                  }
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label className="label" htmlFor="announce-message">
                  Message
                </label>
                <textarea
                  id="announce-message"
                  className="input"
                  rows={4}
                  maxLength={4000}
                  value={announceForm.message}
                  onChange={(e) =>
                    setAnnounceForm({ ...announceForm, message: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="announce-audience">
                  Audience
                </label>
                <select
                  id="announce-audience"
                  className="input"
                  required
                  value={announceForm.audience}
                  onChange={(e) =>
                    setAnnounceForm({
                      ...announceForm,
                      audience: e.target.value as AnnouncementAudience,
                    })
                  }
                >
                  <option value="all">All users</option>
                  <option value="mother">Mothers</option>
                  <option value="caregiver">Caregivers</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="announce-facility">
                  Facility (optional)
                </label>
                <select
                  id="announce-facility"
                  className="input"
                  value={announceForm.facilityId}
                  onChange={(e) =>
                    setAnnounceForm({
                      ...announceForm,
                      facilityId: e.target.value,
                    })
                  }
                >
                  <option value="">All facilities</option>
                  {facilities.map((facility) => (
                    <option key={facility.id} value={String(facility.id)}>
                      {facility.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="announce-severity">
                  Severity
                </label>
                <select
                  id="announce-severity"
                  className="input"
                  value={announceForm.severity}
                  onChange={(e) =>
                    setAnnounceForm({
                      ...announceForm,
                      severity: e.target.value as AnnounceForm['severity'],
                    })
                  }
                >
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div
                style={{
                  gridColumn: '1 / -1',
                  display: 'flex',
                  gap: 8,
                  justifyContent: 'flex-end',
                  marginTop: 8,
                }}
              >
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => setShowAnnounce(false)}
                  disabled={announceSaving}
                >
                  Cancel
                </button>
                <button className="btn" type="submit" disabled={announceSaving}>
                  {announceSaving ? 'Sending…' : 'Send announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
      </div>
  );
}
