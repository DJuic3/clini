'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import DashboardCharts from '@/components/DashboardCharts';
import { getStoredUser } from '@/lib/api';
import {
  listAdminCareConversations,
  type CareConversationAdmin,
} from '@/lib/care-chat';
import { getReportSummary, type ReportSummary, titleize } from '@/lib/reports';

type DashboardTab = 'overview' | 'charts';

function MiniBarList({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; total: number }>;
}) {
  const max = Math.max(1, ...rows.map((row) => Number(row.total)));
  return (
    <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
      <h3 className="section-heading">{title}</h3>
      <div className="grid" style={{ gap: 10 }}>
        {rows.length === 0 ? <p className="muted">No data yet.</p> : null}
        {rows.map((row) => (
          <div key={row.label}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 4,
              }}
            >
              <span>{titleize(row.label)}</span>
              <strong>{row.total}</strong>
            </div>
            <div
              style={{
                height: 8,
                borderRadius: 999,
                background: 'var(--border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${(Number(row.total) / max) * 100}%`,
                  height: '100%',
                  background: 'var(--primary)',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const user = getStoredUser();
  const canViewChats = Boolean(user?.permissions.includes('user:manage'));
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [recentChats, setRecentChats] = useState<CareConversationAdmin[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<DashboardTab>('overview');

  useEffect(() => {
    getReportSummary()
      .then((data) => setSummary(data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load'),
      );
  }, []);

  useEffect(() => {
    if (!canViewChats) return;
    listAdminCareConversations()
      .then((rows) => setRecentChats(rows.slice(0, 6)))
      .catch(() => setRecentChats([]));
  }, [canViewChats]);

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ margin: 0 }}>Pilot & facility overview</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Live clinical activity, referral pressure, child record coverage,
              and facility performance.
            </p>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}

        <div className="tabs" style={{ marginTop: 18 }} role="tablist" aria-label="Dashboard views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'overview'}
            className={`tab-button ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => setTab('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'charts'}
            className={`tab-button ${tab === 'charts' ? 'active' : ''}`}
            onClick={() => setTab('charts')}
          >
            Charts
          </button>
        </div>
      </div>

      {tab === 'overview' ? (
        <>
          <div className="grid grid-4">
            <div className="stat">
              <h3>Encounters</h3>
              <p>{summary?.totals.encounters ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Pending referrals</h3>
              <p>{summary?.totals.pendingReferrals ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>High-risk cases</h3>
              <p>{summary?.totals.highRiskCases ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Children</h3>
              <p>
                {summary
                  ? summary.totals.childProfiles + summary.totals.childEncounterCases
                  : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-4">
            <div className="stat">
              <h3>Child profiles</h3>
              <p>{summary?.totals.childProfiles ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Child encounter cases</h3>
              <p>{summary?.totals.childEncounterCases ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Mothers</h3>
              <p>{summary?.totals.mothers ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Profiles needing confirmation</h3>
              <p>{summary?.totals.incompleteChildProfiles ?? '—'}</p>
            </div>
          </div>

          <div className="grid grid-4">
            <div className="stat">
              <h3>Assigned referrals</h3>
              <p>{summary?.totals.assignedReferrals ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Escalated referrals</h3>
              <p>{summary?.totals.escalatedReferrals ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Overdue follow-ups</h3>
              <p>{summary?.totals.overdueFollowUps ?? '—'}</p>
            </div>
            <div className="stat">
              <h3>Transferred referrals</h3>
              <p>{summary?.totals.transferredReferrals ?? '—'}</p>
            </div>
          </div>

          <div className="grid grid-2">
            <MiniBarList title="Encounter mix" rows={summary?.encounterTypes || []} />
            <MiniBarList title="Risk levels" rows={summary?.riskLevels || []} />
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Facility activity</h2>
            <table className="table">
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Encounters</th>
                  <th>Referrals</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.facilityActivity || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted">
                      No facility activity yet.
                    </td>
                  </tr>
                ) : (
                  summary?.facilityActivity.map((facility) => (
                    <tr key={facility.facilityName}>
                      <td>{facility.facilityName}</td>
                      <td>{facility.encounters}</td>
                      <td>{facility.referrals}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {canViewChats ? (
            <div className="card">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  marginBottom: 8,
                }}
              >
                <div>
                  <h2 style={{ margin: 0 }}>Care chats</h2>
                  <p className="muted" style={{ marginBottom: 0 }}>
                    Recent mother ↔ caregiver conversations in the system.
                  </p>
                </div>
                <Link className="btn secondary" href="/care-chat">
                  Open care chat
                </Link>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Mother</th>
                    <th>Caregiver</th>
                    <th>Facility</th>
                    <th>Last message</th>
                    <th>When</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {recentChats.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="muted">
                        No care conversations yet.
                      </td>
                    </tr>
                  ) : (
                    recentChats.map((chat) => (
                      <tr key={chat.id}>
                        <td>{chat.motherName}</td>
                        <td>{chat.caregiverName}</td>
                        <td>{chat.facilityName || '—'}</td>
                        <td
                          style={{
                            maxWidth: 280,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {chat.lastBody || '—'}
                        </td>
                        <td>
                          {chat.lastMessageAt
                            ? new Date(chat.lastMessageAt).toLocaleString()
                            : '—'}
                        </td>
                        <td>
                          <Link
                            className="btn secondary"
                            href={`/care-chat?c=${chat.id}`}
                            style={{ padding: '6px 10px' }}
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : summary ? (
        <DashboardCharts summary={summary} />
      ) : (
        <div className="card">
          <p className="muted">Loading charts…</p>
        </div>
      )}
    </div>
  );
}
