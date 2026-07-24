'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import ModelCharts from '@/components/ModelCharts';
import { getStoredUser } from '@/lib/api';
import {
  type FlRound,
  listModels,
  type ModelType,
  type ModelVersion,
  registerLatestFlRound,
} from '@/lib/admin-resources';

type ModelsTab = 'list' | 'charts';

const MODEL_TYPE_INFO: Record<
  ModelType,
  { label: string; short: string; help: string }
> = {
  risk: {
    label: 'Risk scoring',
    short: 'Risk',
    help: 'Estimates how urgent a child’s illness may be during triage.',
  },
  nlp: {
    label: 'Symptom language',
    short: 'Language',
    help: 'Reads what caregivers say or type and picks out symptoms.',
  },
  embedding: {
    label: 'Guidance matching',
    short: 'Guidance',
    help: 'Finds the most relevant clinical guidance for a question.',
  },
  outbreak: {
    label: 'Outbreak early warning',
    short: 'Outbreak',
    help: 'Watches sick-child entries across clinics to spot a rising disease pattern.',
  },
};

function modelTypeInfo(type: string) {
  return (
    MODEL_TYPE_INFO[type as ModelType] || {
      label: type,
      short: type,
      help: 'Custom model type.',
    }
  );
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseMetrics(value: FlRound['metricsJson']) {
  if (!value) return null;
  if (typeof value === 'object') return value as Record<string, unknown>;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function formatScore(value: number | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  const pct = Math.round(value * 100);
  let quality = 'Needs review';
  if (pct >= 80) quality = 'Strong';
  else if (pct >= 65) quality = 'Fair';
  else if (pct >= 50) quality = 'Weak';
  return { pct, quality };
}

function roundStatusLabel(status: string) {
  const map: Record<string, string> = {
    completed: 'Completed',
    complete: 'Completed',
    running: 'In progress',
    pending: 'Waiting',
    failed: 'Failed',
    registered: 'Saved to registry',
  };
  return map[status.toLowerCase()] || titleize(status);
}

function roundStatusBadge(status: string) {
  const key = status.toLowerCase();
  if (key.includes('fail')) return 'high';
  if (key.includes('complete') || key.includes('register')) return 'ok';
  if (key.includes('run') || key.includes('pend')) return 'warn';
  return '';
}

export default function ModelsPage() {
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [flRounds, setFlRounds] = useState<FlRound[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roundStatusFilter, setRoundStatusFilter] = useState('all');
  const [tab, setTab] = useState<ModelsTab>('list');
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('model:manage');
  const activeModels = models.filter((model) => model.isActive).length;

  useEffect(() => {
    if (menuOpenId == null) return;

    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpenId(null);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpenId(null);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpenId]);

  async function load() {
    setLoading(true);
    try {
      const data = await listModels();
      setModels(data.models);
      setFlRounds(data.flRounds);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const modelTypes = useMemo(
    () => Array.from(new Set(models.map((model) => model.modelType))).sort(),
    [models],
  );
  const roundStatuses = useMemo(
    () => Array.from(new Set(flRounds.map((round) => round.status))).sort(),
    [flRounds],
  );

  const filteredModels = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return models.filter((model) => {
      const typeInfo = modelTypeInfo(model.modelType);
      const matchesSearch =
        normalizedSearch.length === 0 ||
        model.name.toLowerCase().includes(normalizedSearch) ||
        model.versionLabel.toLowerCase().includes(normalizedSearch) ||
        model.modelType.toLowerCase().includes(normalizedSearch) ||
        typeInfo.label.toLowerCase().includes(normalizedSearch) ||
        model.notes?.toLowerCase().includes(normalizedSearch);
      const matchesType = typeFilter === 'all' || model.modelType === typeFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? model.isActive : !model.isActive);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [models, search, statusFilter, typeFilter]);

  const filteredRounds = useMemo(
    () =>
      flRounds.filter(
        (round) =>
          roundStatusFilter === 'all' || round.status === roundStatusFilter,
      ),
    [flRounds, roundStatusFilter],
  );

  const filtersActive =
    search.trim().length > 0 ||
    typeFilter !== 'all' ||
    statusFilter !== 'all';

  function clearFilters() {
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
  }

  async function onRegisterLatestRound() {
    setRegistering(true);
    setError('');
    setMessage('');
    try {
      const result = await registerLatestFlRound();
      setMessage(
        `Saved clinic learning update #${result.roundNumber} as version ${result.versionLabel}. ${result.participants} clinics took part.`,
      );
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save the latest clinic learning update',
      );
    } finally {
      setRegistering(false);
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
          <div style={{ maxWidth: 720 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              AI helpers
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              These are the versions of AI tools used during triage. A version
              marked <strong style={{ color: 'var(--ink)' }}>In use now</strong>{' '}
              is the one currently used in the app. Older versions can stay
              listed for history.
            </p>
          </div>
          {canManage ? (
            <Link
              className="btn"
              href="/models/new"
              style={{ fontSize: '0.875rem' }}
            >
              Add model version
            </Link>
          ) : null}
        </div>

        <div className="metrics-row" style={{ marginTop: 16 }}>
          <span>
            <strong>{loading ? '—' : models.length}</strong> versions
          </span>
          <span>
            <strong>{loading ? '—' : activeModels}</strong> in use now
          </span>
          <span>
            <strong>{loading ? '—' : models.length - activeModels}</strong>{' '}
            not in use
          </span>
          <span>
            <strong>{loading ? '—' : flRounds.length}</strong> clinic updates
          </span>
          <span>
            <strong>{loading ? '—' : filteredModels.length}</strong> matching
          </span>
        </div>

        <div
          className="tabs"
          style={{ marginTop: 18 }}
          role="tablist"
          aria-label="AI helpers views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'list'}
            className={`tab-button ${tab === 'list' ? 'active' : ''}`}
            onClick={() => setTab('list')}
          >
            List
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

      {error ? <p className="error">{error}</p> : null}
      {message ? (
        <p
          className="muted"
          style={{
            margin: 0,
            padding: '12px 14px',
            borderRadius: 12,
            background: '#d1fadf',
            color: 'var(--ok)',
            fontWeight: 600,
          }}
        >
          {message}
        </p>
      ) : null}

      {tab === 'charts' ? (
        loading ? (
          <div className="card" style={{ padding: 18 }}>
            <p className="muted" style={{ margin: 0 }}>
              Loading charts…
            </p>
          </div>
        ) : (
          <ModelCharts models={models} flRounds={flRounds} />
        )
      ) : (
        <>
      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 10px', fontSize: '1rem' }}>
          What each type does
        </h3>
        <div className="grid grid-4" style={{ gap: 10 }}>
          {(Object.keys(MODEL_TYPE_INFO) as ModelType[]).map((type) => {
            const info = MODEL_TYPE_INFO[type];
            return (
              <div
                key={type}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 12,
                  background: '#f7fbf9',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  {info.label}
                </div>
                <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
                  {info.help}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div className="grid grid-4" style={{ marginBottom: 12 }}>
          <div className="field" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label
              className="label"
              htmlFor="model-search"
              style={{ fontSize: '0.8rem' }}
            >
              Search
            </label>
            <input
              id="model-search"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              placeholder="Name, version, or notes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="model-type-filter"
              style={{ fontSize: '0.8rem' }}
            >
              Type
            </label>
            <select
              id="model-type-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">All types</option>
              {modelTypes.map((type) => (
                <option key={type} value={type}>
                  {modelTypeInfo(type).label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label
              className="label"
              htmlFor="model-status-filter"
              style={{ fontSize: '0.8rem' }}
            >
              In use?
            </label>
            <select
              id="model-status-filter"
              className="input"
              style={{ fontSize: '0.875rem', padding: '8px 10px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Any</option>
              <option value="active">In use now</option>
              <option value="inactive">Not in use</option>
            </select>
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
          }}
        >
          <button
            className="btn secondary"
            type="button"
            onClick={clearFilters}
            disabled={!filtersActive}
            style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
          >
            Clear filters
          </button>
          <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
            Showing {filteredModels.length} of {models.length} versions
          </p>
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Model versions</h3>
        {loading ? <p className="muted">Loading…</p> : null}
        {!loading && filteredModels.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {models.length === 0
              ? 'No AI helpers registered yet.'
              : 'No versions match these filters.'}
          </p>
        ) : null}

        <div className="campaign-list">
          {filteredModels.map((model) => {
            const typeInfo = modelTypeInfo(model.modelType);
            return (
              <article
                key={model.id}
                className={`campaign-row${model.isActive ? '' : ' is-inactive'}`}
                style={{ gridTemplateColumns: '1fr auto' }}
              >
                <div className="campaign-main">
                  <div className="campaign-title-row">
                    <strong>{model.name}</strong>
                    <span
                      className={`badge ${model.isActive ? 'ok' : 'warn'}`}
                    >
                      {model.isActive ? 'In use now' : 'Not in use'}
                    </span>
                    <span className="badge">{typeInfo.short}</span>
                    <span className="badge">v{model.versionLabel}</span>
                  </div>
                  <p className="campaign-summary" style={{ WebkitLineClamp: 2 }}>
                    {typeInfo.help}
                    {model.notes ? ` ${model.notes}` : ''}
                  </p>
                  <div className="campaign-meta">
                    <span>Type: {typeInfo.label}</span>
                    <span>
                      Added {new Date(model.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div
                  className="campaign-actions"
                  ref={menuOpenId === model.id ? menuRef : undefined}
                >
                  <div className="menu-dropdown">
                    <button
                      className="btn secondary"
                      type="button"
                      aria-expanded={menuOpenId === model.id}
                      aria-haspopup="menu"
                      onClick={() =>
                        setMenuOpenId((current) =>
                          current === model.id ? null : model.id,
                        )
                      }
                    >
                      Actions ▾
                    </button>
                    {menuOpenId === model.id ? (
                      <div className="menu-dropdown__panel" role="menu">
                        <Link
                          role="menuitem"
                          href={`/models/${model.id}`}
                          onClick={() => setMenuOpenId(null)}
                          style={{
                            display: 'block',
                            padding: '9px 12px',
                            borderRadius: 8,
                            fontWeight: 600,
                            fontSize: '0.875rem',
                          }}
                        >
                          View details
                        </Link>
                        {canManage ? (
                          <Link
                            role="menuitem"
                            href={`/models/${model.id}/edit`}
                            onClick={() => setMenuOpenId(null)}
                            style={{
                              display: 'block',
                              padding: '9px 12px',
                              borderRadius: 8,
                              fontWeight: 600,
                              fontSize: '0.875rem',
                            }}
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="card" style={{ padding: 18 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          <div style={{ maxWidth: 720 }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>
              Clinic learning updates
            </h3>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Clinics can improve the risk helper using their own cases. Only
              learning updates are shared — patient records stay at each clinic.
              After an update finishes, save it here so staff can turn it on.
            </p>
          </div>
          {canManage ? (
            <button
              className="btn"
              type="button"
              disabled={registering}
              onClick={onRegisterLatestRound}
              style={{ fontSize: '0.875rem' }}
            >
              {registering ? 'Saving…' : 'Save latest clinic update'}
            </button>
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <label
            className="label"
            htmlFor="round-status-filter"
            style={{ margin: 0, fontSize: '0.8rem' }}
          >
            Update status
          </label>
          <select
            id="round-status-filter"
            className="input"
            style={{
              width: 'auto',
              minWidth: 180,
              fontSize: '0.875rem',
              padding: '8px 10px',
            }}
            value={roundStatusFilter}
            onChange={(e) => setRoundStatusFilter(e.target.value)}
          >
            <option value="all">Any status</option>
            {roundStatuses.map((status) => (
              <option key={status} value={status}>
                {roundStatusLabel(status)}
              </option>
            ))}
          </select>
          <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
            Showing {filteredRounds.length} of {flRounds.length}
          </p>
        </div>

        {!loading && filteredRounds.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {flRounds.length === 0
              ? 'No clinic learning updates yet.'
              : 'No updates match this status.'}
          </p>
        ) : null}

        <div className="campaign-list">
          {filteredRounds.map((round) => {
            const metrics = parseMetrics(round.metricsJson);
            const fed = metrics?.federated as { macro_f1?: number } | undefined;
            const score = formatScore(fed?.macro_f1);
            const badgeClass = roundStatusBadge(round.status);

            return (
              <article
                key={round.id}
                className="campaign-row"
                style={{ gridTemplateColumns: '1fr' }}
              >
                <div className="campaign-main">
                  <div className="campaign-title-row">
                    <strong>Update #{round.roundNumber}</strong>
                    <span className={`badge ${badgeClass}`.trim()}>
                      {roundStatusLabel(round.status)}
                    </span>
                    {score ? (
                      <span
                        className={`badge ${
                          score.pct >= 65 ? 'ok' : 'warn'
                        }`}
                      >
                        Quality {score.pct}% · {score.quality}
                      </span>
                    ) : null}
                  </div>
                  <div className="campaign-meta">
                    <span>
                      Model: {round.modelName || '—'}
                      {round.versionLabel ? ` (v${round.versionLabel})` : ''}
                    </span>
                    <span>
                      {round.participants} clinic
                      {round.participants === 1 ? '' : 's'} joined
                    </span>
                    <span>
                      {new Date(round.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {score ? (
                    <p
                      className="muted"
                      style={{ margin: '8px 0 0', fontSize: '0.8125rem' }}
                    >
                      Quality score is a simple accuracy check (higher is
                      better). It does not replace clinical judgment.
                    </p>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
