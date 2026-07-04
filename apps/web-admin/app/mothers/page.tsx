'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { type AdminUser, listAdminUsers } from '@/lib/user-admin';

function motherChildHref(mother: AdminUser) {
  const params = new URLSearchParams({
    motherUserId: String(mother.id),
    motherName: mother.fullName,
  });
  return `/children/new?${params.toString()}`;
}

export default function MothersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listAdminUsers()
      .then(setUsers)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load mothers'),
      )
      .finally(() => setLoading(false));
  }, []);

  const mothers = useMemo(
    () =>
      users
        .filter((user) => user.roles.includes('mother'))
        .filter((mother) => {
          const text = `${mother.fullName} ${mother.phone || ''} ${
            mother.email || ''
          } ${mother.facilityName || ''}`.toLowerCase();
          return text.includes(search.toLowerCase());
        }),
    [search, users],
  );

  const activeMothers = mothers.filter((mother) => mother.isActive).length;
  const withFacility = mothers.filter((mother) => mother.facilityId).length;

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <div
            style={{
              alignItems: 'center',
              display: 'flex',
              gap: 12,
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Mothers</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Create mother profiles and add child records linked to them.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn" href="/mothers/new">
                Create mother
              </Link>
              <Link className="btn secondary" href="/children/new">
                Create child without mother
              </Link>
            </div>
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Mothers</h3>
            <p>{loading ? '—' : mothers.length}</p>
          </div>
          <div className="stat">
            <h3>Active</h3>
            <p>{loading ? '—' : activeMothers}</p>
          </div>
          <div className="stat">
            <h3>With facility</h3>
            <p>{loading ? '—' : withFacility}</p>
          </div>
          <div className="stat">
            <h3>Need review</h3>
            <p>{loading ? '—' : mothers.length - activeMothers}</p>
          </div>
        </div>

        <div className="card">
          <div className="filters">
            <input
              className="input"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search mothers by name, phone, email, or facility"
            />
          </div>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading mothers…</p> : null}
          {!loading && mothers.length === 0 ? (
            <p className="muted">No mothers found. Create the first mother profile.</p>
          ) : null}
          {mothers.length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Mother</th>
                  <th>Contact</th>
                  <th>Facility</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {mothers.map((mother) => (
                  <tr key={mother.id}>
                    <td>{mother.fullName}</td>
                    <td>
                      <div>{mother.phone || '—'}</div>
                      <div className="muted">{mother.email || '—'}</div>
                    </td>
                    <td>{mother.facilityName || '—'}</td>
                    <td>{mother.isActive ? 'Active' : 'Inactive'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link className="btn secondary" href={`/users/${mother.id}`}>
                          View mother
                        </Link>
                        <Link className="btn" href={motherChildHref(mother)}>
                          Add child
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
