'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getAuditLog } from '@/lib/admin-suite';

export default function AuditDetailPage() {
  const params = useParams<{ id: string }>();
  const [log, setLog] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getAuditLog(Number(params.id))
      .then(setLog)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load audit log'),
      );
  }, [params.id]);

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link href="/audit" className="muted">
            ← Back to audit logs
          </Link>
          <h2>Audit log #{params.id}</h2>
        </div>
        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {!log ? <p className="muted">Loading audit log…</p> : null}
          {log ? (
            <div className="grid grid-2">
              {Object.entries(log).map(([key, value]) => (
                <div className="stat" key={key}>
                  <h3>{key.replace(/_/g, ' ')}</h3>
                  <p style={{ fontSize: '1rem', overflowWrap: 'anywhere' }}>
                    {typeof value === 'object' && value !== null
                      ? JSON.stringify(value, null, 2)
                      : String(value ?? '—')}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
