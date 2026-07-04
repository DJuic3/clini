'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { type Facility, listFacilities } from '@/lib/admin-resources';

export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [wardFilter, setWardFilter] = useState('all');

  async function load() {
    setLoading(true);
    try {
      setFacilities(await listFacilities());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load facilities');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const districts = useMemo(
    () => Array.from(new Set(facilities.map((facility) => facility.district))).sort(),
    [facilities],
  );
  const wards = useMemo(
    () =>
      Array.from(new Set(facilities.map((facility) => facility.ward).filter(Boolean))).sort() as string[],
    [facilities],
  );
  const filteredFacilities = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return facilities.filter((facility) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        facility.name.toLowerCase().includes(normalizedSearch) ||
        facility.code.toLowerCase().includes(normalizedSearch) ||
        facility.district.toLowerCase().includes(normalizedSearch) ||
        facility.ward?.toLowerCase().includes(normalizedSearch) ||
        facility.address?.toLowerCase().includes(normalizedSearch);
      const matchesDistrict =
        districtFilter === 'all' || facility.district === districtFilter;
      const matchesWard = wardFilter === 'all' || facility.ward === wardFilter;

      return matchesSearch && matchesDistrict && matchesWard;
    });
  }, [districtFilter, facilities, search, wardFilter]);

  function clearFilters() {
    setSearch('');
    setDistrictFilter('all');
    setWardFilter('all');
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
              <h2 style={{ margin: 0 }}>Facilities</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View, create, and edit facility records on separate pages.
              </p>
            </div>
            <Link className="btn" href="/facilities/new">
              Create facility
            </Link>
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total facilities</h3>
            <p>{loading ? '—' : facilities.length}</p>
          </div>
          <div className="stat">
            <h3>Districts</h3>
            <p>
              {loading
                ? '—'
                : new Set(facilities.map((facility) => facility.district)).size}
            </p>
          </div>
          <div className="stat">
            <h3>With ward</h3>
            <p>{loading ? '—' : facilities.filter((facility) => facility.ward).length}</p>
          </div>
          <div className="stat">
            <h3>With address</h3>
            <p>
              {loading
                ? '—'
                : facilities.filter((facility) => facility.address).length}
            </p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label" htmlFor="facility-search">
                Search
              </label>
              <input
                id="facility-search"
                className="input"
                placeholder="Name, code, district, ward, address"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="district-filter">
                District
              </label>
              <select
                id="district-filter"
                className="input"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
              >
                <option value="all">All districts</option>
                {districts.map((district) => (
                  <option key={district} value={district}>
                    {district}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="ward-filter">
                Ward
              </label>
              <select
                id="ward-filter"
                className="input"
                value={wardFilter}
                onChange={(e) => setWardFilter(e.target.value)}
              >
                <option value="all">All wards</option>
                {wards.map((ward) => (
                  <option key={ward} value={ward}>
                    {ward}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button className="btn secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredFacilities.length} of {facilities.length} facilities.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading facilities…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Code</th>
                <th>District</th>
                <th>Ward</th>
                <th>Address</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredFacilities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="muted">
                    No facilities match these filters.
                  </td>
                </tr>
              ) : (
                filteredFacilities.map((facility) => (
                  <tr key={facility.id}>
                    <td>{facility.name}</td>
                    <td>{facility.code}</td>
                    <td>{facility.district}</td>
                    <td>{facility.ward || '—'}</td>
                    <td>{facility.address || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link
                          className="btn secondary"
                          href={`/facilities/${facility.id}`}
                        >
                          View
                        </Link>
                        <Link
                          className="btn secondary"
                          href={`/facilities/${facility.id}/edit`}
                        >
                          Edit
                        </Link>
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
