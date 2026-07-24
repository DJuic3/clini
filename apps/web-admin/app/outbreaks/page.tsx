'use client';

import { useEffect, useMemo, useState } from 'react';
import OutbreakCharts from '@/components/OutbreakCharts';
import {
  getOutbreakSummary,
  outbreakLevelBadge,
  outbreakLevelLabel,
  type OutbreakLevel,
  type OutbreakSummary,
} from '@/lib/outbreaks';

type OutbreakTab = 'list' | 'charts';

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

  async function load() {
    setLoading(true);
    try {
      setSummary(await getOutbreakSummary({ from, to }));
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
            Charts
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
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
