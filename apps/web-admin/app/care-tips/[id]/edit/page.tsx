'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CareTipForm, careTipToForm } from '@/components/CareTipForm';
import {
  getCareTip,
  updateCareTip,
  uploadCareTipImage,
  type CareTip,
  type CareTipInput,
} from '@/lib/careTips';

export default function EditCareTipPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const tipId = Number(params.id);
  const [tip, setTip] = useState<CareTip | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!Number.isFinite(tipId) || tipId <= 0) {
      setError('Invalid care tip id');
      setLoading(false);
      return;
    }
    setLoading(true);
    getCareTip(tipId)
      .then(setTip)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load care tip'),
      )
      .finally(() => setLoading(false));
  }, [tipId]);

  const initial = useMemo(
    () => (tip ? careTipToForm(tip) : undefined),
    [tip],
  );

  async function handleSubmit(payload: CareTipInput, pendingImage: File | null) {
    await updateCareTip(tipId, payload);
    if (pendingImage) {
      await uploadCareTipImage(tipId, pendingImage);
    }
    router.push(`/care-tips/${tipId}`);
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
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
              Edit care tip
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Update the guidance mothers see in the mobile app.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/care-tips">
              Back to list
            </Link>
            {tip ? (
              <Link className="btn secondary" href={`/care-tips/${tip.id}`}>
                View tip
              </Link>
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

      <div className="card" style={{ padding: 18, maxWidth: 820 }}>
        {loading ? <p className="muted">Loading tip…</p> : null}
        {!loading && tip && initial ? (
          <CareTipForm
            key={tip.id}
            tipId={tip.id}
            initial={initial}
            existingImageUrl={tip.imageUrl}
            submitLabel="Save changes"
            onCancelHref={`/care-tips/${tip.id}`}
            onSubmit={handleSubmit}
          />
        ) : null}
      </div>
    </div>
  );
}
