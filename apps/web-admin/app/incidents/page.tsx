'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  listIncidents,
  titleizeIncident,
  type IncidentRow,
} from '@/lib/incidents';

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('incident:create');
  const canEdit =
    user?.permissions.includes('incident:update') ||
    user?.permissions.includes('incident:create');

  useEffect(() => {
    setLoading(true);
    listIncidents()
      .then(setIncidents)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load incidents'),
      )
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return incidents.filter((incident) => {
      const matchesCategory =
        categoryFilter === 'all' || incident.category === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' || incident.status === statusFilter;
      const matchesSearch =
        needle.length === 0 ||
        String(incident.id).includes(needle) ||
        incident.title.toLowerCase().includes(needle) ||
        (incident.mother_name || '').toLowerCase().includes(needle) ||
        (incident.child_name || '').toLowerCase().includes(needle);
      return matchesCategory && matchesStatus && matchesSearch;
    });
  }, [categoryFilter, incidents, search, statusFilter]);

  function clearFilters() {
    setSearch('');
    setCategoryFilter('all');
    setStatusFilter('all');
  }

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
            <h2 style={{ margin: 0 }}>Clinical incidents</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Mobile SOS and assistance requests, pregnancy complications,
              sicknesses, predictions, and child-health events.
            </p>
          </div>
          {canCreate ? (
            <Link className="btn" href="/incidents/new">
              Create incident
            </Link>
          ) : null}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Filters</h2>
        <div className="grid grid-4">
          <div className="field" style={{ gridColumn: 'span 2' }}>
            <label className="label" htmlFor="search">
              Search
            </label>
            <input
              id="search"
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title, mother, child, ID"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="category">
              Category
            </label>
            <select
              id="category"
              className="input"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              <option value="assistance_request">SOS / assistance</option>
              <option value="domestic_abuse">Safety / abuse report</option>
              <option value="pregnancy_complication">Pregnancy complication</option>
              <option value="sickness">Sickness</option>
              <option value="prediction">Prediction</option>
              <option value="child_health">Child health</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="status">
              Status
            </label>
            <select
              id="status"
              className="input"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="monitoring">Monitoring</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
          <div
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'flex-end',
              paddingBottom: 14,
            }}
          >
            <button className="btn secondary" type="button" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          Showing {filtered.length} of {incidents.length} incidents.
        </p>
      </div>

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading incidents…</p> : null}
        <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Title</th>
                <th>Category</th>
                <th>Severity</th>
                <th>Mother</th>
                <th>Status</th>
                <th>Response</th>
                <th>Occurred</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="muted">
                    No incidents match these filters.
                  </td>
                </tr>
              ) : (
                filtered.map((incident) => {
                  const isSos =
                    incident.category === 'assistance_request' &&
                    (incident.severity === 'critical' ||
                      incident.title.toLowerCase().includes('sos'));
                  return (
                  <tr key={incident.id}>
                    <td>
                      <Link href={`/incidents/${incident.id}`}>#{incident.id}</Link>
                    </td>
                    <td>
                      {isSos ? (
                        <span className="badge critical" style={{ marginRight: 8 }}>
                          SOS
                        </span>
                      ) : null}
                      {incident.title}
                    </td>
                    <td>
                      {isSos
                        ? 'SOS / assistance'
                        : titleizeIncident(incident.category)}
                    </td>
                    <td>
                      <span className={`badge ${incident.severity}`}>
                        {incident.severity}
                      </span>
                    </td>
                    <td>{incident.mother_name?.trim() || '—'}</td>
                    <td>{titleizeIncident(incident.status)}</td>
                    <td>
                      {incident.ambulance_requested_at
                        ? 'Ambulance requested'
                        : incident.caregiver_dispatched_at
                          ? `Caregiver: ${incident.caregiver_name || 'en route'}`
                          : 'Awaiting dispatch'}
                    </td>
                    <td>{new Date(incident.occurred_at).toLocaleString()}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link
                          className="btn secondary"
                          href={`/incidents/${incident.id}`}
                          style={{ padding: '6px 10px' }}
                        >
                          View
                        </Link>
                        {canEdit ? (
                          <Link
                            className="btn"
                            href={`/incidents/${incident.id}/edit`}
                            style={{ padding: '6px 10px' }}
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
        </table>
      </div>
    </div>
  );
}
