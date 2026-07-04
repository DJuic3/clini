'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { type FlRound, listModels, type ModelVersion } from '@/lib/admin-resources';

export default function ModelsPage() {
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [flRounds, setFlRounds] = useState<FlRound[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('model:manage');
  const activeModels = models.filter((model) => model.isActive).length;

  async function load() {
    setLoading(true);
    try {
      const data = await listModels();
      setModels(data.models);
      setFlRounds(data.flRounds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load models');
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
              <h2 style={{ margin: 0 }}>Model versions</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View, register, and edit model versions on separate pages.
              </p>
            </div>
            {canManage ? (
              <Link className="btn" href="/models/new">
                Register model
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total models</h3>
            <p>{loading ? '—' : models.length}</p>
          </div>
          <div className="stat">
            <h3>Active</h3>
            <p>{loading ? '—' : activeModels}</p>
          </div>
          <div className="stat">
            <h3>Inactive</h3>
            <p>{loading ? '—' : models.length - activeModels}</p>
          </div>
          <div className="stat">
            <h3>FL rounds</h3>
            <p>{loading ? '—' : flRounds.length}</p>
          </div>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading models…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Version</th>
                <th>Type</th>
                <th>Status</th>
                <th>Notes</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {models.map((model) => (
                <tr key={model.id}>
                  <td>{model.name}</td>
                  <td>{model.versionLabel}</td>
                  <td>{model.modelType}</td>
                  <td>{model.isActive ? 'Active' : 'Inactive'}</td>
                  <td>
                    <div>{model.notes || '—'}</div>
                    <div className="muted">{model.artifactPath}</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Link className="btn secondary" href={`/models/${model.id}`}>
                        View
                      </Link>
                      {canManage ? (
                        <Link
                          className="btn secondary"
                          href={`/models/${model.id}/edit`}
                        >
                          Edit
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Federated learning rounds</h2>
          <table className="table">
            <thead>
              <tr>
                <th>Round</th>
                <th>Model</th>
                <th>Participants</th>
                <th>Status</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {flRounds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No FL rounds yet.
                  </td>
                </tr>
              ) : (
                flRounds.map((round) => (
                  <tr key={round.id}>
                    <td>#{round.roundNumber}</td>
                    <td>
                      {round.modelName || '—'}
                      <div className="muted">{round.versionLabel}</div>
                    </td>
                    <td>{round.participants}</td>
                    <td>{round.status}</td>
                    <td>{new Date(round.createdAt).toLocaleString()}</td>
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
