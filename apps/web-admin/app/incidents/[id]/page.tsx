'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { getStoredUser } from '@/lib/api';
import {
  createClinicalEntry,
  dispatchIncidentCaregiver,
  getIncident,
  listIncidentCaregivers,
  requestIncidentAmbulance,
  titleizeIncident,
  updateIncident,
  type CaregiverOption,
  type ClinicalEntry,
  type IncidentRow,
  type IncidentStatus,
} from '@/lib/incidents';

type ResponseTab = 'overview' | 'caregiver' | 'ambulance' | 'entries';

function parsePredictedFrom(value: IncidentRow['predicted_from_json']) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export default function IncidentDetailPage() {
  const params = useParams<{ id: string }>();
  const [incident, setIncident] = useState<IncidentRow | null>(null);
  const [entries, setEntries] = useState<ClinicalEntry[]>([]);
  const [status, setStatus] = useState<IncidentStatus>('open');
  const [responseTab, setResponseTab] = useState<ResponseTab>('overview');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [entryPhase, setEntryPhase] =
    useState<ClinicalEntry['phase']>('antenatal');
  const [caregivers, setCaregivers] = useState<CaregiverOption[]>([]);
  const [caregiverUserId, setCaregiverUserId] = useState('');
  const [responseNotes, setResponseNotes] = useState('');
  const [ambulanceNotes, setAmbulanceNotes] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const user = getStoredUser();
  const canEdit =
    user?.permissions.includes('incident:update') ||
    user?.permissions.includes('incident:create');
  const canRespond =
    user?.permissions.includes('incident:respond') ||
    user?.permissions.includes('incident:update') ||
    user?.permissions.includes('incident:create');
  const canCreate = user?.permissions.includes('incident:create');

  async function load() {
    setLoading(true);
    try {
      const [data, caregiverRows] = await Promise.all([
        getIncident(Number(params.id)),
        canRespond ? listIncidentCaregivers().catch(() => []) : Promise.resolve([]),
      ]);
      setIncident(data.incident);
      setEntries(data.clinicalEntries);
      setStatus(data.incident.status);
      setCaregivers(caregiverRows);
      if (data.incident.assigned_caregiver_user_id) {
        setCaregiverUserId(String(data.incident.assigned_caregiver_user_id));
      } else if (user?.id) {
        setCaregiverUserId(String(user.id));
      }
      if (data.incident.child_id) setEntryPhase('postnatal');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incident');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function saveStatus(event: FormEvent) {
    event.preventDefault();
    if (!incident) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await updateIncident(incident.id, { status });
      setMessage('Incident status updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update incident');
    } finally {
      setSaving(false);
    }
  }

  async function dispatchCaregiver(event: FormEvent) {
    event.preventDefault();
    if (!incident) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await dispatchIncidentCaregiver(incident.id, {
        caregiverUserId: caregiverUserId ? Number(caregiverUserId) : undefined,
        responseNotes: responseNotes || null,
      });
      setMessage(
        `Caregiver dispatched. Nurse alerted (${result.nurseAlerted} notification${
          result.nurseAlerted === 1 ? '' : 's'
        }).`,
      );
      setResponseNotes('');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to dispatch caregiver',
      );
    } finally {
      setSaving(false);
    }
  }

  async function callAmbulance(event: FormEvent) {
    event.preventDefault();
    if (!incident) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const result = await requestIncidentAmbulance(incident.id, {
        ambulanceNotes: ambulanceNotes || null,
      });
      setMessage(
        `Ambulance requested. Nurse alerted (${result.nurseAlerted} notification${
          result.nurseAlerted === 1 ? '' : 's'
        }).`,
      );
      setAmbulanceNotes('');
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to request ambulance',
      );
    } finally {
      setSaving(false);
    }
  }

  async function addEntry(event: FormEvent) {
    event.preventDefault();
    if (!incident?.mother_user_id) {
      setError('Link a mother to this incident before adding care entries.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await createClinicalEntry({
        motherUserId: incident.mother_user_id,
        pregnancyEpisodeId: incident.pregnancy_episode_id,
        childId: incident.child_id,
        incidentId: incident.id,
        phase: entryPhase,
        entryType:
          entryPhase === 'postnatal'
            ? 'newborn_check'
            : entryPhase === 'antenatal'
              ? 'antenatal_visit'
              : 'other',
        title: entryTitle,
        notes: entryNotes || null,
      });
      setEntryTitle('');
      setEntryNotes('');
      setMessage('Clinical entry saved.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  }

  const predictedFrom = parsePredictedFrom(incident?.predicted_from_json);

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
            <Link href="/incidents" className="muted">
              ← Back to incidents
            </Link>
            <h2 style={{ marginBottom: 0 }}>Incident #{params.id}</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              View the full incident record, update status, and keep linked care
              notes.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {canEdit ? (
              <Link className="btn" href={`/incidents/${params.id}/edit`}>
                Edit incident
              </Link>
            ) : null}
            <Link className="btn secondary" href="/incidents">
              All incidents
            </Link>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {message ? <p className="success">{message}</p> : null}
        {loading || !incident ? (
          <p className="muted">Loading incident…</p>
        ) : (
          <div className="grid grid-4" style={{ marginTop: 16 }}>
            <div className="stat">
              <h3>Category</h3>
              <p>{titleizeIncident(incident.category)}</p>
            </div>
            <div className="stat">
              <h3>Severity</h3>
              <p>
                <span className={`badge ${incident.severity}`}>
                  {incident.severity}
                </span>
              </p>
            </div>
            <div className="stat">
              <h3>Status</h3>
              <p>{titleizeIncident(incident.status)}</p>
            </div>
            <div className="stat">
              <h3>Occurred</h3>
              <p style={{ fontSize: '1rem' }}>
                {new Date(incident.occurred_at).toLocaleString()}
              </p>
            </div>
          </div>
        )}
      </div>

      {incident ? (
        <>
          <div className="grid grid-2">
            <section className="card">
              <h3 style={{ marginTop: 0 }}>{incident.title}</h3>
              <div className="detail-list">
                <div className="detail-row">
                  <div className="detail-label">Mother</div>
                  <div className="detail-value">
                    {incident.mother_user_id ? (
                      <Link href={`/users/${incident.mother_user_id}?tab=pregnancy`}>
                        {incident.mother_name || `User ${incident.mother_user_id}`}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Child</div>
                  <div className="detail-value">
                    {incident.child_id ? (
                      <Link href={`/children/${incident.child_id}`}>
                        {incident.child_name || `Child ${incident.child_id}`}
                      </Link>
                    ) : (
                      'Not linked yet'
                    )}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Pregnancy episode</div>
                  <div className="detail-value">
                    {incident.pregnancy_episode_id
                      ? `#${incident.pregnancy_episode_id}`
                      : '—'}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Encounter</div>
                  <div className="detail-value">
                    {incident.encounter_id ? (
                      <Link href={`/encounters/${incident.encounter_id}`}>
                        #{incident.encounter_id}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Facility</div>
                  <div className="detail-value">{incident.facility_name || '—'}</div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Created by</div>
                  <div className="detail-value">
                    {incident.created_by_name || '—'}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Resolved</div>
                  <div className="detail-value">
                    {incident.resolved_at
                      ? new Date(incident.resolved_at).toLocaleString()
                      : '—'}
                  </div>
                </div>
                <div className="detail-row">
                  <div className="detail-label">Description</div>
                  <div className="detail-value">{incident.description || '—'}</div>
                </div>
              </div>
              {predictedFrom ? (
                <div style={{ marginTop: 16 }}>
                  <h4 style={{ marginBottom: 8 }}>Prediction source</h4>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      borderRadius: 12,
                      background: '#edf4f1',
                      overflow: 'auto',
                      fontSize: '0.85rem',
                    }}
                  >
                    {JSON.stringify(predictedFrom, null, 2)}
                  </pre>
                </div>
              ) : null}
            </section>

            {canEdit ? (
              <section className="card">
                <h3 style={{ marginTop: 0 }}>Quick status update</h3>
                <p className="muted">
                  Change status here, or open the full edit page for all fields.
                </p>
                <form onSubmit={saveStatus} className="grid" style={{ gap: 12 }}>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label className="label" htmlFor="status">
                      Status
                    </label>
                    <select
                      id="status"
                      className="input"
                      value={status}
                      onChange={(event) =>
                        setStatus(event.target.value as IncidentStatus)
                      }
                    >
                      <option value="open">Open</option>
                      <option value="monitoring">Monitoring</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn" type="submit" disabled={saving}>
                      {saving ? 'Saving…' : 'Save status'}
                    </button>
                    <Link
                      className="btn secondary"
                      href={`/incidents/${incident.id}/edit`}
                    >
                      Full edit
                    </Link>
                  </div>
                </form>
              </section>
            ) : null}
          </div>

          <section className="card">
            <div
              className="tabs"
              role="tablist"
              aria-label="Incident response actions"
            >
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'overview'}
                className={`tab-button ${responseTab === 'overview' ? 'active' : ''}`}
                onClick={() => setResponseTab('overview')}
              >
                Emergency response & care
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'caregiver'}
                className={`tab-button ${responseTab === 'caregiver' ? 'active' : ''}`}
                onClick={() => setResponseTab('caregiver')}
              >
                Caregiver goes to help
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'ambulance'}
                className={`tab-button ${responseTab === 'ambulance' ? 'active' : ''}`}
                onClick={() => setResponseTab('ambulance')}
              >
                Call for ambulance if needed
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={responseTab === 'entries'}
                className={`tab-button ${responseTab === 'entries' ? 'active' : ''}`}
                onClick={() => setResponseTab('entries')}
              >
                Care entries linked to this incident
              </button>
            </div>

            {responseTab === 'overview' ? (
              <div style={{ marginTop: 18 }}>
                <p className="muted">
                  Dispatch help, request an ambulance when needed, and keep
                  clinical notes linked to this incident.
                </p>
                <div className="grid grid-4">
                  <div className="stat">
                    <h3>Caregiver</h3>
                    <p style={{ fontSize: '1rem' }}>
                      {incident.caregiver_name || 'Not dispatched'}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Dispatched</h3>
                    <p style={{ fontSize: '1rem' }}>
                      {incident.caregiver_dispatched_at
                        ? new Date(
                            incident.caregiver_dispatched_at,
                          ).toLocaleString()
                        : '—'}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Nurse alerted</h3>
                    <p style={{ fontSize: '1rem' }}>
                      {incident.nurse_notified_at
                        ? new Date(incident.nurse_notified_at).toLocaleString()
                        : '—'}
                    </p>
                  </div>
                  <div className="stat">
                    <h3>Ambulance</h3>
                    <p style={{ fontSize: '1rem' }}>
                      {incident.ambulance_requested_at
                        ? `Requested ${new Date(
                            incident.ambulance_requested_at,
                          ).toLocaleString()}`
                        : 'Not requested'}
                    </p>
                  </div>
                </div>
                {incident.response_notes ? (
                  <p style={{ marginTop: 16 }}>
                    <strong>Dispatch notes:</strong> {incident.response_notes}
                  </p>
                ) : null}
                {incident.ambulance_notes ? (
                  <p>
                    <strong>Ambulance notes:</strong> {incident.ambulance_notes}
                    {incident.ambulance_requested_by_name
                      ? ` (by ${incident.ambulance_requested_by_name})`
                      : ''}
                  </p>
                ) : null}
              </div>
            ) : null}

            {responseTab === 'caregiver' ? (
              <div style={{ marginTop: 18 }}>
                {incident.response_notes ? (
                  <p>
                    <strong>Dispatch notes:</strong> {incident.response_notes}
                  </p>
                ) : null}
                {canRespond ? (
                  <form
                    onSubmit={dispatchCaregiver}
                    className="grid"
                    style={{ gap: 12 }}
                  >
                    <p className="muted" style={{ marginTop: 0 }}>
                      Send a caregiver to help the mother and alert the nurse at
                      the same time.
                    </p>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="caregiver">
                        Caregiver
                      </label>
                      <select
                        id="caregiver"
                        className="input"
                        value={caregiverUserId}
                        onChange={(event) =>
                          setCaregiverUserId(event.target.value)
                        }
                        required
                      >
                        <option value="">Select caregiver</option>
                        {caregivers.map((caregiver) => (
                          <option
                            key={caregiver.id}
                            value={String(caregiver.id)}
                          >
                            {caregiver.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="dispatch-notes">
                        Notes for nurse / caregiver
                      </label>
                      <textarea
                        id="dispatch-notes"
                        className="input"
                        rows={3}
                        value={responseNotes}
                        onChange={(event) =>
                          setResponseNotes(event.target.value)
                        }
                        placeholder="Location, symptoms, urgency…"
                      />
                    </div>
                    <button className="btn" type="submit" disabled={saving}>
                      {saving
                        ? 'Dispatching…'
                        : incident.caregiver_dispatched_at
                          ? 'Re-dispatch & alert nurse'
                          : 'Dispatch caregiver & alert nurse'}
                    </button>
                  </form>
                ) : (
                  <p className="muted">
                    You can view dispatch status, but need respond permission to
                    send a caregiver.
                  </p>
                )}
              </div>
            ) : null}

            {responseTab === 'ambulance' ? (
              <div style={{ marginTop: 18 }}>
                {incident.ambulance_notes ? (
                  <p>
                    <strong>Ambulance notes:</strong> {incident.ambulance_notes}
                    {incident.ambulance_requested_by_name
                      ? ` (by ${incident.ambulance_requested_by_name})`
                      : ''}
                  </p>
                ) : null}
                {canRespond ? (
                  <form
                    onSubmit={callAmbulance}
                    className="grid"
                    style={{ gap: 12 }}
                  >
                    <p className="muted" style={{ marginTop: 0 }}>
                      After the caregiver is on site, request an ambulance if the
                      mother needs urgent transport. Nurses get a critical alert.
                    </p>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="ambulance-notes">
                        Ambulance request details
                      </label>
                      <textarea
                        id="ambulance-notes"
                        className="input"
                        rows={3}
                        value={ambulanceNotes}
                        onChange={(event) =>
                          setAmbulanceNotes(event.target.value)
                        }
                        placeholder="Reason, pickup point, condition…"
                      />
                    </div>
                    <button
                      className="btn"
                      type="submit"
                      disabled={saving}
                      style={{ background: 'var(--danger)' }}
                    >
                      {saving
                        ? 'Requesting…'
                        : incident.ambulance_requested_at
                          ? 'Request ambulance again'
                          : 'Request ambulance'}
                    </button>
                  </form>
                ) : (
                  <p className="muted">
                    You can view ambulance status, but need respond permission to
                    request one.
                  </p>
                )}
              </div>
            ) : null}

            {responseTab === 'entries' ? (
              <div style={{ marginTop: 18 }}>
                <p className="muted">
                  Keep antenatal notes until birth, then continue with postnatal
                  and newborn entries on the same timeline.
                </p>
                <table className="table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Phase</th>
                      <th>Type</th>
                      <th>Title</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="muted">
                          No linked clinical entries yet.
                        </td>
                      </tr>
                    ) : (
                      entries.map((entry) => (
                        <tr key={entry.id}>
                          <td>
                            {new Date(entry.recorded_at).toLocaleString()}
                          </td>
                          <td>{titleizeIncident(entry.phase)}</td>
                          <td>{titleizeIncident(entry.entry_type)}</td>
                          <td>{entry.title}</td>
                          <td>{entry.notes || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {canCreate && incident.mother_user_id ? (
                  <form
                    onSubmit={addEntry}
                    className="grid"
                    style={{ gap: 12, marginTop: 18 }}
                  >
                    <div className="grid grid-2">
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="phase">
                          Phase
                        </label>
                        <select
                          id="phase"
                          className="input"
                          value={entryPhase}
                          onChange={(event) =>
                            setEntryPhase(
                              event.target.value as ClinicalEntry['phase'],
                            )
                          }
                        >
                          <option value="antenatal">Antenatal</option>
                          <option value="intrapartum">Intrapartum</option>
                          <option value="postnatal">Postnatal / newborn</option>
                          <option value="general">General</option>
                        </select>
                      </div>
                      <div className="field" style={{ marginBottom: 0 }}>
                        <label className="label" htmlFor="entry-title">
                          Entry title
                        </label>
                        <input
                          id="entry-title"
                          className="input"
                          value={entryTitle}
                          onChange={(event) =>
                            setEntryTitle(event.target.value)
                          }
                          required
                        />
                      </div>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label className="label" htmlFor="entry-notes">
                        Notes / findings
                      </label>
                      <textarea
                        id="entry-notes"
                        className="input"
                        rows={3}
                        value={entryNotes}
                        onChange={(event) => setEntryNotes(event.target.value)}
                      />
                    </div>
                    <button className="btn" type="submit" disabled={saving}>
                      {saving ? 'Saving…' : 'Add clinical entry'}
                    </button>
                  </form>
                ) : null}
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
