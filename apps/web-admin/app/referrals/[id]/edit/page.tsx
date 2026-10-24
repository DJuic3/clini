'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import {
  nullableNumber,
  toDateTimeLocal,
  updateReferralWorkflow,
  type Disposition,
  type OutcomeSource,
  type ReferralPriority,
  type ReferralStatus,
  type RiskLevel,
} from '@/lib/referrals';

interface ReferralDetail {
  id: number;
  encounter_id: number;
  patient_user_id: number;
  patient_name: string | null;
  priority: ReferralPriority;
  reason: string;
  status: ReferralStatus;
  outcome_notes: string | null;
  created_at: string;
  reviewed_at: string | null;
  closed_at: string | null;
  encounter_type: string;
  risk_level: string | null;
  clinician_risk_level: RiskLevel | null;
  final_disposition: Disposition | null;
  outcome_source: OutcomeSource | null;
  clinical_outcome_notes: string | null;
  risk_override_reason: string | null;
  assigned_to_user_id: number | null;
  assigned_to_name: string | null;
  transfer_facility_id: number | null;
  transfer_facility_name: string | null;
  follow_up_at: string | null;
  escalated_at: string | null;
  escalation_reason: string | null;
  workflow_notes: string | null;
}

export default function EditReferralPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const referralId = Number(params.id);
  const [referral, setReferral] = useState<ReferralDetail | null>(null);
  const [status, setStatus] = useState<ReferralStatus>('accepted');
  const [priority, setPriority] = useState<ReferralPriority>('urgent');
  const [assignedToUserId, setAssignedToUserId] = useState('');
  const [transferFacilityId, setTransferFacilityId] = useState('');
  const [followUpAt, setFollowUpAt] = useState('');
  const [escalationReason, setEscalationReason] = useState('');
  const [workflowNotes, setWorkflowNotes] = useState('');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [clinicianRiskLevel, setClinicianRiskLevel] = useState<RiskLevel | ''>('');
  const [finalDisposition, setFinalDisposition] = useState<Disposition | ''>('');
  const [outcomeSource, setOutcomeSource] = useState<OutcomeSource>('clinician');
  const [overrideReason, setOverrideReason] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ referral: ReferralDetail }>(`/referrals/${referralId}`)
      .then((data) => {
        setReferral(data.referral);
        setStatus(data.referral.status);
        setPriority(data.referral.priority);
        setAssignedToUserId(data.referral.assigned_to_user_id?.toString() || '');
        setTransferFacilityId(data.referral.transfer_facility_id?.toString() || '');
        setFollowUpAt(toDateTimeLocal(data.referral.follow_up_at));
        setEscalationReason(data.referral.escalation_reason || '');
        setWorkflowNotes(data.referral.workflow_notes || '');
        setOutcomeNotes(data.referral.outcome_notes || '');
        setClinicianRiskLevel(
          data.referral.clinician_risk_level ||
            (data.referral.risk_level as RiskLevel | null) ||
            '',
        );
        setFinalDisposition(data.referral.final_disposition || '');
        setOutcomeSource(data.referral.outcome_source || 'clinician');
        setOverrideReason(data.referral.risk_override_reason || '');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load referral'),
      )
      .finally(() => setLoading(false));
  }, [referralId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const hasOutcome = Boolean(clinicianRiskLevel && finalDisposition);
      if (
        (clinicianRiskLevel && !finalDisposition) ||
        (!clinicianRiskLevel && finalDisposition)
      ) {
        throw new Error(
          'Set both clinician risk and final disposition, or leave both blank.',
        );
      }
      await updateReferralWorkflow(referralId, {
        status,
        priority,
        assignedToUserId: nullableNumber(assignedToUserId),
        transferFacilityId: nullableNumber(transferFacilityId),
        followUpAt: followUpAt || null,
        escalationReason: escalationReason || null,
        workflowNotes: workflowNotes || null,
        outcomeNotes: outcomeNotes || null,
        clinicianRiskLevel: hasOutcome ? (clinicianRiskLevel as RiskLevel) : null,
        finalDisposition: hasOutcome ? (finalDisposition as Disposition) : null,
        outcomeSource: hasOutcome ? outcomeSource : undefined,
        overrideReason: overrideReason || null,
      });
      router.push(`/referrals/${referralId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update referral');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Edit referral #{referralId}</h2>
        <p className="muted">
          Update workflow status and record clinical labels used for model
          evaluation.
        </p>
      </div>

      {referral ? (
        <div className="grid grid-4">
          <div className="stat">
            <h3>Patient</h3>
            <p>{referral?.patient_name?.trim() || 'Unknown patient'}</p>
          </div>
          <div className="stat">
            <h3>Encounter</h3>
            <p>#{referral.encounter_id}</p>
          </div>
          <div className="stat">
            <h3>Model risk</h3>
            <p>{referral.risk_level || '—'}</p>
          </div>
          <div className="stat">
            <h3>Current status</h3>
            <p>{referral.status}</p>
          </div>
        </div>
      ) : null}

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading referral…</p> : null}
        {!loading ? (
          <form onSubmit={submit} className="grid" style={{ gap: 0 }}>
            <div className="field">
              <label className="label" htmlFor="priority">
                Priority
              </label>
              <select
                id="priority"
                className="input"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ReferralPriority)}
              >
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="status">
                Status
              </label>
              <select
                id="status"
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
              >
                <option value="pending">Pending</option>
                <option value="accepted">Accepted</option>
                <option value="in_transit">In transit</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="assigned-to">
                  Assigned to user ID
                </label>
                <input
                  id="assigned-to"
                  className="input"
                  type="number"
                  min="1"
                  value={assignedToUserId}
                  onChange={(e) => setAssignedToUserId(e.target.value)}
                  placeholder="Example: 4"
                />
                {referral?.assigned_to_name ? (
                  <p className="muted">Current: {referral.assigned_to_name}</p>
                ) : null}
              </div>
              <div className="field">
                <label className="label" htmlFor="transfer-facility">
                  Transfer facility ID
                </label>
                <input
                  id="transfer-facility"
                  className="input"
                  type="number"
                  min="1"
                  value={transferFacilityId}
                  onChange={(e) => setTransferFacilityId(e.target.value)}
                  placeholder="Example: 2"
                />
                {referral?.transfer_facility_name ? (
                  <p className="muted">Current: {referral.transfer_facility_name}</p>
                ) : null}
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="follow-up">
                Follow-up date and time
              </label>
              <input
                id="follow-up"
                className="input"
                type="datetime-local"
                value={followUpAt}
                onChange={(e) => setFollowUpAt(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="escalation-reason">
                Escalation reason
              </label>
              <textarea
                id="escalation-reason"
                className="input"
                rows={3}
                value={escalationReason}
                onChange={(e) => setEscalationReason(e.target.value)}
                placeholder="Leave blank if not escalated"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="workflow-notes">
                Workflow notes
              </label>
              <textarea
                id="workflow-notes"
                className="input"
                rows={4}
                value={workflowNotes}
                onChange={(e) => setWorkflowNotes(e.target.value)}
              />
            </div>

            <h3 style={{ marginBottom: 8 }}>Clinical outcome (training labels)</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              Optional. When both risk and disposition are set, they become
              ground-truth labels for the pilot dataset export.
            </p>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="clinician-risk">
                  Clinician risk level
                </label>
                <select
                  id="clinician-risk"
                  className="input"
                  value={clinicianRiskLevel}
                  onChange={(e) =>
                    setClinicianRiskLevel(e.target.value as RiskLevel | '')
                  }
                >
                  <option value="">— Not set —</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="disposition">
                  Final disposition
                </label>
                <select
                  id="disposition"
                  className="input"
                  value={finalDisposition}
                  onChange={(e) =>
                    setFinalDisposition(e.target.value as Disposition | '')
                  }
                >
                  <option value="">— Not set —</option>
                  <option value="home_care">Home care</option>
                  <option value="observe">Observe</option>
                  <option value="refer">Refer</option>
                  <option value="admit">Admit</option>
                  <option value="discharged_home">Discharged home</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div className="grid grid-2">
              <div className="field">
                <label className="label" htmlFor="outcome-source">
                  Outcome source
                </label>
                <select
                  id="outcome-source"
                  className="input"
                  value={outcomeSource}
                  onChange={(e) =>
                    setOutcomeSource(e.target.value as OutcomeSource)
                  }
                >
                  <option value="clinician">Clinician</option>
                  <option value="facility">Facility</option>
                  <option value="followup">Follow-up</option>
                </select>
              </div>
              <div className="field">
                <label className="label" htmlFor="override-reason">
                  Override / label reason
                </label>
                <input
                  id="override-reason"
                  className="input"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Why this label differs from the model"
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="outcome-notes">
                Outcome notes
              </label>
              <textarea
                id="outcome-notes"
                className="input"
                rows={5}
                value={outcomeNotes}
                onChange={(e) => setOutcomeNotes(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <Link className="btn secondary" href={`/referrals/${referralId}`}>
                Cancel
              </Link>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
