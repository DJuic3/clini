'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { type Facility, listFacilities } from '@/lib/admin-resources';

export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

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
              {facilities.map((facility) => (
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
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
