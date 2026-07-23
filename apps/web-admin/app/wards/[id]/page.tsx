'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getWardDetail } from '@/lib/user-admin';

type WardTab = 'caregivers' | 'patients';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

export default function WardDetailPage() {
  const params = useParams<{ id: string }>();
  const wardId = Number(params.id);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getWardDetail>> | null>(
    null,
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<WardTab>('caregivers');

  useEffect(() => {
    setLoading(true);
    getWardDetail(wardId)
      .then(setDetail)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load ward'),
      )
      .finally(() => setLoading(false));
  }, [wardId]);

  const ward = detail?.ward;
  const caregivers = detail?.caregivers || [];
  const patients = detail?.patients || [];

  return (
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
            <Link href="/wards" className="muted">
              ← Back to wards
            </Link>
            <h2 style={{ marginBottom: 0 }}>
              {loading ? 'Loading ward…' : ward?.name || 'Ward not found'}
            </h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Ward coverage, caregivers, and patients.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href="/wards">
              Back to wards
            </Link>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </div>

      {ward ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Ward details</h3>
            <div className="detail-list">
              <DetailRow label="Name" value={ward.name} />
              <DetailRow label="Code" value={ward.code} />
              <DetailRow label="Facility" value={ward.facilityName} />
              <DetailRow label="Status" value={ward.isActive ? 'Active' : 'Inactive'} />
              <DetailRow label="Description" value={ward.description} />
              <DetailRow label="Caregivers" value={ward.caregiverCount} />
              <DetailRow label="Patients" value={ward.patientCount} />
            </div>
          </div>

          <div className="card">
            <div className="tabs" role="tablist" aria-label="Ward members">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'caregivers'}
                className={`tab-button ${tab === 'caregivers' ? 'active' : ''}`}
                onClick={() => setTab('caregivers')}
              >
                Assigned caregivers ({caregivers.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'patients'}
                className={`tab-button ${tab === 'patients' ? 'active' : ''}`}
                onClick={() => setTab('patients')}
              >
                Patients in ward ({patients.length})
              </button>
            </div>

            <div style={{ marginTop: 18 }}>
              {tab === 'caregivers' ? (
                caregivers.length === 0 ? (
                  <p className="muted">No caregivers assigned to this ward yet.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Phone</th>
                        <th>Email</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {caregivers.map((caregiver) => (
                        <tr key={caregiver.id}>
                          <td>{caregiver.fullName}</td>
                          <td>{caregiver.phone || '—'}</td>
                          <td>{caregiver.email || '—'}</td>
                          <td>
                            <Link
                              className="btn secondary"
                              href={`/users/${caregiver.id}`}
                              style={{ padding: '6px 10px' }}
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : null}

              {tab === 'patients' ? (
                patients.length === 0 ? (
                  <p className="muted">No mothers/patients assigned to this ward yet.</p>
                ) : (
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Phone</th>
                        <th>Email</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patients.map((patient) => (
                        <tr key={patient.id}>
                          <td>{patient.fullName}</td>
                          <td>{patient.phone || '—'}</td>
                          <td>{patient.email || '—'}</td>
                          <td>
                            <Link
                              className="btn secondary"
                              href={`/users/${patient.id}`}
                              style={{ padding: '6px 10px' }}
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
