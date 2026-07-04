'use client';

import { useEffect, useState } from 'react';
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

  useEffect(() => {
    apiFetch<{ roles: RoleRow[] }>('/roles')
      .then((data) => setRoles(data.roles))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load roles'),
      );
  }, []);

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Roles & permissions</h2>
        <p className="muted">
          Each role is granted explicit permissions. API routes enforce these
          rights on every request.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <div className="grid" style={{ marginTop: 16 }}>
          {roles.map((role) => (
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
    </AppShell>
  );
}
