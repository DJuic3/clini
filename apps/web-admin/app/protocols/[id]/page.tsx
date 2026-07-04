'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { getProtocol, type ProtocolDocument } from '@/lib/admin-resources';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

export default function ProtocolDetailPage() {
  const params = useParams<{ id: string }>();
  const protocolId = Number(params.id);
  const [protocol, setProtocol] = useState<ProtocolDocument | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('protocol:manage');

  useEffect(() => {
    setLoading(true);
    getProtocol(protocolId)
      .then(setProtocol)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load protocol'),
      )
      .finally(() => setLoading(false));
  }, [protocolId]);

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 12,
              alignItems: 'flex-start',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginTop: 0 }}>
                {loading
                  ? 'Loading protocol…'
                  : protocol?.title || 'Protocol not found'}
              </h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View protocol source details.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn secondary" href="/protocols">
                Back to protocols
              </Link>
              {protocol && canManage ? (
                <Link className="btn" href={`/protocols/${protocol.id}/edit`}>
                  Edit
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {protocol ? (
          <>
            <div className="card">
              <div className="detail-list">
                <DetailRow label="Title" value={protocol.title} />
                <DetailRow label="Source" value={protocol.source} />
                <DetailRow label="Version" value={protocol.versionLabel} />
                <DetailRow label="Category" value={protocol.category} />
                <DetailRow label="File path" value={protocol.filePath} />
                <DetailRow
                  label="Status"
                  value={protocol.isActive ? 'Active' : 'Inactive'}
                />
                <DetailRow
                  label="Created"
                  value={
                    protocol.createdAt
                      ? new Date(protocol.createdAt).toLocaleString()
                      : null
                  }
                />
              </div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Content</h3>
              <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {protocol.contentText || '—'}
              </p>
            </div>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
