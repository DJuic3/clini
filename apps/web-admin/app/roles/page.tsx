'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface RoleRow {
  id: number;
  code: string;
  name: string;
  description: string | null;
  permissions: string[];
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [permissionFilter, setPermissionFilter] = useState('all');

  useEffect(() => {
    setLoading(true);
    apiFetch<{ roles: RoleRow[] }>('/roles')
      .then((data) => setRoles(data.roles))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load roles'),
      )
      .finally(() => setLoading(false));
  }, []);

  const permissions = useMemo(
    () =>
      Array.from(new Set(roles.flatMap((role) => role.permissions))).sort(),
    [roles],
  );

  const filteredRoles = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return roles.filter((role) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        role.name.toLowerCase().includes(normalizedSearch) ||
        role.code.toLowerCase().includes(normalizedSearch) ||
        role.description?.toLowerCase().includes(normalizedSearch) ||
        role.permissions.some((permission) =>
          permission.toLowerCase().includes(normalizedSearch),
        );
      const matchesPermission =
        permissionFilter === 'all' || role.permissions.includes(permissionFilter);

      return matchesSearch && matchesPermission;
    });
  }, [permissionFilter, roles, search]);

  function clearFilters() {
    setSearch('');
    setPermissionFilter('all');
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Roles & permissions</h2>
          <p className="muted" style={{ marginBottom: 0 }}>
            Each role is granted explicit permissions. API routes enforce these
            rights on every request.
          </p>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total roles</h3>
            <p>{loading ? '—' : roles.length}</p>
          </div>
          <div className="stat">
            <h3>Permissions</h3>
            <p>{loading ? '—' : permissions.length}</p>
          </div>
          <div className="stat">
            <h3>Most permissions</h3>
            <p>
              {loading
                ? '—'
                : Math.max(0, ...roles.map((role) => role.permissions.length))}
            </p>
          </div>
          <div className="stat">
            <h3>Filtered roles</h3>
            <p>{loading ? '—' : filteredRoles.length}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label" htmlFor="role-search">
                Search
              </label>
              <input
                id="role-search"
                className="input"
                placeholder="Role, code, description, permission"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label" htmlFor="permission-filter">
                Permission
              </label>
              <select
                id="permission-filter"
                className="input"
                value={permissionFilter}
                onChange={(e) => setPermissionFilter(e.target.value)}
              >
                <option value="all">All permissions</option>
                {permissions.map((permission) => (
                  <option key={permission} value={permission}>
                    {permission}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button className="btn secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredRoles.length} of {roles.length} roles.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading roles…</p> : null}
          <div className="grid" style={{ marginTop: 16 }}>
            {!loading && filteredRoles.length === 0 ? (
              <p className="muted">No roles match these filters.</p>
            ) : null}
            {filteredRoles.map((role) => (
              <div
                key={role.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  padding: 16,
                }}
              >
                <h3 style={{ margin: '0 0 4px' }}>{role.name}</h3>
                <p className="muted" style={{ marginTop: 0 }}>
                  {role.code} · {role.description}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {role.permissions.map((permission) => (
                    <span key={permission} className="badge">
                      {permission}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
