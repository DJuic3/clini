'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  createModel,
  type ModelPayload,
  type ModelType,
} from '@/lib/admin-resources';

export default function NewModelPage() {
  const router = useRouter();
  const [name, setName] = useState('maternal_child_risk');
  const [versionLabel, setVersionLabel] = useState('');
  const [modelType, setModelType] = useState<ModelType>('risk');
  const [artifactPath, setArtifactPath] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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
      const id = await createModel(payload);
      router.push(`/models/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to register model');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Register model version</h2>
          <p className="muted">
            Add a model version record, then view or edit it from its dedicated
            page.
          </p>
          {error ? <p className="error">{error}</p> : null}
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
                <option value="risk">Risk</option>
                <option value="nlp">NLP</option>
                <option value="embedding">Embedding</option>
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
                {saving ? 'Registering…' : 'Register model'}
              </button>
              <Link className="btn secondary" href="/models">
                Cancel
              </Link>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
