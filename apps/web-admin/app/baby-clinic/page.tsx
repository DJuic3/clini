'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import { listChildProfiles, type ChildProfileSummary } from '@/lib/child-records';

export default function BabyClinicPage() {
  const [children, setChildren] = useState<ChildProfileSummary[]>([]);
  const [search, setSearch] = useState('');
  const [sexFilter, setSexFilter] = useState('all');
  const [facilityFilter, setFacilityFilter] = useState('all');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('baby_clinic:manage');

  useEffect(() => {
    setLoading(true);
    listChildProfiles()
      .then((rows) => setChildren(rows.filter((row) => row.sourceType === 'profile')))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load baby clinic'),
      )
      .finally(() => setLoading(false));
  }, []);

  const facilities = useMemo(
    () =>
      Array.from(
        new Set(
          children
            .map((child) => child.facilityName)
            .filter((name): name is string => Boolean(name)),
        ),
      ).sort(),
    [children],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return children.filter((child) => {
      const matchesSex = sexFilter === 'all' || child.sex === sexFilter;
      const matchesFacility =
        facilityFilter === 'all' || child.facilityName === facilityFilter;
      const matchesSearch =
        needle.length === 0 ||
        `${child.displayName} ${child.systemChildId} ${child.motherName || ''} ${
          child.guardianNames || ''
        } ${child.facilityName || ''}`.toLowerCase().includes(needle);
      return matchesSex && matchesFacility && matchesSearch;
    });
  }, [children, facilityFilter, search, sexFilter]);

  function clearFilters() {
    setSearch('');
    setSexFilter('all');
    setFacilityFilter('all');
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
            <h2 style={{ margin: 0 }}>Baby Clinic</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Caregivers and admins keep under-5 records: growth, immunizations,
              milestones, nutrition, visits, and more.
            </p>
          </div>
          {canManage ? (
            <Link className="btn" href="/children/new">
              Register child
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
              placeholder="Name, mother, facility, ID"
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
              <option value="all">All sexes</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="facility-filter">
              Facility
            </label>
            <select
              id="facility-filter"
              className="input"
              value={facilityFilter}
              onChange={(event) => setFacilityFilter(event.target.value)}
            >
              <option value="all">All facilities</option>
              {facilities.map((facility) => (
                <option key={facility} value={facility}>
                  {facility}
                </option>
              ))}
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
          Showing {filtered.length} of {children.length} children.
        </p>
      </div>

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading baby clinic records…</p> : null}
        <table className="table">
          <thead>
            <tr>
              <th>Child</th>
              <th>Sex</th>
              <th>DOB</th>
              <th>Mother / guardian</th>
              <th>Facility</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No child profiles match these filters.
                </td>
              </tr>
            ) : (
              filtered.map((child) => (
                <tr key={child.id}>
                  <td>{child.displayName}</td>
                  <td>{child.sex || '—'}</td>
                  <td>
                    {child.dateOfBirth
                      ? String(child.dateOfBirth).slice(0, 10)
                      : '—'}
                  </td>
                  <td>{child.motherName || child.guardianNames || '—'}</td>
                  <td>{child.facilityName || '—'}</td>
                  <td>
                    <Link
                      className="btn"
                      href={`/baby-clinic/${child.id}`}
                      style={{ padding: '6px 10px' }}
                    >
                      Show
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
