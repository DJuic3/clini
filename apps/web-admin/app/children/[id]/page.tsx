'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChildHealthCardPrint } from '@/components/HealthCardPrint';
import { type ChildDetail, getChildDetail, type ChildIdentity } from '@/lib/user-admin';
import {
  confirmChildProfile,
  ensureChildProfile,
  formatChildProfileForDisplay,
} from '@/lib/child-records';
import { isPlaceholderChildName, resolveChildDisplayName } from '@clini_voice_ai/shared';

type ChildTab =
  | 'overview'
  | 'profile'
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
  { id: 'profile', label: 'Profile' },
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
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
    if (match) return match[1];
  }
  return String(value);
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function DetailRow({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{displayValue(value)}</div>
    </div>
  );
}

function GuardianCard({
  title,
  guardian,
}: {
  title: string;
  guardian: Record<string, unknown>;
}) {
  return (
    <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
      <p className="muted" style={{ margin: '0 0 6px', fontWeight: 700, textTransform: 'uppercase' }}>
        {title}
      </p>
      <h3 style={{ margin: '0 0 12px' }}>{displayValue(guardian.full_name)}</h3>
      <div className="detail-list">
        <div className="detail-row">
          <div className="detail-label">Relationship</div>
          <div className="detail-value">{titleize(String(guardian.relationship || title))}</div>
        </div>
        <div className="detail-row">
          <div className="detail-label">Phone</div>
          <div className="detail-value">{displayValue(guardian.phone)}</div>
        </div>
        <div className="detail-row">
          <div className="detail-label">Email</div>
          <div className="detail-value">{displayValue(guardian.email)}</div>
        </div>
        {guardian.address ? (
          <div className="detail-row">
            <div className="detail-label">Address</div>
            <div className="detail-value">{displayValue(guardian.address)}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function GuardianPanel({
  guardians,
  identity,
}: {
  guardians: Array<Record<string, unknown>>;
  identity?: ChildIdentity;
}) {
  const mother =
    guardians.find(
      (guardian) => String(guardian.relationship || '').toLowerCase() === 'mother',
    ) ||
    (identity?.motherName
      ? { full_name: identity.motherName, relationship: 'mother' }
      : null);
  const father =
    guardians.find(
      (guardian) => String(guardian.relationship || '').toLowerCase() === 'father',
    ) ||
    (identity?.fatherName
      ? { full_name: identity.fatherName, relationship: 'father' }
      : null);

  if (!mother && !father) {
    return <p>No guardian details recorded.</p>;
  }

  return (
    <div className="grid grid-2">
      {mother ? <GuardianCard title="Mother" guardian={mother} /> : null}
      {father ? <GuardianCard title="Father" guardian={father} /> : null}
    </div>
  );
}

function childDisplayName(child: ChildDetail) {
  return resolveChildDisplayName(String(child.profile?.full_name || ''), {
    confirmedName: child.identity?.childName,
  });
}

function childSubtitle(child: ChildDetail) {
  const mother =
    child.identity?.motherName ||
    String(child.profile?.mother_name || child.profile?.mother_or_patient_name || '');
  const father = child.identity?.fatherName || String(child.profile?.father_name || '');
  const parts = [
    mother ? `Mother: ${mother}` : null,
    father ? `Father: ${father}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function ProfileDetailsGrid({
  profile,
  identity,
}: {
  profile: Record<string, unknown>;
  identity?: ChildDetail['identity'];
}) {
  const entries = formatChildProfileForDisplay(profile, identity);

  return (
    <div className="detail-list">
      {entries.map(({ label, value }) => (
        <DetailRow key={label} label={label} value={value} />
      ))}
    </div>
  );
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
  const router = useRouter();
  const childId = params.id;
  const [child, setChild] = useState<ChildDetail | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [completingProfile, setCompletingProfile] = useState(false);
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
  const isEncounterCase = child?.sourceType === 'encounter';
  const canAddRecords = canEditProfile || isEncounterCase;
  const needsEncounterProfile =
    isEncounterCase && !child?.identity?.nameConfirmed;
  const needsProfileConfirmation =
    canEditProfile && !child?.profile?.profile_confirmed_at;
  const alertCount =
    (child?.allergies.length || 0) +
    (child?.conditions.length || 0) +
    (child?.medications.length || 0) +
    (child?.riskFlags.length || 0);
  const latestVisit = child?.healthRecords[0] || child?.visits[0] || null;
  const hasBirthHistory =
    Boolean(child?.birthHistory) &&
    Object.keys(child?.birthHistory || {}).some(
      (key) => !['id', 'child_id', 'created_at', 'updated_at'].includes(key),
    );
  const latestRisk =
    latestEncounter?.riskLevel ||
    child?.riskFlags[0]?.flag_label ||
    child?.riskFlags[0]?.severity ||
    profile.active_risk_flags;

  async function openProfileEditor() {
    setCompletingProfile(true);
    setError('');
    try {
      const numericId =
        child?.linkedProfileId ?? (await ensureChildProfile(childId));
      router.push(`/children/profile-${numericId}/edit`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to open child profile editor',
      );
    } finally {
      setCompletingProfile(false);
    }
  }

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
                {child ? childDisplayName(child) : 'Child details'}
              </h2>
              {child && childSubtitle(child) ? (
                <p className="muted" style={{ margin: '6px 0 0' }}>
                  {childSubtitle(child)}
                </p>
              ) : null}
              <p className="muted" style={{ marginBottom: 0, marginTop: child && childSubtitle(child) ? 6 : 0 }}>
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
              ) : isEncounterCase ? (
                <button
                  className="btn"
                  type="button"
                  onClick={openProfileEditor}
                  disabled={completingProfile}
                >
                  {completingProfile ? 'Opening…' : 'Edit child details'}
                </button>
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
            <ChildHealthCardPrint
              data={{
                childName: resolveChildDisplayName(String(child.profile?.full_name || ''), {
                  confirmedName: child.identity?.childName,
                  pendingFallback: 'Name pending confirmation',
                }),
                motherName:
                  child.identity?.motherName ||
                  String(child.profile?.mother_name || child.profile?.mother_or_patient_name || ''),
                fatherName:
                  child.identity?.fatherName ||
                  String(child.profile?.father_name || ''),
                nameConfirmed:
                  child.identity?.nameConfirmed ??
                  !isPlaceholderChildName(String(child.profile?.full_name || '')),
                sex: child.profile?.sex,
                dateOfBirth: child.profile?.date_of_birth,
                cardId: child.profile?.system_child_id || child.id,
                facilityName: child.profile?.facility_name,
                birthWeightKg: child.profile?.birth_weight_kg,
                birthHeightCm: child.profile?.birth_height_cm,
                placeOfBirth: child.profile?.place_of_birth,
                riskLevel: latestEncounter?.riskLevel,
                allergies: child.allergies,
                conditions: child.conditions,
                medications: child.medications,
                immunizations: child.immunizations,
                growth: child.growth,
                riskFlags: child.riskFlags,
              }}
            />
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
                    {displayValue(latestRisk)}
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
              <div className="grid" style={{ gap: 20 }}>
                <div className="card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      marginBottom: 16,
                    }}
                  >
                    <div>
                      <h3 className="section-heading" style={{ margin: 0 }}>
                        At a glance
                      </h3>
                      <p className="muted" style={{ margin: '6px 0 0' }}>
                        Key identity and care summary for this child.
                      </p>
                    </div>
                    <button
                      className="btn secondary"
                      type="button"
                      onClick={() => setActiveTab('profile')}
                    >
                      View full profile
                    </button>
                  </div>
                  <div className="detail-list">
                    <DetailRow
                      label="Child name"
                      value={child ? childDisplayName(child) : '—'}
                    />
                    <DetailRow label="Sex" value={profile.sex} />
                    <DetailRow label="Date of birth" value={profile.date_of_birth} />
                    <DetailRow label="Facility" value={profile.facility_name} />
                    <DetailRow
                      label="Mother"
                      value={
                        child?.identity?.motherName ||
                        profile.mother_name ||
                        profile.mother_or_patient_name ||
                        profile.patient_user_name
                      }
                    />
                    <DetailRow
                      label="Child ID"
                      value={profile.system_child_id || child?.id}
                    />
                  </div>
                </div>

                <div className="card">
                  <h3 className="section-heading">Care records</h3>
                  <p className="muted">Counts across monitoring and clinical sections.</p>
                  <div className="grid grid-4">
                    <div className="stat">
                      <h3>Growth</h3>
                      <p>{child.growth.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Feeding</h3>
                      <p>{child.feeding.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Immunizations</h3>
                      <p>{child.immunizations.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Lab results</h3>
                      <p>{child.labResults.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Physical findings</h3>
                      <p>{child.physicalFindings.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Visits</h3>
                      <p>{child.visits.length || child.healthRecords.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Guardians</h3>
                      <p>{child.guardians.length}</p>
                    </div>
                    <div className="stat">
                      <h3>Medical alerts</h3>
                      <p>{alertCount}</p>
                    </div>
                  </div>
                </div>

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
                    <h3 className="section-heading">Birth history</h3>
                    {canEditProfile ? (
                      <Link
                        className="btn secondary"
                        href={`/children/${childId}/birth-history/edit`}
                      >
                        {hasBirthHistory ? 'Edit birth history' : 'Add birth history'}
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
                  {hasBirthHistory ? (
                    <InfoGrid data={child.birthHistory} />
                  ) : (
                    <p className="muted">No birth history recorded yet.</p>
                  )}
                </div>

                {latestVisit ? (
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
                      <h3 className="section-heading">Latest visit</h3>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => setActiveTab('visits')}
                      >
                        View all visits
                      </button>
                    </div>
                    <p className="muted">Most recent child health record.</p>
                    <InfoGrid data={latestVisit} />
                  </div>
                ) : null}

                {latestEncounter ? (
                  <div className="card">
                    <h3 className="section-heading">Latest child encounter</h3>
                    <p className="muted">
                      Most recent child triage or visit data.
                    </p>
                    <InfoGrid data={latestEncounter} />
                  </div>
                ) : null}

                {child.riskFlags.length > 0 ? (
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
                      <h3 className="section-heading">Active risk flags</h3>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => setActiveTab('alerts')}
                      >
                        View alerts
                      </button>
                    </div>
                    <InfoGrid data={child.riskFlags[0]} />
                  </div>
                ) : null}
              </div>
            ) : null}

            {activeTab === 'profile' ? (
              <>
                {needsEncounterProfile ? (
                  <div className="card clinical-confirmation">
                    <h3 style={{ marginTop: 0 }}>Complete child personal details</h3>
                    <p className="muted">
                      This record came from a triage encounter. Add the child&apos;s
                      name, sex, and date of birth to create a full child profile.
                    </p>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        className="btn"
                        type="button"
                        onClick={openProfileEditor}
                        disabled={completingProfile}
                      >
                        {completingProfile ? 'Opening…' : 'Complete child profile'}
                      </button>
                    </div>
                  </div>
                ) : null}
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
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h3 className="section-heading" style={{ margin: 0 }}>
                      Child profile
                    </h3>
                    <p className="muted" style={{ margin: '6px 0 0' }}>
                      Name, sex, date of birth, and registration details.
                    </p>
                  </div>
                  {canEditProfile ? (
                    <Link className="btn" href={`/children/${childId}/edit`}>
                      Edit profile
                    </Link>
                  ) : isEncounterCase ? (
                    <button
                      className="btn"
                      type="button"
                      onClick={openProfileEditor}
                      disabled={completingProfile}
                    >
                      {completingProfile ? 'Opening…' : 'Edit child details'}
                    </button>
                  ) : null}
                </div>
                <ProfileDetailsGrid profile={profile} identity={child.identity} />
              </div>
              </>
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
              <div className="card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginBottom: 16,
                  }}
                >
                  <div>
                    <h3 className="section-heading" style={{ margin: 0 }}>
                      Guardians
                    </h3>
                    <p className="muted" style={{ margin: '6px 0 0' }}>
                      Mother and father details for this child record.
                    </p>
                  </div>
                  {canAddRecords ? (
                    <Link className="btn secondary" href={`/children/${childId}/guardians/new`}>
                      Add guardian
                    </Link>
                  ) : null}
                </div>
                <GuardianPanel guardians={child.guardians} identity={child.identity} />
              </div>
            ) : null}
          </>
        ) : null}
      </div>
  );
}
