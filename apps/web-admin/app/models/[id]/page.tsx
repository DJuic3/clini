'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  getModel,
  type ModelType,
  type ModelVersion,
} from '@/lib/admin-resources';

const MODEL_TYPE_INFO: Record<ModelType, { label: string; help: string }> = {
  risk: {
    label: 'Risk scoring',
    help: 'Estimates how urgent a child’s illness may be during triage.',
  },
  nlp: {
    label: 'Symptom language',
    help: 'Reads what caregivers say or type and picks out symptoms.',
  },
  embedding: {
    label: 'Guidance matching',
    help: 'Finds the most relevant clinical guidance for a question.',
  },
  outbreak: {
    label: 'Outbreak early warning',
    help: 'Watches sick-child entries across clinics to spot a rising disease pattern.',
  },
};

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
  const typeInfo = model
    ? MODEL_TYPE_INFO[model.modelType] || {
        label: model.modelType,
        help: '',
      }
    : null;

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
    <div className="grid" style={{ gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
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
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              {loading ? 'Loading…' : model?.name || 'Model not found'}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              {typeInfo?.help || 'Details for this AI helper version.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/models">
              Back to AI helpers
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
        <div className="card" style={{ padding: 18 }}>
          <div className="detail-list">
            <DetailRow label="Name" value={model.name} />
            <DetailRow label="Version" value={model.versionLabel} />
            <DetailRow
              label="What it does"
              value={
                <div>
                  <div>{typeInfo?.label}</div>
                  {typeInfo?.help ? (
                    <div className="muted" style={{ marginTop: 4 }}>
                      {typeInfo.help}
                    </div>
                  ) : null}
                </div>
              }
            />
            <DetailRow
              label="In use now?"
              value={
                <span className={`badge ${model.isActive ? 'ok' : 'warn'}`}>
                  {model.isActive ? 'Yes — currently used in the app' : 'No'}
                </span>
              }
            />
            <DetailRow
              label="Saved file location"
              value={model.artifactPath || 'Not set'}
            />
            <DetailRow label="Notes" value={model.notes} />
            <DetailRow
              label="Added on"
              value={new Date(model.createdAt).toLocaleString()}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
