'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { resolveChildDisplayName } from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import { listChildProfiles, type ChildProfileSummary } from '@/lib/child-records';

function childColumnName(child: ChildProfileSummary) {
  return resolveChildDisplayName(child.fullName, {
    confirmedName: child.nameConfirmed ? child.fullName : child.childName,
    pendingFallback: 'Name pending',
  });
}

export default function ChildrenPage() {
  const [children, setChildren] = useState<ChildProfileSummary[]>([]);
  const [search, setSearch] = useState('');
  const [sexFilter, setSexFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    listChildProfiles()
      .then((data) => setChildren(data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load children'),
      )
      .finally(() => setLoading(false));
  }, []);

  const filteredChildren = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return children.filter((child) => {
      const name = childColumnName(child).toLowerCase();
      const matchesSearch =
        normalizedSearch.length === 0 ||
        name.includes(normalizedSearch) ||
        child.childName?.toLowerCase().includes(normalizedSearch) ||
        child.displayName.toLowerCase().includes(normalizedSearch) ||
        child.fullName?.toLowerCase().includes(normalizedSearch) ||
        child.systemChildId.toLowerCase().includes(normalizedSearch) ||
        child.guardianNames?.toLowerCase().includes(normalizedSearch) ||
        child.facilityName?.toLowerCase().includes(normalizedSearch) ||
        child.symptomSummary?.toLowerCase().includes(normalizedSearch);
      const matchesSex = sexFilter === 'all' || child.sex === sexFilter;
      return matchesSearch && matchesSex;
    });
  }, [children, search, sexFilter]);

  const profileCount = children.filter((child) => child.sourceType === 'profile').length;
  const encounterCaseCount = children.filter(
    (child) => child.sourceType === 'encounter',
  ).length;
  const alertCount = children.filter(
    (child) => child.activeRiskFlags || child.riskLevel === 'high',
  ).length;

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
              <h2 style={{ margin: 0 }}>Children</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Manage child profiles, guardians, growth, feeding,
                immunizations, alerts, and health records.
              </p>
            </div>
            <Link className="btn" href="/children/new">
              Create child profile
            </Link>
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total children</h3>
            <p>{loading ? '—' : children.length}</p>
          </div>
          <div className="stat">
            <h3>Profiles</h3>
            <p>{loading ? '—' : profileCount}</p>
          </div>
          <div className="stat">
            <h3>Encounter cases</h3>
            <p>{loading ? '—' : encounterCaseCount}</p>
          </div>
          <div className="stat">
            <h3>With risk flags</h3>
            <p>{loading ? '—' : alertCount}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field" style={{ gridColumn: 'span 3' }}>
              <label className="label" htmlFor="child-search">
                Search
              </label>
              <input
                id="child-search"
                className="input"
                placeholder="Name, child ID, guardian, facility, location"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="sex-filter">
                Sex
              </label>
              <select
                id="sex-filter"
                className="input"
                value={sexFilter}
                onChange={(event) => setSexFilter(event.target.value)}
              >
                <option value="all">All</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </div>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredChildren.length} of {children.length} children.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading children…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>Child</th>
                <th>DOB / Sex</th>
                <th>Facility</th>
                <th>Guardians</th>
                <th>Risk flags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredChildren.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No child profiles match these filters.
                  </td>
                </tr>
              ) : (
                filteredChildren.map((child) => (
                  <tr key={child.id}>
                    <td>
                      <Link href={`/children/${child.id}`}>{childColumnName(child)}</Link>
                      {child.motherName ? (
                        <div className="muted">Mother: {child.motherName}</div>
                      ) : null}
                    </td>
                    <td>
                      <div>
                        {child.dateOfBirth
                          ? String(child.dateOfBirth).slice(0, 10)
                          : child.ageYears !== null && child.ageYears !== undefined
                            ? `${child.ageYears} years`
                            : '—'}
                      </div>
                      <div className="muted">{child.sex || '—'}</div>
                    </td>
                    <td>{child.facilityName || '—'}</td>
                    <td>{child.guardianNames || '—'}</td>
                    <td>{child.riskLevel || child.activeRiskFlags || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link
                          className="btn secondary"
                          href={`/children/${child.id}`}
                        >
                          View
                        </Link>
                        {child.sourceType === 'profile' ? (
                          <Link
                            className="btn secondary"
                            href={`/children/${child.id}/edit`}
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    </td>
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
