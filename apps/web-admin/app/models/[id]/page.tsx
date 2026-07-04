'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getStoredUser } from '@/lib/api';
import { getModel, type ModelVersion } from '@/lib/admin-resources';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

export default function ModelDetailPage() {
  const params = useParams<{ id: string }>();
  const modelId = Number(params.id);
  const [model, setModel] = useState<ModelVersion | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const user = getStoredUser();
  const canManage = user?.permissions.includes('model:manage');

  useEffect(() => {
    setLoading(true);
    getModel(modelId)
      .then(setModel)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load model'),
      )
      .finally(() => setLoading(false));
  }, [modelId]);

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
                {loading ? 'Loading model…' : model?.name || 'Model not found'}
              </h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                View model version details.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn secondary" href="/models">
                Back to models
              </Link>
              {model && canManage ? (
                <Link className="btn" href={`/models/${model.id}/edit`}>
                  Edit
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {model ? (
          <div className="card">
            <div className="detail-list">
              <DetailRow label="Name" value={model.name} />
              <DetailRow label="Version" value={model.versionLabel} />
              <DetailRow label="Type" value={model.modelType} />
              <DetailRow label="Status" value={model.isActive ? 'Active' : 'Inactive'} />
              <DetailRow label="Artifact path" value={model.artifactPath} />
              <DetailRow label="Notes" value={model.notes} />
              <DetailRow
                label="Created"
                value={new Date(model.createdAt).toLocaleString()}
              />
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
