'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ROLE_LABELS, type RoleCode } from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import { type AdminUser, listAdminUsers } from '@/lib/user-admin';

export default function UsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const totalUsers = users.length;
  const activeUsers = users.filter((user) => user.isActive).length;
  const inactiveUsers = totalUsers - activeUsers;
  const unassignedUsers = users.filter((user) => !user.facilityId).length;

  async function loadUsers() {
    setLoading(true);
    try {
      setUsers(await listAdminUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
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
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Users</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View users, open details, or edit records on separate pages.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn" href="/mothers/new">
                Create mother
              </Link>
              <Link className="btn secondary" href="/users/new">
                Create other user
              </Link>
            </div>
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total users</h3>
            <p>{loading ? '—' : totalUsers}</p>
          </div>
          <div className="stat">
            <h3>Active</h3>
            <p>{loading ? '—' : activeUsers}</p>
          </div>
          <div className="stat">
            <h3>Inactive</h3>
            <p>{loading ? '—' : inactiveUsers}</p>
          </div>
          <div className="stat">
            <h3>No facility</h3>
            <p>{loading ? '—' : unassignedUsers}</p>
          </div>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading users…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Facility</th>
                <th>Roles</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.fullName}</td>
                  <td>
                    <div>{user.email || '—'}</div>
                    <div className="muted">{user.phone || '—'}</div>
                  </td>
                  <td>
                    <div>{user.facilityName || '—'}</div>
                    <div className="muted">{user.languagePref}</div>
                  </td>
                  <td>
                    {user.roles.length > 0
                      ? user.roles.map((role) => (
                          <span
                            key={role}
                            className="badge"
                            style={{ marginRight: 6 }}
                          >
                            {ROLE_LABELS[role as RoleCode] || role}
                          </span>
                        ))
                      : '—'}
                  </td>
                  <td>{user.isActive ? 'Active' : 'Inactive'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Link className="btn secondary" href={`/users/${user.id}`}>
                        View
                      </Link>
                      <Link
                        className="btn secondary"
                        href={`/users/${user.id}/edit`}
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
