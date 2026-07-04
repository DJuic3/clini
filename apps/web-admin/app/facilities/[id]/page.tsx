'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { getFacility, type Facility } from '@/lib/admin-resources';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

export default function FacilityDetailPage() {
  const params = useParams<{ id: string }>();
  const facilityId = Number(params.id);
  const [facility, setFacility] = useState<Facility | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getFacility(facilityId)
      .then(setFacility)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load facility'),
      )
      .finally(() => setLoading(false));
  }, [facilityId]);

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
                {loading ? 'Loading facility…' : facility?.name || 'Facility not found'}
              </h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Facility profile and location details.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn secondary" href="/facilities">
                Back to facilities
              </Link>
              {facility ? (
                <Link className="btn" href={`/facilities/${facility.id}/edit`}>
                  Edit
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {error ? <p className="error">{error}</p> : null}
        {facility ? (
          <div className="card">
            <div className="detail-list">
              <DetailRow label="Name" value={facility.name} />
              <DetailRow label="Code" value={facility.code} />
              <DetailRow label="District" value={facility.district} />
              <DetailRow label="Ward" value={facility.ward} />
              <DetailRow label="Address" value={facility.address} />
              <DetailRow
                label="Created"
                value={new Date(facility.createdAt).toLocaleString()}
              />
            </div>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
