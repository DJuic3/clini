'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { listProtocols, type ProtocolDocument } from '@/lib/admin-resources';

const PAGE_SIZE_OPTIONS = [10, 20, 50];

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function ProtocolsPage() {
  const [protocols, setProtocols] = useState<ProtocolDocument[]>([]);
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('protocol:manage');

  async function load() {
    setLoading(true);
    try {
      setProtocols(await listProtocols());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load protocols');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [query, sourceFilter, statusFilter, categoryFilter, pageSize]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(protocols.map((protocol) => protocol.category).filter(Boolean)),
      ).sort() as string[],
    [protocols],
  );

  const sources = useMemo(
    () => Array.from(new Set(protocols.map((protocol) => protocol.source))).sort(),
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

  const totalPages = Math.max(1, Math.ceil(filteredProtocols.length / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const paginatedProtocols = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredProtocols.slice(start, start + pageSize);
  }, [filteredProtocols, page, pageSize]);

  const pageNumbers = useMemo(() => {
    const maxButtons = 5;
    let start = Math.max(1, page - Math.floor(maxButtons / 2));
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, totalPages]);

  const activeCount = protocols.filter((protocol) => protocol.isActive).length;
  const rangeStart =
    filteredProtocols.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, filteredProtocols.length);

  function clearFilters() {
    setQuery('');
    setSourceFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
  }

  return (
    <AppShell>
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
              <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
                Clinical protocols
              </h2>
              <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                MOHCC and WHO guidance used for triage recommendations.
              </p>
            </div>
            {canManage ? (
              <Link className="btn" href="/protocols/new" style={{ fontSize: '0.875rem' }}>
                Add protocol
              </Link>
            ) : null}
          </div>

          <div className="metrics-row" style={{ marginTop: 16 }}>
            <span>
              <strong>{loading ? '—' : protocols.length}</strong> total
            </span>
            <span>
              <strong>{loading ? '—' : activeCount}</strong> active
            </span>
            <span>
              <strong>{loading ? '—' : sources.length}</strong> sources
            </span>
            <span>
              <strong>{loading ? '—' : categories.length}</strong> categories
            </span>
            <span>
              <strong>{loading ? '—' : filteredProtocols.length}</strong> matching
            </span>
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <div className="grid grid-4" style={{ marginBottom: 12 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="protocol-search" style={{ fontSize: '0.8rem' }}>
                Search
              </label>
              <input
                id="protocol-search"
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                placeholder="Title, source, category, content…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="protocol-source" style={{ fontSize: '0.8rem' }}>
                Source
              </label>
              <select
                id="protocol-source"
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <option value="all">All sources</option>
                {sources.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="protocol-status" style={{ fontSize: '0.8rem' }}>
                Status
              </label>
              <select
                id="protocol-status"
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="protocol-category" style={{ fontSize: '0.8rem' }}>
                Category
              </label>
              <select
                id="protocol-category"
                className="input"
                style={{ fontSize: '0.875rem', padding: '8px 10px' }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {titleize(category)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className="btn secondary"
              type="button"
              onClick={clearFilters}
              style={{ fontSize: '0.8125rem', padding: '8px 12px' }}
            >
              Clear filters
            </button>
            <p className="muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
              Showing {rangeStart}–{rangeEnd} of {filteredProtocols.length}
              {filteredProtocols.length !== protocols.length
                ? ` (${protocols.length} total)`
                : ''}
            </p>
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted" style={{ fontSize: '0.875rem' }}>Loading protocols…</p> : null}

          {!loading && filteredProtocols.length === 0 ? (
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              No protocols match these filters.
            </p>
          ) : null}

          {!loading && filteredProtocols.length > 0 ? (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table className="table table-compact">
                  <thead>
                    <tr>
                      <th>Protocol</th>
                      <th>Source</th>
                      <th>Version</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Preview</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedProtocols.map((protocol) => (
                      <tr key={protocol.id}>
                        <td style={{ minWidth: 180 }}>
                          <Link
                            className="protocol-title-link"
                            href={`/protocols/${protocol.id}`}
                          >
                            {protocol.title}
                          </Link>
                        </td>
                        <td>{protocol.source}</td>
                        <td>{protocol.versionLabel}</td>
                        <td>
                          {protocol.category ? titleize(protocol.category) : '—'}
                        </td>
                        <td>
                          <span
                            className={`badge ${protocol.isActive ? 'low' : ''}`}
                            style={
                              protocol.isActive
                                ? undefined
                                : { background: '#f2f4f7', color: 'var(--muted)' }
                            }
                          >
                            {protocol.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <p className="protocol-preview" style={{ margin: 0 }}>
                            {protocol.contentText || '—'}
                          </p>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <Link
                              className="btn secondary"
                              href={`/protocols/${protocol.id}`}
                              style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                            >
                              View
                            </Link>
                            {canManage ? (
                              <Link
                                className="btn secondary"
                                href={`/protocols/${protocol.id}/edit`}
                                style={{ fontSize: '0.75rem', padding: '6px 10px' }}
                              >
                                Edit
                              </Link>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pagination-bar">
                <div className="pagination-size">
                  <label htmlFor="protocol-page-size">Rows per page</label>
                  <select
                    id="protocol-page-size"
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
      </div>
    </AppShell>
  );
}
