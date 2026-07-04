'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { type ChildDetail, getChildDetail } from '@/lib/user-admin';
import { confirmChildProfile } from '@/lib/child-records';

type ChildTab =
  | 'overview'
  | 'visits'
  | 'growth'
  | 'feeding'
  | 'immunizations'
  | 'labs'
  | 'findings'
  | 'alerts'
  | 'guardians';

const tabs: Array<{ id: ChildTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'visits', label: 'Visits & records' },
  { id: 'growth', label: 'Growth' },
  { id: 'feeding', label: 'Feeding' },
  { id: 'immunizations', label: 'Immunizations' },
  { id: 'labs', label: 'Lab results' },
  { id: 'findings', label: 'Physical findings' },
  { id: 'alerts', label: 'Medical alerts' },
  { id: 'guardians', label: 'Guardians' },
];

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function InfoGrid({ data }: { data: Record<string, unknown> | null }) {
  if (!data) return <p>—</p>;

  return (
    <div className="grid grid-2">
      {Object.entries(data).map(([key, value]) => (
        <div className="stat" key={key}>
          <h3>{titleize(key)}</h3>
          <p
            style={{
              fontSize: '1rem',
              lineHeight: 1.45,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              overflowWrap: 'anywhere',
            }}
          >
            {displayValue(value)}
          </p>
        </div>
      ))}
    </div>
  );
}

