'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { titleizeCareTip } from '@/components/CareTipForm';
import {
  deleteCareTip,
  fetchCareTipImageBlob,
  getCareTip,
  notifyCareTip,
  updateCareTip,
  type CareTip,
} from '@/lib/careTips';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

export default function CareTipDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const tipId = Number(params.id);
  const [tip, setTip] = useState<CareTip | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(tipId) || tipId <= 0) {
      setError('Invalid care tip id');
      setLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    async function load() {
      setLoading(true);
      try {
        const row = await getCareTip(tipId);
        if (cancelled) return;
        setTip(row);
        setError('');
        setImagePreview(null);
        if (row.imageUrl) {
          try {
            const blob = await fetchCareTipImageBlob(row.imageUrl);
            if (cancelled) return;
            objectUrl = URL.createObjectURL(blob);
            setImagePreview(objectUrl);
          } catch {
            if (!cancelled) setImagePreview(null);
          }
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load care tip');
        setTip(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [tipId]);

  async function reload() {
    const row = await getCareTip(tipId);
    setTip(row);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
    if (row.imageUrl) {
      try {
        const blob = await fetchCareTipImageBlob(row.imageUrl);
        setImagePreview(URL.createObjectURL(blob));
      } catch {
        setImagePreview(null);
      }
    }
  }

  async function onToggleActive() {
    if (!tip) return;
    setBusy(true);
    try {
      await updateCareTip(tip.id, { isActive: !tip.isActive });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update tip');
    } finally {
      setBusy(false);
    }
  }

  async function onNotify() {
    if (!tip) return;
    if (
      !window.confirm(
        `Send “${tip.title}” to ${titleizeCareTip(tip.audience)} accounts now?`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const result = await notifyCareTip(tip.id);
      window.alert(`Sent to ${result.sent} users.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to notify audience');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!tip) return;
    if (!window.confirm(`Delete “${tip.title}”? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteCareTip(tip.id);
      router.push('/care-tips');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete tip');
      setBusy(false);
    }
  }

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
          <div style={{ maxWidth: 760 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              {loading ? 'Loading tip…' : tip?.title || 'Care tip not found'}
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Preview of the tip mothers will see in the mobile Care section.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/care-tips">
              Back to list
            </Link>
            {tip ? (
              <>
                <Link className="btn" href={`/care-tips/${tip.id}/edit`}>
                  Edit
                </Link>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => void onToggleActive()}
                >
                  {tip.isActive ? 'Deactivate' : 'Activate'}
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={busy || !tip.isActive}
                  onClick={() => void onNotify()}
                >
                  Send to mothers
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={busy}
                  style={{ color: '#b42318' }}
                  onClick={() => void onDelete()}
                >
                  Delete
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 16 }}>
          <p className="error" style={{ margin: 0 }}>
            {error}
          </p>
        </div>
      ) : null}

      {tip ? (
        <>
          <div className="card" style={{ padding: 18 }}>
            <div className="detail-list">
              <DetailRow
                label="Category"
                value={titleizeCareTip(tip.category)}
              />
              <DetailRow
                label="Audience"
                value={titleizeCareTip(tip.audience)}
              />
              <DetailRow
                label="Status"
                value={tip.isActive ? 'Active' : 'Inactive'}
              />
              <DetailRow label="Sort order" value={String(tip.sortOrder)} />
              <DetailRow
                label="Published"
                value={
                  tip.publishedAt
                    ? new Date(tip.publishedAt).toLocaleString()
                    : '—'
                }
              />
              <DetailRow
                label="Updated"
                value={
                  tip.updatedAt
                    ? new Date(tip.updatedAt).toLocaleString()
                    : '—'
                }
              />
            </div>
          </div>

          {imagePreview ? (
            <div className="card" style={{ padding: 18 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1rem' }}>Image</h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagePreview}
                alt={tip.title}
                style={{
                  width: '100%',
                  maxHeight: 360,
                  objectFit: 'cover',
                  borderRadius: 12,
                }}
              />
            </div>
          ) : null}

          <div className="card" style={{ padding: 18 }}>
            {tip.summary ? (
              <>
                <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Summary</h3>
                <p style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>
                  {tip.summary}
                </p>
              </>
            ) : null}
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Guidance</h3>
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>
              {tip.body}
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
