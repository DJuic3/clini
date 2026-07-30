'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  CARE_TIP_CATEGORIES,
  titleizeCareTip,
} from '@/components/CareTipForm';
import {
  deleteCareTip,
  listCareTips,
  notifyCareTip,
  updateCareTip,
  type CareTip,
} from '@/lib/careTips';

export default function CareTipsListPage() {
  const [tips, setTips] = useState<CareTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  async function load() {
    setLoading(true);
    try {
      const rows = await listCareTips();
      setTips(rows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load care tips');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tips.filter((tip) => {
      if (categoryFilter !== 'all' && tip.category !== categoryFilter) return false;
      if (statusFilter === 'active' && !tip.isActive) return false;
      if (statusFilter === 'inactive' && tip.isActive) return false;
      if (!q) return true;
      return (
        tip.title.toLowerCase().includes(q) ||
        (tip.summary || '').toLowerCase().includes(q) ||
        tip.body.toLowerCase().includes(q)
      );
    });
  }, [tips, categoryFilter, statusFilter, search]);

  async function onToggleActive(tip: CareTip) {
    try {
      await updateCareTip(tip.id, { isActive: !tip.isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tip');
    }
  }

  async function onNotify(tip: CareTip) {
    if (
      !window.confirm(
        `Send “${tip.title}” to ${titleizeCareTip(tip.audience)} accounts now?`,
      )
    ) {
      return;
    }
    try {
      const result = await notifyCareTip(tip.id);
      window.alert(`Sent to ${result.sent} users.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to notify audience');
    }
  }

  async function onDelete(tip: CareTip) {
    if (!window.confirm(`Delete “${tip.title}”? This cannot be undone.`)) return;
    try {
      await deleteCareTip(tip.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete tip');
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
              Mother care tips
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Teach mothers how to keep children healthy and fit. Create, view,
              and edit tips on separate pages.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn secondary"
              type="button"
              onClick={() => void load()}
              disabled={loading}
              style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
            >
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
            <Link className="btn" href="/care-tips/new">
              Create tip
            </Link>
          </div>
        </div>
        <div className="metrics-row" style={{ marginTop: 16 }}>
          <span>
            <strong>{loading ? '—' : tips.length}</strong> total
          </span>
          <span>
            <strong>
              {loading ? '—' : tips.filter((tip) => tip.isActive).length}
            </strong>{' '}
            active
          </span>
          <span>
            <strong>
              {loading
                ? '—'
                : tips.filter((tip) => tip.audience === 'mother').length}
            </strong>{' '}
            for mothers
          </span>
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 16 }}>
          <p className="error" style={{ margin: 0 }}>
            {error}
          </p>
        </div>
      ) : null}

      <div className="card" style={{ padding: 18 }}>
        <div
          className="grid grid-3"
          style={{ gap: 12, marginBottom: 14, alignItems: 'end' }}
        >
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="tip-search">
              Search
            </label>
            <input
              id="tip-search"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title or content…"
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="category-filter">
              Category
            </label>
            <select
              id="category-filter"
              className="input"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All categories</option>
              {CARE_TIP_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {titleizeCareTip(category)}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="status-filter">
              Status
            </label>
            <select
              id="status-filter"
              className="input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="muted">
            No tips match these filters.{' '}
            <Link href="/care-tips/new">Create the first tip</Link>.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tip) => (
                  <tr key={tip.id}>
                    <td>
                      <Link href={`/care-tips/${tip.id}`}>
                        <strong>{tip.title}</strong>
                      </Link>
                      {tip.summary ? (
                        <div className="muted" style={{ fontSize: '0.8rem' }}>
                          {tip.summary}
                        </div>
                      ) : null}
                    </td>
                    <td>{titleizeCareTip(tip.category)}</td>
                    <td>{titleizeCareTip(tip.audience)}</td>
                    <td>{tip.isActive ? 'Active' : 'Inactive'}</td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Link
                          className="btn secondary"
                          href={`/care-tips/${tip.id}`}
                          style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                        >
                          View
                        </Link>
                        <Link
                          className="btn secondary"
                          href={`/care-tips/${tip.id}/edit`}
                          style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                        >
                          Edit
                        </Link>
                        <button
                          className="btn secondary"
                          type="button"
                          style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                          onClick={() => void onToggleActive(tip)}
                        >
                          {tip.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          className="btn secondary"
                          type="button"
                          style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                          onClick={() => void onNotify(tip)}
                          disabled={!tip.isActive}
                        >
                          Send
                        </button>
                        <button
                          className="btn secondary"
                          type="button"
                          style={{
                            fontSize: '0.75rem',
                            padding: '6px 10px',
                            color: '#b42318',
                          }}
                          onClick={() => void onDelete(tip)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
