'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CareTipForm } from '@/components/CareTipForm';
import {
  createCareTip,
  uploadCareTipImage,
  type CareTipInput,
} from '@/lib/careTips';

export default function NewCareTipPage() {
  const router = useRouter();

  async function handleSubmit(payload: CareTipInput, pendingImage: File | null) {
    const created = await createCareTip(payload);
    if (pendingImage) {
      await uploadCareTipImage(created.tipId, pendingImage);
    }
    router.push(`/care-tips/${created.tipId}`);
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
              Create care tip
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
              Write guidance for mothers, optionally upload an image, then publish.
            </p>
          </div>
          <Link className="btn secondary" href="/care-tips">
            Back to list
          </Link>
        </div>
      </div>

      <div className="card" style={{ padding: 18, maxWidth: 820 }}>
        <CareTipForm
          submitLabel="Publish tip"
          onCancelHref="/care-tips"
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  );
}
