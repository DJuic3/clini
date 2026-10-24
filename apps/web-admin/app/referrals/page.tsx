'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getStoredUser } from '@/lib/api';
import { isOverdueFollowUp } from '@/lib/referrals';

interface ReferralRow {
  id: number;
  encounter_id: number;
  priority: string;
  reason: string;
  status: string;
  patient_user_id: number;
  patient_name: string | null;
  facility_name: string | null;
  encounter_type: string;
  created_at: string;
  assigned_to_user_id: number | null;
  assigned_to_name: string | null;
  transfer_facility_id: number | null;
  transfer_facility_name: string | null;
  follow_up_at: string | null;
  escalated_at: string | null;
  escalation_reason: string | null;
  outcome_notes: string | null;
}

function patientDisplayName(referral: ReferralRow) {
  const name = referral.patient_name?.trim();
  return name && name.length > 0 ? name : 'Unknown patient';
}

export default function ReferralsPage() {
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [assignmentFilter, setAssignmentFilter] = useState('all');
  const [workflowFilter, setWorkflowFilter] = useState('all');
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('referral:create');
  const canReview = user?.permissions.includes('referral:review');

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<{ referrals: ReferralRow[] }>('/referrals');
      setReferrals(data.referrals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load referrals');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const pendingCount = referrals.filter((referral) => referral.status === 'pending').length;
  const encounterTypes = useMemo(
    () => Array.from(new Set(referrals.map((referral) => referral.encounter_type))).sort(),
    [referrals],
  );
  const filteredReferrals = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return referrals.filter((referral) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        String(referral.id).includes(normalizedSearch) ||
        String(referral.encounter_id).includes(normalizedSearch) ||
        patientDisplayName(referral).toLowerCase().includes(normalizedSearch) ||
        (referral.facility_name || '').toLowerCase().includes(normalizedSearch) ||
        referral.reason.toLowerCase().includes(normalizedSearch);
      const matchesPriority =
        priorityFilter === 'all' || referral.priority === priorityFilter;
      const matchesStatus =
        statusFilter === 'all' || referral.status === statusFilter;
      const matchesType =
        typeFilter === 'all' || referral.encounter_type === typeFilter;
      const matchesAssignment =
        assignmentFilter === 'all' ||
        (assignmentFilter === 'assigned'
          ? Boolean(referral.assigned_to_user_id)
          : !referral.assigned_to_user_id);
      const matchesWorkflow =
        workflowFilter === 'all' ||
        (workflowFilter === 'escalated'
          ? Boolean(referral.escalated_at)
          : workflowFilter === 'overdue'
            ? isOverdueFollowUp(referral.follow_up_at) &&
              !['completed', 'cancelled'].includes(referral.status)
            : workflowFilter === 'transferred'
              ? Boolean(referral.transfer_facility_id)
              : true);

      return (
        matchesSearch &&
        matchesPriority &&
        matchesStatus &&
        matchesType &&
        matchesAssignment &&
        matchesWorkflow
      );
    });
  }, [assignmentFilter, priorityFilter, referrals, search, statusFilter, typeFilter, workflowFilter]);

  function clearFilters() {
    setSearch('');
    setPriorityFilter('all');
    setStatusFilter('all');
    setTypeFilter('all');
    setAssignmentFilter('all');
    setWorkflowFilter('all');
  }

  const assignedCount = referrals.filter((referral) => referral.assigned_to_user_id).length;
  const escalatedCount = referrals.filter((referral) => referral.escalated_at).length;
  const overdueCount = referrals.filter(
    (referral) =>
      isOverdueFollowUp(referral.follow_up_at) &&
      !['completed', 'cancelled'].includes(referral.status),
  ).length;

  return (
    <div className="grid" style={{ gap: 20 }}>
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
            <div>
              <h2 style={{ margin: 0 }}>Referrals</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                Create, view, and review referrals on separate pages.
              </p>
            </div>
            {canCreate ? (
              <Link className="btn" href="/referrals/new">
                Create referral
              </Link>
            ) : null}
          </div>
        </div>

        <div className="grid grid-4">
          <div className="stat">
            <h3>Total referrals</h3>
            <p>{loading ? '—' : referrals.length}</p>
          </div>
          <div className="stat">
            <h3>Pending</h3>
            <p>{loading ? '—' : pendingCount}</p>
          </div>
          <div className="stat">
            <h3>Assigned</h3>
            <p>{loading ? '—' : assignedCount}</p>
          </div>
          <div className="stat">
            <h3>Escalated / overdue</h3>
            <p>{loading ? '—' : `${escalatedCount} / ${overdueCount}`}</p>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>Filters</h2>
          <div className="grid grid-4">
            <div className="field">
              <label className="label" htmlFor="referral-search">
                Search
              </label>
              <input
                id="referral-search"
                className="input"
                placeholder="ID, patient, encounter, reason"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="referral-priority">
                Priority
              </label>
              <select
                id="referral-priority"
                className="input"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="all">All priorities</option>
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="referral-status">
                Status
              </label>
              <select
                id="referral-status"
                className="input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="in_transit">In transit</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="referral-type">
                Encounter type
              </label>
              <select
                id="referral-type"
                className="input"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All types</option>
                {encounterTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="assignment-filter">
                Assignment
              </label>
              <select
                id="assignment-filter"
                className="input"
                value={assignmentFilter}
                onChange={(e) => setAssignmentFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="assigned">Assigned</option>
                <option value="unassigned">Unassigned</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="workflow-filter">
                Workflow
              </label>
              <select
                id="workflow-filter"
                className="input"
                value={workflowFilter}
                onChange={(e) => setWorkflowFilter(e.target.value)}
              >
                <option value="all">All</option>
                <option value="escalated">Escalated</option>
                <option value="overdue">Overdue follow-up</option>
                <option value="transferred">Transferred</option>
              </select>
            </div>
          </div>
          <button className="btn secondary" type="button" onClick={clearFilters}>
            Clear filters
          </button>
          <p className="muted" style={{ marginBottom: 0 }}>
            Showing {filteredReferrals.length} of {referrals.length} referrals.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading referrals…</p> : null}
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Patient</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Workflow</th>
                <th>Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredReferrals.length === 0 ? (
                <tr>
                  <td colSpan={7} className="muted">
                    No referrals match these filters.
                  </td>
                </tr>
              ) : (
                filteredReferrals.map((referral) => (
                  <tr key={referral.id}>
                    <td>
                      <Link href={`/referrals/${referral.id}`}>#{referral.id}</Link>
                    </td>
                    <td>
                      <strong>{patientDisplayName(referral)}</strong>
                      <div className="muted">
                        {[referral.encounter_type, referral.facility_name]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </td>
                    <td>
                      <span className="badge high">{referral.priority}</span>
                    </td>
                    <td>{referral.status}</td>
                    <td>
                      <div>{referral.assigned_to_name || 'Unassigned'}</div>
                      <div className="muted">
                        {referral.transfer_facility_name
                          ? `Transfer: ${referral.transfer_facility_name}`
                          : null}
                        {referral.transfer_facility_name && referral.follow_up_at
                          ? ' · '
                          : null}
                        {referral.follow_up_at
                          ? `Follow-up: ${new Date(referral.follow_up_at).toLocaleString()}`
                          : referral.transfer_facility_name
                            ? null
                            : 'No follow-up set'}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                        {referral.escalated_at ? (
                          <span className="badge high">Escalated</span>
                        ) : null}
                        {isOverdueFollowUp(referral.follow_up_at) &&
                        !['completed', 'cancelled'].includes(referral.status) ? (
                          <span className="badge high">Overdue</span>
                        ) : null}
                      </div>
                    </td>
                    <td>{referral.reason}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <Link
                          href={`/referrals/${referral.id}`}
                          className="btn secondary"
                        >
                          View
                        </Link>
                        {canReview ? (
                          <Link
                            href={`/referrals/${referral.id}/edit`}
                            className="btn secondary"
                          >
                            Edit
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
  );
}
