'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { listProtocols, type ProtocolDocument } from '@/lib/admin-resources';

export default function ProtocolsPage() {
  const [protocols, setProtocols] = useState<ProtocolDocument[]>([]);
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('protocol:manage');

  async function load(q = '') {
    setLoading(true);
    try {
      setProtocols(await listProtocols(q));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load protocols');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(protocols.map((protocol) => protocol.category).filter(Boolean)),
      ).sort() as string[],
    [protocols],
  );

  const filteredProtocols = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return protocols.filter((protocol) => {
      const matchesQuery =
        normalizedQuery.length === 0 ||
        protocol.title.toLowerCase().includes(normalizedQuery) ||
        protocol.source.toLowerCase().includes(normalizedQuery) ||
        protocol.versionLabel.toLowerCase().includes(normalizedQuery) ||
        protocol.category?.toLowerCase().includes(normalizedQuery) ||
        protocol.contentText?.toLowerCase().includes(normalizedQuery);
      const matchesSource =
        sourceFilter === 'all' || protocol.source === sourceFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? protocol.isActive : !protocol.isActive);
      const matchesCategory =
        categoryFilter === 'all' || protocol.category === categoryFilter;

      return matchesQuery && matchesSource && matchesStatus && matchesCategory;
    });
  }, [categoryFilter, protocols, query, sourceFilter, statusFilter]);

  function clearFilters() {
    setQuery('');
    setSourceFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
  }

  return (
    <AppShell>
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
              <h2 style={{ margin: 0 }}>Clinical protocols</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View, add, and edit RAG protocol sources on separate pages.
              </p>
            </div>
            {canManage ? (
              <Link className="btn" href="/protocols/new">
                Add protocol
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total protocols</h3>
            <p>{loading ? '—' : protocols.length}</p>
          </div>
          <div className="stat">
            <h3>Active</h3>
            <p>
              {loading
                ? '—'
                : protocols.filter((protocol) => protocol.isActive).length}
            </p>
          </div>
          <div className="stat">
            <h3>Sources</h3>
            <p>
              {loading
                ? '—'
                : new Set(protocols.map((protocol) => protocol.source)).size}
            </p>
          </div>
          <div className="stat">
            <h3>Categories</h3>
            <p>{loading ? '—' : categories.length}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field">
              <label className="label" htmlFor="protocol-search">
                Search
              </label>
              <input
                id="protocol-search"
                className="input"
                placeholder="Search protocols…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="protocol-source">
                Source
              </label>
              <select
                id="protocol-source"
                className="input"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <option value="all">All sources</option>
                <option value="WHO">WHO</option>
                <option value="MOHCC">MOHCC</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="protocol-status">
                Status
              </label>
              <select
                id="protocol-status"
                className="input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="protocol-category">
                Category
              </label>
              <select
                id="protocol-category"
                className="input"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button className="btn secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredProtocols.length} of {protocols.length} protocols.
          </p>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Clinical protocols (RAG sources)</h2>
          <p className="muted">
            Zimbabwe MOHCC and WHO guidance used for context-aware triage
            recommendations.
          </p>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading protocols…</p> : null}
          <div className="grid">
            {!loading && filteredProtocols.length === 0 ? (
              <p className="muted">No protocols match these filters.</p>
            ) : null}
            {filteredProtocols.map((protocol) => (
              <div
                key={protocol.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  padding: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0 0 6px' }}>{protocol.title}</h3>
                    <p className="muted" style={{ marginTop: 0 }}>
                      {protocol.source} · {protocol.versionLabel} ·{' '}
                      {protocol.category}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="btn secondary"
                      href={`/protocols/${protocol.id}`}
                    >
                      View
                    </Link>
                    {canManage ? (
                      <Link
                        className="btn secondary"
                        href={`/protocols/${protocol.id}/edit`}
                      >
                        Edit
                      </Link>
                    ) : null}
                  </div>
                </div>
                <p style={{ marginBottom: 0 }}>{protocol.contentText}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
