'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  createProtocol,
  type ProtocolPayload,
  type ProtocolSource,
} from '@/lib/admin-resources';

export default function NewProtocolPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<ProtocolSource>('MOHCC');
  const [versionLabel, setVersionLabel] = useState('2026.1');
  const [category, setCategory] = useState('maternal');
  const [filePath, setFilePath] = useState('');
  const [contentText, setContentText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload: ProtocolPayload = {
        title,
        source,
        versionLabel,
        category: category || null,
        filePath: filePath || null,
        contentText,
      };
      const id = await createProtocol(payload);
      router.push(`/protocols/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add protocol');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Add protocol source</h2>
        <p className="muted">
          Add a clinical protocol source for retrieval and assistant context.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <form onSubmit={submit} className="grid" style={{ gap: 0 }}>
          <div className="grid grid-4">
            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label className="label">Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="label">Source</label>
              <select
                className="input"
                value={source}
                onChange={(e) => setSource(e.target.value as ProtocolSource)}
              >
                <option value="MOHCC">MOHCC</option>
                <option value="WHO">WHO</option>
                <option value="OTHER">Other</option>
              </select>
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
          </div>
          <div className="field">
            <label className="label">Category</label>
            <input
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label">File path</label>
            <input
              className="input"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label">Content</label>
            <textarea
              className="input"
              rows={8}
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              required
            />
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Adding…' : 'Add protocol'}
            </button>
            <Link className="btn secondary" href="/protocols">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
