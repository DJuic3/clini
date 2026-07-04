'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import {
  getProtocol,
  type ProtocolPayload,
  type ProtocolSource,
  updateProtocol,
} from '@/lib/admin-resources';

export default function EditProtocolPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const protocolId = Number(params.id);
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<ProtocolSource>('MOHCC');
  const [versionLabel, setVersionLabel] = useState('');
  const [category, setCategory] = useState('');
  const [filePath, setFilePath] = useState('');
  const [contentText, setContentText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    getProtocol(protocolId)
      .then((protocol) => {
        setTitle(protocol.title);
        setSource(protocol.source);
        setVersionLabel(protocol.versionLabel);
        setCategory(protocol.category || '');
        setFilePath(protocol.filePath || '');
        setContentText(protocol.contentText || '');
        setIsActive(protocol.isActive);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load protocol'),
      )
      .finally(() => setLoading(false));
  }, [protocolId]);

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
        isActive,
      };
      await updateProtocol(protocolId, payload);
      router.push(`/protocols/${protocolId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update protocol');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Edit protocol source</h2>
        <p className="muted">Update protocol source metadata and content.</p>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading protocol…</p> : null}
        {!loading ? (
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
              <label className="label">Status</label>
              <select
                className="input"
                value={isActive ? 'active' : 'inactive'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field">
              <label className="label">Content</label>
              <textarea
                className="input"
                rows={10}
                value={contentText}
                onChange={(e) => setContentText(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <Link className="btn secondary" href={`/protocols/${protocolId}`}>
                Cancel
              </Link>
            </div>
          </form>
        ) : null}
      </div>
    </AppShell>
  );
}