function RecordTable({
  title,
  records,
  emptyText,
  createHref,
  editHrefFor,
}: {
  title: string;
  records: Array<Record<string, unknown>>;
  emptyText: string;
  createHref?: string;
  editHrefFor?: (record: Record<string, unknown>) => string;
}) {
  const columns = Array.from(
    records.reduce((set, record) => {
      Object.keys(record).forEach((key) => set.add(key));
      return set;
    }, new Set<string>()),
  ).slice(0, 6);

  return (
    <div className="card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <h3 style={{ marginTop: 0 }}>{title}</h3>
        {createHref ? (
          <Link className="btn secondary" href={createHref}>
            Add
          </Link>
        ) : null}
      </div>
      {records.length === 0 ? (
        <p>{emptyText}</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{titleize(column)}</th>
              ))}
              {editHrefFor ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {records.map((record, index) => (
              <tr key={String(record.id || index)}>
                {columns.map((column) => (
                  <td key={column}>{displayValue(record[column])}</td>
                ))}
                {editHrefFor ? (
                  <td>
                    <Link className="btn secondary" href={editHrefFor(record)}>
                      Edit
                    </Link>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function ChildDetailPage() {
  const params = useParams<{ id: string }>();
  const childId = params.id;
  const [child, setChild] = useState<ChildDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [activeTab, setActiveTab] = useState<ChildTab>('overview');

  useEffect(() => {
    setLoading(true);
    getChildDetail(childId)
      .then((result) => {
        setChild(result);
        setError('');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load child'),
      )
      .finally(() => setLoading(false));
  }, [childId]);

  const profile = child?.profile || {};
  const latestEncounter = child?.latestEncounter;
  const canEditProfile = child?.sourceType === 'profile';
  const canAddRecords = child?.sourceType === 'profile' || child?.sourceType === 'encounter';
  const needsProfileConfirmation =
    canEditProfile && !child?.profile?.profile_confirmed_at;
  const alertCount =
    (child?.allergies.length || 0) +
    (child?.conditions.length || 0) +
    (child?.medications.length || 0) +
    (child?.riskFlags.length || 0);

  async function confirmProfile() {
    if (!child?.profile?.id) return;
    setConfirming(true);
    setError('');
    try {
      await confirmChildProfile(Number(child.profile.id));
      setChild((current) =>
        current
          ? {
              ...current,
              profile: {
                ...current.profile,
                profile_confirmed_at: new Date().toISOString(),
              },
            }
          : current,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to confirm profile');
    } finally {
      setConfirming(false);
    }
  }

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
              <p className="muted" style={{ margin: 0, fontWeight: 700 }}>
                Child record
              </p>
              <h2 style={{ margin: '4px 0 0' }}>
                {displayValue(child?.profile?.full_name) || 'Child details'}
              </h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Profile, guardians, birth history, growth, feeding,
                immunizations, lab results, physical findings, medical alerts,
                records, and visits.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn secondary" href="/children">
                Children
              </Link>
              <Link className="btn secondary" href="/users">
                Back to users
              </Link>
              <button className="btn secondary" type="button" onClick={() => window.print()}>
                Print health card
              </button>
              {canEditProfile ? (
                <Link className="btn" href={`/children/${childId}/edit`}>
                  Edit profile
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="card">
            <p className="muted">Loading child details…</p>
          </div>
        ) : null}
        {error ? (
          <div className="card">
            <p className="error">{error}</p>
          </div>
        ) : null}

        {child ? (
          <>
            <section className="print-summary">
              <h1>Child Health Card</h1>
              <div className="print-grid">
                <div>
                  <strong>Name</strong>
                  <p>{displayValue(child.profile?.full_name)}</p>
                </div>
                <div>
                  <strong>Sex</strong>
                  <p>{displayValue(child.profile?.sex)}</p>
                </div>
                <div>
                  <strong>Date of birth</strong>
                  <p>{displayValue(child.profile?.date_of_birth)}</p>
                </div>
                <div>
                  <strong>Guardian</strong>
                  <p>{displayValue(child.profile?.guardian_names)}</p>
                </div>
                <div>
                  <strong>Latest risk</strong>
                  <p>{displayValue(latestEncounter?.riskLevel)}</p>
                </div>
                <div>
                  <strong>Alerts</strong>
                  <p>{alertCount}</p>
                </div>
              </div>
            </section>
            {needsProfileConfirmation ? (
              <div className="card clinical-confirmation">
                <h3 style={{ marginTop: 0 }}>Confirm child profile details</h3>
                <p className="muted">
                  Confirm the child name, sex, date of birth, and guardian link.
                  This is especially important for records converted from voice
                  encounters where age or relationship details may be estimated.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link className="btn secondary" href={`/children/${childId}/edit`}>
                    Review profile
                  </Link>
                  <button
                    className="btn"
                    type="button"
                    onClick={confirmProfile}
                    disabled={confirming}
                  >
                    {confirming ? 'Confirming...' : 'Mark confirmed'}
                  </button>
                </div>
              </div>
            ) : null}
            <div className="card">
              <div className="grid grid-4">
                <div className="stat">
                  <h3>Source</h3>
                  <p style={{ fontSize: '1.2rem' }}>{child.sourceType}</p>
                </div>
                <div className="stat">
                  <h3>Visits</h3>
                  <p>{child.visits.length || child.healthRecords.length}</p>
                </div>
                <div className="stat">
                  <h3>Latest risk</h3>
                  <p style={{ fontSize: '1.2rem' }}>
                    {displayValue(latestEncounter?.riskLevel)}
                  </p>
                </div>
                <div className="stat">
                  <h3>Alerts</h3>
                  <p>{alertCount}</p>
                </div>
              </div>
            </div>

            <div className="card">
              <div className="tabs" role="tablist" aria-label="Child sections">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === 'overview' ? (
              <div className="card">
                <div className="grid" style={{ gap: 20 }}>
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 className="section-heading">Profile</h3>
                      {canEditProfile ? (
                        <Link className="btn secondary" href={`/children/${childId}/edit`}>
                          Edit profile
                        </Link>
                      ) : null}
                    </div>
                    <p className="muted">
                      Core child identity and registration information.
                    </p>
                    <InfoGrid data={profile} />
                  </div>

                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 className="section-heading">Birth history</h3>
                      {canEditProfile ? (
                        <Link
                          className="btn secondary"
                          href={`/children/${childId}/birth-history/edit`}
                        >
                          Edit birth history
                        </Link>
                      ) : canAddRecords ? (
                        <Link
                          className="btn secondary"
                          href={`/children/${childId}/birth-history/edit`}
                        >
                          Add birth history
                        </Link>
                      ) : null}
                    </div>
                    <p className="muted">
                      Birth details and early-life clinical context.
                    </p>
                    <InfoGrid data={child.birthHistory} />
                  </div>

                  {latestEncounter ? (
                    <div>
                      <h3 className="section-heading">Latest child encounter</h3>
                      <p className="muted">
                        Most recent child triage or visit data.
                      </p>
                      <InfoGrid data={latestEncounter} />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {activeTab === 'visits' ? (
              <RecordTable
                title="Visits and health records"
                records={child.healthRecords}
                emptyText="No visits or health records found."
                createHref={
                  canAddRecords ? `/children/${childId}/health-records/new` : undefined
                }
                editHrefFor={
                  canEditProfile
                    ? (record) =>
                        `/children/${childId}/health-records/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'growth' ? (
              <RecordTable
                title="Growth monitoring"
                records={child.growth}
                emptyText="No growth records found."
                createHref={canAddRecords ? `/children/${childId}/growth/new` : undefined}
                editHrefFor={
                  canEditProfile
                    ? (record) => `/children/${childId}/growth/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'feeding' ? (
              <RecordTable
                title="Feeding records"
                records={child.feeding}
                emptyText="No feeding records found."
                createHref={canAddRecords ? `/children/${childId}/feeding/new` : undefined}
                editHrefFor={
                  canEditProfile
                    ? (record) => `/children/${childId}/feeding/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'immunizations' ? (
              <RecordTable
                title="Immunization records"
                records={child.immunizations}
                emptyText="No immunization records found."
                createHref={
                  canAddRecords ? `/children/${childId}/immunizations/new` : undefined
                }
                editHrefFor={
                  canEditProfile
                    ? (record) =>
                        `/children/${childId}/immunizations/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'labs' ? (
              <RecordTable
                title="Lab and blood results"
                records={child.labResults}
                emptyText="No lab or blood results found."
                createHref={
                  canAddRecords ? `/children/${childId}/lab-results/new` : undefined
                }
                editHrefFor={
                  canEditProfile
                    ? (record) => `/children/${childId}/lab-results/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'findings' ? (
              <RecordTable
                title="Physical findings and deformities"
                records={child.physicalFindings}
                emptyText="No physical findings or deformities recorded."
                createHref={
                  canAddRecords ? `/children/${childId}/physical-findings/new` : undefined
                }
                editHrefFor={
                  canEditProfile
                    ? (record) =>
                        `/children/${childId}/physical-findings/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}

            {activeTab === 'alerts' ? (
              <div className="grid" style={{ gap: 20 }}>
                <RecordTable
                  title="Allergies"
                  records={child.allergies}
                  emptyText="No allergies recorded."
                  createHref={
                    canAddRecords ? `/children/${childId}/alerts/new?type=allergies` : undefined
                  }
                  editHrefFor={
                    canEditProfile
                      ? (record) =>
                          `/children/${childId}/alerts/${record.id}/edit?type=allergies`
                      : undefined
                  }
                />
                <RecordTable
                  title="Chronic conditions"
                  records={child.conditions}
                  emptyText="No chronic conditions recorded."
                  createHref={
                    canAddRecords ? `/children/${childId}/alerts/new?type=conditions` : undefined
                  }
                  editHrefFor={
                    canEditProfile
                      ? (record) =>
                          `/children/${childId}/alerts/${record.id}/edit?type=conditions`
                      : undefined
                  }
                />
                <RecordTable
                  title="Current and past medications"
                  records={child.medications}
                  emptyText="No medications recorded."
                  createHref={
                    canAddRecords ? `/children/${childId}/alerts/new?type=medications` : undefined
                  }
                  editHrefFor={
                    canEditProfile
                      ? (record) =>
                          `/children/${childId}/alerts/${record.id}/edit?type=medications`
                      : undefined
                  }
                />
                <RecordTable
                  title="Past illnesses"
                  records={child.illnesses}
                  emptyText="No past illnesses recorded."
                  createHref={
                    canAddRecords ? `/children/${childId}/alerts/new?type=illnesses` : undefined
                  }
                  editHrefFor={
                    canEditProfile
                      ? (record) =>
                          `/children/${childId}/alerts/${record.id}/edit?type=illnesses`
                      : undefined
                  }
                />
                <RecordTable
                  title="Risk flags"
                  records={child.riskFlags}
                  emptyText="No risk flags recorded."
                  createHref={
                    canAddRecords ? `/children/${childId}/alerts/new?type=risk-flags` : undefined
                  }
                  editHrefFor={
                    canEditProfile
                      ? (record) =>
                          `/children/${childId}/alerts/${record.id}/edit?type=risk-flags`
                      : undefined
                  }
                />
              </div>
            ) : null}

            {activeTab === 'guardians' ? (
              <RecordTable
                title="Guardians"
                records={child.guardians}
                emptyText="No guardians recorded."
                createHref={canAddRecords ? `/children/${childId}/guardians/new` : undefined}
                editHrefFor={
                  canEditProfile
                    ? (record) => `/children/${childId}/guardians/${record.id}/edit`
                    : undefined
                }
              />
            ) : null}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
