'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { listProtocols, type ProtocolDocument } from '@/lib/admin-resources';

export default function ProtocolsPage() {
  const [protocols, setProtocols] = useState<ProtocolDocument[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('protocol:manage');

  async function load(q = '') {
    setLoading(true);
    try {
      setProtocols(await listProtocols(q));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load protocols');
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
              <h2 style={{ margin: 0 }}>Clinical protocols</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View, add, and edit RAG protocol sources on separate pages.
              </p>
            </div>
            {canManage ? (
              <Link className="btn" href="/protocols/new">
                Add protocol
              </Link>
            ) : null}
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Clinical protocols (RAG sources)</h2>
          <p className="muted">
            Zimbabwe MOHCC and WHO guidance used for context-aware triage
            recommendations.
          </p>
          <div style={{ display: 'flex', gap: 10, margin: '16px 0' }}>
            <input
              className="input"
              placeholder="Search protocols…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="btn" type="button" onClick={() => load(query)}>
              Search
            </button>
          </div>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading protocols…</p> : null}
          <div className="grid">
            {protocols.map((protocol) => (
              <div
                key={protocol.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 14,
                  padding: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div>
                    <h3 style={{ margin: '0 0 6px' }}>{protocol.title}</h3>
                    <p className="muted" style={{ marginTop: 0 }}>
                      {protocol.source} · {protocol.versionLabel} ·{' '}
                      {protocol.category}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link
                      className="btn secondary"
                      href={`/protocols/${protocol.id}`}
                    >
                      View
                    </Link>
                    {canManage ? (
                      <Link
                        className="btn secondary"
                        href={`/protocols/${protocol.id}/edit`}
                      >
                        Edit
                      </Link>
                    ) : null}
                  </div>
                </div>
                <p style={{ marginBottom: 0 }}>{protocol.contentText}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
