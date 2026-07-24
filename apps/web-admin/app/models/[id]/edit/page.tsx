'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  getModel,
  type ModelPayload,
  type ModelType,
  updateModel,
} from '@/lib/admin-resources';

export default function EditModelPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const modelId = Number(params.id);
  const [name, setName] = useState('');
  const [versionLabel, setVersionLabel] = useState('');
  const [modelType, setModelType] = useState<ModelType>('risk');
  const [artifactPath, setArtifactPath] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    getModel(modelId)
      .then((model) => {
        setName(model.name);
        setVersionLabel(model.versionLabel);
        setModelType(model.modelType);
        setArtifactPath(model.artifactPath || '');
        setIsActive(model.isActive);
        setNotes(model.notes || '');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load model'),
      )
      .finally(() => setLoading(false));
  }, [modelId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload: ModelPayload = {
        name,
        versionLabel,
        modelType,
        artifactPath: artifactPath || null,
        isActive,
        notes: notes || null,
      };
      await updateModel(modelId, payload);
      router.push(`/models/${modelId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update model');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Edit model version</h2>
          <p className="muted">
            Update model metadata on a dedicated edit page.
          </p>
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading model…</p> : null}
          {!loading ? (
            <form onSubmit={submit} className="grid grid-4">
              <div className="field">
                <label className="label">Name</label>
                <input
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label">Version</label>
                <input
                  className="input"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="label">Type</label>
                <select
                  className="input"
                  value={modelType}
                  onChange={(e) => setModelType(e.target.value as ModelType)}
                >
                  <option value="risk">Risk scoring</option>
                  <option value="nlp">Symptom language</option>
                  <option value="embedding">Guidance matching</option>
                  <option value="outbreak">Outbreak early warning</option>
                </select>
              </div>
              <div className="field">
                <label className="label">Active</label>
                <select
                  className="input"
                  value={isActive ? 'yes' : 'no'}
                  onChange={(e) => setIsActive(e.target.value === 'yes')}
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label">Artifact path</label>
                <input
                  className="input"
                  value={artifactPath}
                  onChange={(e) => setArtifactPath(e.target.value)}
                />
              </div>
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label className="label">Notes</label>
                <input
                  className="input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
                <Link className="btn secondary" href={`/models/${modelId}`}>
                  Cancel
                </Link>
              </div>
            </form>
          ) : null}
        </div>
      </div>
  );
}
