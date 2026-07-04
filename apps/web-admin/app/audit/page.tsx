'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface AuditRow {
  id: number;
  user_id: number | null;
  user_name: string | null;
  action: string;
  resource_type: string | null;
  resource_id: number | null;
  metadata_json: string | Record<string, unknown> | null;
  created_at: string;
}

function formatMetadata(value: AuditRow['metadata_json']) {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [resourceFilter, setResourceFilter] = useState('all');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ logs: AuditRow[] }>('/audit')
      .then((data) => setLogs(data.logs))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load audit logs'),
      )
      .finally(() => setLoading(false));
  }, []);

  const actions = useMemo(
    () => Array.from(new Set(logs.map((log) => log.action))).sort(),
    [logs],
  );
  const resourceTypes = useMemo(
    () =>
      Array.from(
        new Set(logs.map((log) => log.resource_type).filter(Boolean)),
      ).sort() as string[],
    [logs],
  );
  const filteredLogs = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return logs.filter((log) => {
      const metadata = formatMetadata(log.metadata_json).toLowerCase();
      const resource = `${log.resource_type || ''} ${log.resource_id || ''}`;
      const matchesSearch =
        normalizedSearch.length === 0 ||
        String(log.id).includes(normalizedSearch) ||
        String(log.user_id || '').includes(normalizedSearch) ||
        log.user_name?.toLowerCase().includes(normalizedSearch) ||
        log.action.toLowerCase().includes(normalizedSearch) ||
        resource.toLowerCase().includes(normalizedSearch) ||
        metadata.includes(normalizedSearch);
      const matchesAction = actionFilter === 'all' || log.action === actionFilter;
      const matchesResource =
        resourceFilter === 'all' || log.resource_type === resourceFilter;

      return matchesSearch && matchesAction && matchesResource;
    });
  }, [actionFilter, logs, resourceFilter, search]);

  function clearFilters() {
    setSearch('');
    setActionFilter('all');
    setResourceFilter('all');
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Audit logs</h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            Recent security, administration, and clinical workflow activity.
          </p>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total logs</h3>
            <p>{loading ? '—' : logs.length}</p>
          </div>
          <div className="stat">
            <h3>Actions</h3>
            <p>{loading ? '—' : actions.length}</p>
          </div>
          <div className="stat">
            <h3>Resource types</h3>
            <p>{loading ? '—' : resourceTypes.length}</p>
          </div>
          <div className="stat">
            <h3>System logs</h3>
            <p>{loading ? '—' : logs.filter((log) => !log.user_id).length}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label" htmlFor="audit-search">
                Search
              </label>
              <input
                id="audit-search"
                className="input"
                placeholder="User, action, resource, metadata"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="audit-action-filter">
                Action
              </label>
              <select
                id="audit-action-filter"
                className="input"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              >
                <option value="all">All actions</option>
                {actions.map((action) => (
                  <option key={action} value={action}>
                    {action}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="audit-resource-filter">
                Resource
              </label>
              <select
                id="audit-resource-filter"
                className="input"
                value={resourceFilter}
                onChange={(e) => setResourceFilter(e.target.value)}
              >
                <option value="all">All resources</option>
                {resourceTypes.map((resource) => (
                  <option key={resource} value={resource}>
                    {resource}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button className="btn secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredLogs.length} of {logs.length} audit logs.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading audit logs…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Metadata</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No audit logs match these filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <Link href={`/audit/${log.id}`}>
                        {new Date(log.created_at).toLocaleString()}
                      </Link>
                    </td>
                    <td>{log.user_name || `User ${log.user_id || 'system'}`}</td>
                    <td>{log.action}</td>
                    <td>
                      {log.resource_type || '—'}
                      {log.resource_id ? ` #${log.resource_id}` : ''}
                    </td>
                    <td className="muted">{formatMetadata(log.metadata_json)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
