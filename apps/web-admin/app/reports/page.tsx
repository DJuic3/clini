'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import {
  downloadCsv,
  getReportRows,
  getReportSummary,
  printReport,
  type ReportKind,
  type ReportRow,
  type ReportSummary,
  titleize,
} from '@/lib/reports';

const reportTabs: Array<{ id: ReportKind; label: string; description: string }> = [
  { id: 'mothers', label: 'Mothers', description: 'Mother accounts, children, and activity.' },
  { id: 'children', label: 'Children', description: 'Child profiles and child encounter cases.' },
  { id: 'encounters', label: 'Encounters', description: 'Triage volume, risk, and actions.' },
  { id: 'referrals', label: 'Referrals', description: 'Referral status, priority, and outcomes.' },
  { id: 'facilities', label: 'Facilities', description: 'Facility activity and caseload.' },
];

function valueText(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function ReportTable({ rows }: { rows: ReportRow[] }) {
  const columns = useMemo(
    () =>
      Array.from(
        rows.reduce((set, row) => {
          Object.keys(row).forEach((key) => set.add(key));
          return set;
        }, new Set<string>()),
      ).slice(0, 10),
    [rows],
  );

  if (rows.length === 0) {
    return <p className="muted">No rows found for this report.</p>;
  }

  return (
    <table className="table">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column}>{titleize(column)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={String(row.id || index)}>
            {columns.map((column) => (
              <td key={column}>{valueText(row[column])}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function BarList({ title, rows }: { title: string; rows: Array<{ label: string; total: number }> }) {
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

export default function ReportsPage() {
  const [activeReport, setActiveReport] = useState<ReportKind>('encounters');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const filters = { from: from || undefined, to: to || undefined };
      const [nextSummary, nextRows] = await Promise.all([
        getReportSummary(filters),
        getReportRows(activeReport, filters),
      ]);
      setSummary(nextSummary);
      setRows(nextRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReport]);

  const activeTab = reportTabs.find((tab) => tab.id === activeReport)!;

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Reports</h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            Clinical and operational reporting for mothers, children, encounters,
            referrals, and facilities.
          </p>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Encounters</h3>
            <p>{summary?.totals.encounters ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>High risk</h3>
            <p>{summary?.totals.highRiskCases ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Referrals</h3>
            <p>{summary?.totals.referrals ?? '—'}</p>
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
            <h3>Need confirmation</h3>
            <p>{summary?.totals.incompleteChildProfiles ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Assigned referrals</h3>
            <p>{summary?.totals.assignedReferrals ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Overdue follow-ups</h3>
            <p>{summary?.totals.overdueFollowUps ?? '—'}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field">
              <label className="label" htmlFor="from-date">
                From
              </label>
              <input
                id="from-date"
                className="input"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="to-date">
                To
              </label>
              <input
                id="to-date"
                className="input"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', paddingBottom: 14 }}>
              <button className="btn" type="button" onClick={load}>
                Apply
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
              >
                Clear
              </button>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="tabs" role="tablist" aria-label="Reports">
            {reportTabs.map((tab) => (
              <button
                key={tab.id}
                className={`tab-button ${activeReport === tab.id ? 'active' : ''}`}
                type="button"
                onClick={() => setActiveReport(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-2">
          <BarList title="Encounter Types" rows={summary?.encounterTypes || []} />
          <BarList title="Referral Statuses" rows={summary?.referralStatuses || []} />
        </div>

        <div className="card" id="report-print-area">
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
              <h2 style={{ marginTop: 0 }}>{activeTab.label} report</h2>
              <p className="muted">{activeTab.description}</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn secondary"
                type="button"
                onClick={() => downloadCsv(`${activeReport}-report.csv`, rows)}
                disabled={rows.length === 0}
              >
                Export CSV
              </button>
              <button className="btn secondary" type="button" onClick={printReport}>
                Print / Save PDF
              </button>
            </div>
          </div>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading report…</p> : null}
          {!loading ? <ReportTable rows={rows} /> : null}
        </div>
      </div>
    </AppShell>
  );
}
