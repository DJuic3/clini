'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from '@clini_voice_ai/shared';
import { MotherHealthCardPrint } from '@/components/HealthCardPrint';
import PregnancyCarePanel from '@/components/PregnancyCarePanel';
import {
  assignAdminUserRole,
  type AdminUser,
  getAdminUser,
  getUserHealthSummary,
  type UserHealthSummary,
  updateAdminUserStatus,
} from '@/lib/user-admin';
import { createUserPasswordReset } from '@/lib/admin-suite';

type UserTab = 'overview' | 'health' | 'pregnancy' | 'children' | 'access' | 'activity';

const tabs: Array<{ id: UserTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'health', label: 'Health records' },
  { id: 'pregnancy', label: 'Pregnancy care' },
  { id: 'children', label: 'Children' },
  { id: 'access', label: 'Access & roles' },
  { id: 'activity', label: 'Activity' },
];

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{value || '—'}</div>
    </div>
  );
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function ClinicalRecordTable({
  title,
  records,
  emptyText,
  createHref,
  addLabel,
}: {
  title: string;
  records: Array<Record<string, unknown>>;
  emptyText: string;
  createHref: string;
  addLabel: string;
}) {
  const columns = Array.from(
    records.reduce((set, record) => {
      Object.keys(record).forEach((key) => set.add(key));
      return set;
    }, new Set<string>()),
  )
    .filter((column) => !['patient_user_id', 'recorded_by_user_id'].includes(column))
    .slice(0, 6);

  return (
    <div style={{ marginTop: 22 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <h3 className="section-heading">{title}</h3>
        <Link className="btn secondary" href={createHref}>
          {addLabel}
        </Link>
      </div>
      {records.length ? (
        <table className="table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column}>{titleize(column)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.map((record, index) => (
              <tr key={String(record.id || index)}>
                {columns.map((column) => (
                  <td key={column}>{displayValue(record[column])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>{emptyText}</p>
      )}
    </div>
  );
}

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = Number(params.id);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [resetUrl, setResetUrl] = useState('');
  const [resetDeliveryStatus, setResetDeliveryStatus] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('employee_staff');
  const [healthSummary, setHealthSummary] = useState<UserHealthSummary | null>(
    null,
  );
  const [activeTab, setActiveTab] = useState<UserTab>('overview');

  async function loadUser() {
    setLoading(true);
    try {
      const [result, summary] = await Promise.all([
        getAdminUser(userId),
        getUserHealthSummary(userId),
      ]);
      setUser(result);
      setHealthSummary(summary);
      setRoleCode(
        ROLE_CODES.find((code) => !result.roles.includes(code)) ||
          ROLE_CODES[0],
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as UserTab | null;
    if (tab && tabs.some((item) => item.id === tab)) {
      setActiveTab(tab);
    }
  }, []);

  async function assignRole() {
    setActionLoading(true);
    setError('');
    try {
      await assignAdminUserRole(userId, roleCode);
      await loadUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign role');
    } finally {
      setActionLoading(false);
    }
  }

  async function toggleStatus() {
    if (!user) return;

    setActionLoading(true);
    setError('');
    try {
      await updateAdminUserStatus(user.id, !user.isActive);
      await loadUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setActionLoading(false);
    }
  }

  async function createResetLink() {
    if (!user) return;
    setActionLoading(true);
    setError('');
    try {
      const result = await createUserPasswordReset(user.id);
      setResetUrl(result.resetUrl);
      setResetDeliveryStatus(result.deliveryStatus || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create reset link');
    } finally {
      setActionLoading(false);
    }
  }

  const roleAlreadyAssigned = user?.roles.includes(roleCode) ?? false;
  const isMother = user?.roles.includes('mother') ?? false;
  const healthRecords = healthSummary?.healthRecords || [];
  const children = healthSummary?.children || [];
  const labResults = healthSummary?.labResults || [];
  const physicalFindings = healthSummary?.physicalFindings || [];
  const latestRecord = healthRecords[0];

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
                User record
              </p>
              <h2 style={{ margin: '4px 0 0' }}>
                {user?.fullName || 'User details'}
              </h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Professional profile, health records, linked children, and access
                controls.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link className="btn secondary" href="/users">
                Back to users
              </Link>
              <button className="btn secondary" type="button" onClick={() => window.print()}>
                Print summary
              </button>
              {user ? (
                <Link className="btn" href={`/users/${user.id}/edit`}>
                  Edit user
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        <div className="card">
          {loading ? <p className="muted">Loading user…</p> : null}
          {error ? <p className="error">{error}</p> : null}

          {user ? (
            <div className="grid" style={{ gap: 16 }}>
              {isMother ? (
                <MotherHealthCardPrint
                  data={{
                    fullName: user.fullName,
                    phone: user.phone,
                    email: user.email,
                    facilityName: user.facilityName,
                    languagePref: user.languagePref,
                    cardId: user.id,
                    childrenCount: children.length,
                    healthRecordCount: healthRecords.length,
                    latestRisk: latestRecord?.riskLevel,
                    latestVisitDate: latestRecord?.startedAt,
                  }}
                />
              ) : null}
              <div className="grid grid-4">
                <div className="stat">
                  <h3>Status</h3>
                  <p style={{ fontSize: '1.2rem' }}>
                    {user.isActive ? 'Active' : 'Inactive'}
                  </p>
                </div>
                <div className="stat">
                  <h3>Roles</h3>
                  <p style={{ fontSize: '1.2rem' }}>{user.roles.length}</p>
                </div>
                <div className="stat">
                  <h3>Health records</h3>
                  <p>{healthRecords.length}</p>
                </div>
                <div className="stat">
                  <h3>Children</h3>
                  <p>{children.length}</p>
                </div>
              </div>

              <div className="tabs" role="tablist" aria-label="User sections">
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

              {activeTab === 'overview' ? (
                <div className="grid grid-2">
                  <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                    <h3 className="section-heading">Profile</h3>
                    <div className="detail-list" style={{ marginTop: 12 }}>
                      <DetailRow label="Full name" value={user.fullName} />
                      <DetailRow
                        label="Status"
                        value={
                          <span className={user.isActive ? 'badge low' : 'badge high'}>
                            {user.isActive ? 'Active' : 'Inactive'}
                          </span>
                        }
                      />
                      <DetailRow label="Facility" value={user.facilityName || '—'} />
                      <DetailRow
                        label="Ward"
                        value={
                          user.roles.includes('caregiver')
                            ? (user.caregiverWardNames || []).join(', ') || '—'
                            : user.wardName || '—'
                        }
                      />
                      <DetailRow label="Language" value={user.languagePref} />
                    </div>
                  </div>

                  <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                    <h3 className="section-heading">Contact</h3>
                    <div className="detail-list" style={{ marginTop: 12 }}>
                      <DetailRow label="Email" value={user.email || '—'} />
                      <DetailRow label="Phone" value={user.phone || '—'} />
                      <DetailRow
                        label="Latest record"
                        value={latestRecord?.startedAt?.slice(0, 10) || '—'}
                      />
                      <DetailRow
                        label="Latest risk"
                        value={latestRecord?.riskLevel || '—'}
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {activeTab === 'health' ? (
                <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      alignItems: 'center',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h3 className="section-heading">Health records</h3>
                    <Link
                      className="btn"
                      href={`/encounters/new?patientUserId=${user.id}&patientName=${encodeURIComponent(
                        user.fullName,
                      )}&encounterType=maternal`}
                    >
                      Add mother health record
                    </Link>
                  </div>
                  <p className="muted">
                    Maternal, general, and child-related encounters recorded
                    against this profile.
                  </p>
                  {healthRecords.length ? (
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Symptoms</th>
                          <th>Risk</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {healthRecords.map((record) => (
                          <tr key={record.id}>
                            <td>{record.startedAt?.slice(0, 10) || '—'}</td>
                            <td>{record.encounterType}</td>
                            <td>{record.symptomSummary}</td>
                            <td>{record.riskLevel || '—'}</td>
                            <td>{record.recommendedAction || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p>No health records found.</p>
                  )}
                  <ClinicalRecordTable
                    title="Lab and blood results"
                    records={labResults}
                    emptyText="No lab or blood results recorded for this mother yet."
                    createHref={`/users/${user.id}/lab-results/new`}
                    addLabel="Add lab result"
                  />
                  <ClinicalRecordTable
                    title="Physical findings and deformities"
                    records={physicalFindings}
                    emptyText="No physical findings or deformities recorded for this mother yet."
                    createHref={`/users/${user.id}/physical-findings/new`}
                    addLabel="Add physical finding"
                  />
                </div>
              ) : null}

              {activeTab === 'pregnancy' ? (
                <PregnancyCarePanel
                  motherUserId={user.id}
                  motherName={user.fullName}
                  childrenOptions={children
                    .filter((child) => child.sourceType === 'profile')
                    .map((child) => ({
                      id: Number(String(child.id).replace(/^profile-/, '')),
                      displayName: child.displayName,
                    }))
                    .filter((child) => Number.isFinite(child.id) && child.id > 0)}
                />
              ) : null}

              {activeTab === 'children' ? (
                <>
                  {!isMother ? (
                    <p className="muted">
                      Child links are mainly shown for users with the mother role.
                    </p>
                  ) : null}
                  <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <h3 className="section-heading">Children</h3>
                      <Link
                        className="btn secondary"
                        href={`/children/new?motherUserId=${user.id}&motherName=${encodeURIComponent(
                          user.fullName,
                        )}`}
                      >
                        Create child record
                      </Link>
                    </div>
                    <p className="muted">
                      Open a child to view profile details, records, visits,
                      growth, feeding, immunizations, alerts, and notes.
                    </p>
                    {children.length ? (
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Child / case</th>
                            <th>Age / DOB</th>
                            <th>Facility</th>
                            <th>Latest risk</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {children.map((child) => (
                            <tr key={child.id}>
                              <td>
                                <div>{child.displayName}</div>
                                <div className="muted">
                                  {child.sourceType === 'profile'
                                    ? 'Child profile'
                                    : 'Child encounter case'}
                                </div>
                              </td>
                              <td>
                                {child.dateOfBirth
                                  ? child.dateOfBirth.slice(0, 10)
                                  : child.ageYears !== undefined
                                    ? `${child.ageYears} years`
                                    : '—'}
                              </td>
                              <td>{child.facilityName || '—'}</td>
                              <td>
                                {child.riskLevel || child.activeRiskFlags || '—'}
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                  <Link
                                    className="btn secondary"
                                    href={`/children/${child.id}`}
                                  >
                                    View child
                                  </Link>
                                  {child.sourceType === 'profile' ? (
                                    <Link
                                      className="btn secondary"
                                      href={`/children/${child.id}/edit`}
                                    >
                                      Edit
                                    </Link>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p>No child records found for this mother yet.</p>
                    )}
                  </div>
                </>
              ) : null}

              {activeTab === 'access' ? (
                <div className="grid grid-2">
                  <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                    <h3 className="section-heading">Assigned roles</h3>
                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginTop: 12,
                      }}
                    >
                      {user.roles.length > 0
                        ? user.roles.map((role) => (
                            <span key={role} className="badge">
                              {ROLE_LABELS[role as RoleCode] || role}
                            </span>
                          ))
                        : '—'}
                    </div>
                  </div>

                  <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                    <h3 className="section-heading">Account actions</h3>
                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        marginTop: 12,
                      }}
                    >
                      <select
                        className="input"
                        value={roleCode}
                        onChange={(event) =>
                          setRoleCode(event.target.value as RoleCode)
                        }
                        disabled={actionLoading}
                        style={{ maxWidth: 260 }}
                      >
                        {ROLE_CODES.map((code) => (
                          <option key={code} value={code}>
                            {ROLE_LABELS[code]}
                          </option>
                        ))}
                      </select>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={assignRole}
                        disabled={actionLoading || roleAlreadyAssigned}
                      >
                        Add role
                      </button>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={toggleStatus}
                        disabled={actionLoading}
                      >
                        {user.isActive ? 'Deactivate user' : 'Activate user'}
                      </button>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={createResetLink}
                        disabled={actionLoading}
                      >
                        Create reset link
                      </button>
                    </div>
                    {resetUrl ? (
                      <p className="muted" style={{ overflowWrap: 'anywhere' }}>
                        Reset link:{' '}
                        <a href={resetUrl} target="_blank" rel="noreferrer">
                          {resetUrl}
                        </a>
                        {resetDeliveryStatus ? (
                          <>
                            <br />
                            Delivery status: {resetDeliveryStatus}
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {activeTab === 'activity' ? (
                <div className="card" style={{ padding: 18, boxShadow: 'none' }}>
                  <h3 className="section-heading">Activity and audit</h3>
                  <div className="detail-list" style={{ marginTop: 12 }}>
                    <DetailRow label="Created" value={user.createdAt || '—'} />
                    <DetailRow label="Updated" value={user.updatedAt || '—'} />
                    <DetailRow
                      label="Health records"
                      value={String(healthRecords.length)}
                    />
                    <DetailRow label="Children" value={String(children.length)} />
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
  );
}
