'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import OutbreakCharts from '@/components/OutbreakCharts';
import { getStoredUser } from '@/lib/api';
import {
  getOutbreakEntries,
  getOutbreakSummary,
  OUTBREAK_ENTRY_PERMISSIONS,
  outbreakEntryWindowLabel,
  outbreakLevelBadge,
  outbreakLevelLabel,
  type OutbreakEntry,
  type OutbreakLevel,
  type OutbreakSignal,
  type OutbreakSummary,
} from '@/lib/outbreaks';

type OutbreakTab = 'list' | 'charts';

function childRecordHref(entry: OutbreakEntry) {
  return `/baby-clinic/profile-${entry.childId}?tab=sick`;
}

function EntryDetailRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value" style={{ whiteSpace: 'pre-wrap' }}>
        {value && value.trim() ? value : '—'}
      </div>
    </div>
  );
}

function EntryDialog({
  entry,
  signal,
  onClose,
}: {
  entry: OutbreakEntry;
  signal: OutbreakSignal;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const place = [entry.facilityName, entry.wardName].filter(Boolean).join(' · ');

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`outbreak-entry-${entry.id}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id={`outbreak-entry-${entry.id}`}>Sick child entry #{entry.id}</h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.8125rem' }}>
              Part of the {entry.diseaseName || signal.diseaseName} warning
              {place ? ` at ${place}` : ''}.
            </p>
          </div>
          <button className="modal-close" type="button" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="detail-list">
          <EntryDetailRow label="Child" value={entry.childName} />
          <EntryDetailRow label="Sex" value={entry.childSex} />
          <EntryDetailRow label="Date of birth" value={entry.childDateOfBirth} />
          <EntryDetailRow label="Assessed" value={entry.assessedAt.slice(0, 16)} />
          <EntryDetailRow label="Counted in" value={outbreakEntryWindowLabel(entry.window)} />
          <EntryDetailRow label="Disease" value={entry.diseaseName || signal.diseaseName} />
          <EntryDetailRow label="Clinic" value={entry.facilityName} />
          <EntryDetailRow label="Ward" value={entry.wardName} />
          <EntryDetailRow label="Severity" value={entry.severity} />
          <EntryDetailRow label="Classification" value={entry.classification} />
          <EntryDetailRow label="Symptoms" value={entry.symptoms} />
          <EntryDetailRow label="Danger signs" value={entry.dangerSigns} />
          <EntryDetailRow label="Action taken" value={entry.actionTaken} />
          <EntryDetailRow label="Referral needed" value={entry.referralNeeded ? 'Yes' : 'No'} />
          <EntryDetailRow label="Notes" value={entry.notes} />
          <EntryDetailRow label="Recorded by" value={entry.recordedBy} />
          <EntryDetailRow label="Saved on" value={entry.recordedAt?.slice(0, 16) ?? null} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button className="btn secondary" type="button" onClick={onClose}>
            Close
          </button>
          <Link className="btn" href={childRecordHref(entry)}>
            Open child record
          </Link>
        </div>
      </div>
    </div>
  );
}

function SignalEntries({ signal, to }: { signal: OutbreakSignal; to: string }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<OutbreakEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<OutbreakEntry | null>(null);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (!next || entries) return;
    setLoading(true);
    try {
      setEntries(await getOutbreakEntries(signal, to));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load entries');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: 10 }}>
      <button
        type="button"
        className="btn secondary"
        onClick={toggle}
        aria-expanded={open}
        style={{ fontSize: '0.8125rem', padding: '6px 10px' }}
      >
        {open ? 'Hide entries' : 'Show the entries behind this warning'}
      </button>
      {open ? (
        <div style={{ marginTop: 10 }}>
          {loading ? <p className="muted">Loading entries…</p> : null}
          {error ? <p className="error">{error}</p> : null}
          {entries && entries.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              No sick-child entries found for this group.
            </p>
          ) : null}
          {entries && entries.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Counted in</th>
                  <th>Child</th>
                  <th>Severity</th>
                  <th>Classification</th>
                  <th>Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    tabIndex={0}
                    title="Show full entry"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelected(entry)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelected(entry);
                      }
                    }}
                  >
                    <td>{entry.assessedAt.slice(0, 16)}</td>
                    <td>{outbreakEntryWindowLabel(entry.window)}</td>
                    <td>
                      <Link
                        href={childRecordHref(entry)}
                        onClick={(event) => event.stopPropagation()}
                      >
                        {entry.childName}
                      </Link>
                    </td>
                    <td>{entry.severity}</td>
                    <td>{entry.classification || '—'}</td>
                    <td>{entry.recordedBy || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      ) : null}
      {selected ? (
        <EntryDialog entry={selected} signal={signal} onClose={() => setSelected(null)} />
      ) : null}
    </div>
  );
}

function defaultFrom() {
  const d = new Date();
  d.setDate(d.getDate() - 56);
  return d.toISOString().slice(0, 10);
}

function defaultTo() {
  return new Date().toISOString().slice(0, 10);
}

export default function OutbreaksPage() {
  const [summary, setSummary] = useState<OutbreakSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<OutbreakTab>('list');
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [levelFilter, setLevelFilter] = useState<'all' | OutbreakLevel>('all');
  const [query, setQuery] = useState('');
  const [loadedTo, setLoadedTo] = useState(defaultTo);
  const [canSeeEntries, setCanSeeEntries] = useState(false);

  useEffect(() => {
    const permissions = getStoredUser()?.permissions ?? [];
    setCanSeeEntries(
      OUTBREAK_ENTRY_PERMISSIONS.some((permission) => permissions.includes(permission)),
    );
  }, []);

  async function load() {
    setLoading(true);
    try {
      setSummary(await getOutbreakSummary({ from, to }));
      setLoadedTo(to);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load outbreak signals');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredSignals = useMemo(() => {
    if (!summary) return [];
    const q = query.trim().toLowerCase();
    return summary.signals.filter((signal) => {
      const matchesLevel = levelFilter === 'all' || signal.level === levelFilter;
      const haystack = [
        signal.diseaseName,
        signal.diseaseCode,
        signal.facilityName,
        signal.wardName,
        signal.plainReason,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const matchesQuery = q.length === 0 || haystack.includes(q);
      return matchesLevel && matchesQuery;
    });
  }, [summary, levelFilter, query]);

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
          <div style={{ maxWidth: 760 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              Disease outbreak early warning
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Uses sick-child entries already saved in the system. When many
              children at the same clinic or ward get the same illness in a short
              time, this page raises a plain-language warning.
            </p>
          </div>
          <button
            className="btn"
            type="button"
            onClick={load}
            disabled={loading}
            style={{ fontSize: '0.875rem' }}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {summary ? (
          <div className="metrics-row" style={{ marginTop: 16 }}>
            <span>
              <strong>{summary.totals.assessmentsInWindow}</strong> sick entries
            </span>
            <span>
              <strong>{summary.totals.critical}</strong> urgent
            </span>
            <span>
              <strong>{summary.totals.alert}</strong> rising
            </span>
            <span>
              <strong>{summary.totals.watch}</strong> watching
            </span>
            <span>
              <strong>{summary.totals.clustersWatched}</strong> groups checked
            </span>
          </div>
        ) : null}

        {summary ? (
          <p className="muted" style={{ margin: '12px 0 0', fontSize: '0.8125rem' }}>
            Model: {summary.model.name} ({summary.model.versionLabel}).{' '}
            {summary.model.explanation}
          </p>
        ) : null}

        <div
          className="tabs"
          style={{ marginTop: 18 }}
          role="tablist"
          aria-label="Outbreak views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'list'}
            className={`tab-button ${tab === 'list' ? 'active' : ''}`}
            onClick={() => setTab('list')}
          >
            Warnings list
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'charts'}
            className={`tab-button ${tab === 'charts' ? 'active' : ''}`}
            onClick={() => setTab('charts')}
          >
            Charts · heatmap · relation
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="grid grid-4">
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="outbreak-from" style={{ fontSize: '0.8rem' }}>
              From
            </label>
            <input
              id="outbreak-from"
              className="input"
              type="date"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="outbreak-to" style={{ fontSize: '0.8rem' }}>
              To
            </label>
            <input
              id="outbreak-to"
              className="input"
              type="date"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label className="label" htmlFor="outbreak-search" style={{ fontSize: '0.8rem' }}>
              Search
            </label>
            <input
              id="outbreak-search"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              placeholder="Disease, clinic, or ward…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="outbreak-level" style={{ fontSize: '0.8rem' }}>
              Warning level
            </label>
            <select
              id="outbreak-level"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={levelFilter}
              onChange={(e) =>
                setLevelFilter(e.target.value as 'all' | OutbreakLevel)
              }
            >
              <option value="all">Any level</option>
              <option value="critical">Urgent attention</option>
              <option value="alert">Rising cases</option>
              <option value="watch">Keep watching</option>
              <option value="normal">Usual level</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0, alignSelf: 'end' }}>
            <button
              className="btn secondary"
              type="button"
              onClick={load}
              disabled={loading}
              style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
            >
              Apply dates
            </button>
          </div>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      {tab === 'charts' ? (
        loading || !summary ? (
          <div className="card" style={{ padding: 18 }}>
            <p className="muted" style={{ margin: 0 }}>
              {loading ? 'Loading charts…' : 'No data yet.'}
            </p>
          </div>
        ) : (
          <OutbreakCharts summary={summary} />
        )
      ) : (
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>
            Warnings from child entries
          </h3>
          {loading ? <p className="muted">Loading…</p> : null}
          {!loading && filteredSignals.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              {summary?.signals.length
                ? 'No rows match these filters.'
                : 'No sick-child assessments found yet. When nurses record illnesses on child profiles, warnings will appear here.'}
            </p>
          ) : null}

          <div className="campaign-list">
            {filteredSignals.map((signal) => (
              <article
                key={signal.id}
                className={`campaign-row${
                  signal.level === 'normal' ? ' is-inactive' : ''
                }`}
                style={{ gridTemplateColumns: '1fr' }}
              >
                <div className="campaign-main">
                  <div className="campaign-title-row">
                    <strong>{signal.diseaseName}</strong>
                    <span
                      className={`badge ${outbreakLevelBadge(signal.level)}`}
                    >
                      {outbreakLevelLabel(signal.level)}
                    </span>
                    <span className="badge">{signal.category}</span>
                  </div>
                  <p className="campaign-summary" style={{ WebkitLineClamp: 3 }}>
                    {signal.plainReason}
                  </p>
                  <div className="campaign-meta">
                    <span>
                      {signal.facilityName || 'Unknown clinic'}
                      {signal.wardName ? ` · ${signal.wardName}` : ''}
                    </span>
                    <span>{signal.recentCases7d} cases in 7 days</span>
                    <span>{signal.recentChildren7d} children</span>
                    <span>Usual weekly ~{signal.baselineWeekly}</span>
                    {signal.ratio != null ? (
                      <span>{signal.ratio}× usual</span>
                    ) : null}
                  </div>
                  <p
                    className="muted"
                    style={{ margin: '8px 0 0', fontSize: '0.8125rem' }}
                  >
                    What to do: {signal.advice}
                  </p>
                  {canSeeEntries ? (
                    <SignalEntries
                      key={`${signal.id}|${loadedTo}`}
                      signal={signal}
                      to={loadedTo}
                    />
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
