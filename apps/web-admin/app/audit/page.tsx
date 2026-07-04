'use client';

import { useEffect, useState } from 'react';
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

  useEffect(() => {
    apiFetch<{ logs: AuditRow[] }>('/audit')
      .then((data) => setLogs(data.logs))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load audit logs'),
      );
  }, []);

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Audit logs</h2>
        <p className="muted">
          Recent security, administration, and clinical workflow activity.
        </p>
        {error ? <p className="error">{error}</p> : null}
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
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  No audit activity yet.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.created_at).toLocaleString()}</td>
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
    </AppShell>
  );
}
