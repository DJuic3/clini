'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiFetch } from '@/lib/api';

interface Summary {
  encounters: number;
  pendingReferrals: number;
  highRiskCases: number;
  activeUsers: number;
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ summary: Summary }>('/dashboard/summary')
      .then((data) => setSummary(data.summary))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load'),
      );
  }, []);

  return (
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Pilot & facility overview</h2>
        <p className="muted">
          Live metrics for Senga Clinic triage activity and high-risk referrals.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <div className="grid grid-4" style={{ marginTop: 16 }}>
          <div className="stat">
            <h3>Encounters</h3>
            <p>{summary?.encounters ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Pending referrals</h3>
            <p>{summary?.pendingReferrals ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>High-risk cases</h3>
            <p>{summary?.highRiskCases ?? '—'}</p>
          </div>
          <div className="stat">
            <h3>Active users</h3>
            <p>{summary?.activeUsers ?? '—'}</p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
