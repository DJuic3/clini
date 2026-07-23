'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { getStoredUser } from '@/lib/api';
import {
  createClinicalEntry,
  createPregnancyEpisode,
  listClinicalEntries,
  listPregnancyEpisodes,
  markPregnancyDelivered,
  titleizeIncident,
  type ClinicalEntry,
  type PregnancyEpisode,
} from '@/lib/incidents';

export default function PregnancyCarePanel({
  motherUserId,
  motherName,
  childrenOptions,
}: {
  motherUserId: number;
  motherName: string;
  childrenOptions: Array<{ id: number; displayName: string }>;
}) {
  const user = getStoredUser();
  const canCreate = user?.permissions.includes('incident:create');
  const canUpdate = user?.permissions.includes('incident:update');
  const [episodes, setEpisodes] = useState<PregnancyEpisode[]>([]);
  const [entries, setEntries] = useState<ClinicalEntry[]>([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gestationalWeeks, setGestationalWeeks] = useState('');
  const [eddDate, setEddDate] = useState('');
  const [notes, setNotes] = useState('');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryNotes, setEntryNotes] = useState('');
  const [entryPhase, setEntryPhase] =
    useState<ClinicalEntry['phase']>('antenatal');
  const [entryType, setEntryType] = useState('antenatal_visit');
  const [selectedEpisodeId, setSelectedEpisodeId] = useState('');
  const [deliverChildId, setDeliverChildId] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [episodeRows, entryRows] = await Promise.all([
        listPregnancyEpisodes(motherUserId),
        listClinicalEntries({ motherUserId }),
      ]);
      setEpisodes(episodeRows);
      setEntries(entryRows);
      const openEpisode = episodeRows.find((row) => row.status === 'antenatal');
      if (openEpisode) {
        setSelectedEpisodeId(String(openEpisode.id));
        setEntryPhase('antenatal');
      } else if (episodeRows[0]) {
        setSelectedEpisodeId(String(episodeRows[0].id));
        setEntryPhase(
          episodeRows[0].status === 'delivered' ? 'postnatal' : 'antenatal',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pregnancy care');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motherUserId]);

  async function startEpisode(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await createPregnancyEpisode({
        motherUserId,
        gestationalWeeks: gestationalWeeks ? Number(gestationalWeeks) : null,
        eddDate: eddDate || null,
        notes: notes || null,
      });
      setGestationalWeeks('');
      setEddDate('');
      setNotes('');
      setMessage('Pregnancy episode started.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start episode');
    } finally {
      setSaving(false);
    }
  }

  async function addEntry(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const episode = episodes.find(
        (row) => String(row.id) === selectedEpisodeId,
      );
      await createClinicalEntry({
        motherUserId,
        pregnancyEpisodeId: selectedEpisodeId ? Number(selectedEpisodeId) : null,
        childId: episode?.child_id || null,
        phase: entryPhase,
        entryType,
        title: entryTitle,
        notes: entryNotes || null,
      });
      setEntryTitle('');
      setEntryNotes('');
      setMessage('Clinical entry recorded.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  }

  async function deliverEpisode(event: FormEvent) {
    event.preventDefault();
    if (!selectedEpisodeId) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await markPregnancyDelivered(Number(selectedEpisodeId), {
        childId: deliverChildId ? Number(deliverChildId) : null,
        notes: 'Birth recorded from mother pregnancy care timeline.',
      });
      setMessage(
        'Birth recorded. Continue with postnatal and newborn entries on this timeline.',
      );
      setEntryPhase('postnatal');
      setEntryType('newborn_check');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark birth');
    } finally {
      setSaving(false);
    }
  }

  const activeEpisode = episodes.find(
    (episode) => String(episode.id) === selectedEpisodeId,
  );

  return (
    <div className="grid" style={{ gap: 18 }}>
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
          <div>
            <h3 className="section-heading">Pregnancy & child care timeline</h3>
            <p className="muted" style={{ marginBottom: 0 }}>
              Keep antenatal findings for {motherName} until birth, then continue
              with newborn and postnatal records on the same episode.
            </p>
          </div>
          <Link
            className="btn"
            href={`/incidents/new?motherUserId=${motherUserId}`}
          >
            Create incident
          </Link>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {message ? <p className="success">{message}</p> : null}
        {loading ? <p className="muted">Loading pregnancy care…</p> : null}
      </div>

      <div className="grid grid-2">
        <section className="card" style={{ padding: 18, boxShadow: 'none' }}>
          <h3 className="section-heading">Pregnancy episodes</h3>
          {episodes.length === 0 ? (
            <p className="muted">No pregnancy episode yet.</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Status</th>
                  <th>Weeks</th>
                  <th>EDD</th>
                  <th>Child</th>
                </tr>
              </thead>
              <tbody>
                {episodes.map((episode) => (
                  <tr key={episode.id}>
                    <td>
                      <button
                        type="button"
                        className="btn secondary"
                        style={{ padding: '4px 10px' }}
                        onClick={() => setSelectedEpisodeId(String(episode.id))}
                      >
                        #{episode.id}
                      </button>
                    </td>
                    <td>{titleizeIncident(episode.status)}</td>
                    <td>{episode.gestational_weeks ?? '—'}</td>
                    <td>{episode.edd_date?.toString().slice(0, 10) || '—'}</td>
                    <td>
                      {episode.child_id ? (
                        <Link href={`/children/${episode.child_id}`}>
                          {episode.child_name || `Child ${episode.child_id}`}
                        </Link>
                      ) : (
                        'Pending birth'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {canCreate ? (
            <form onSubmit={startEpisode} className="grid" style={{ gap: 12, marginTop: 16 }}>
              <h4 style={{ margin: 0 }}>Start antenatal episode</h4>
              <div className="grid grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="weeks">
                    Gestational weeks
                  </label>
                  <input
                    id="weeks"
                    className="input"
                    type="number"
                    min={0}
                    max={45}
                    value={gestationalWeeks}
                    onChange={(event) => setGestationalWeeks(event.target.value)}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="edd">
                    Expected delivery date
                  </label>
                  <input
                    id="edd"
                    className="input"
                    type="date"
                    value={eddDate}
                    onChange={(event) => setEddDate(event.target.value)}
                  />
                </div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="episode-notes">
                  Notes
                </label>
                <textarea
                  id="episode-notes"
                  className="input"
                  rows={3}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Start pregnancy episode'}
              </button>
            </form>
          ) : null}
        </section>

        <section className="card" style={{ padding: 18, boxShadow: 'none' }}>
          <h3 className="section-heading">Record care entry</h3>
          <p className="muted">
            Selected episode:{' '}
            {activeEpisode
              ? `#${activeEpisode.id} (${titleizeIncident(activeEpisode.status)})`
              : 'none'}
          </p>
          {canCreate ? (
            <form onSubmit={addEntry} className="grid" style={{ gap: 12 }}>
              <div className="grid grid-2">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="phase">
                    Phase
                  </label>
                  <select
                    id="phase"
                    className="input"
                    value={entryPhase}
                    onChange={(event) => {
                      const next = event.target.value as ClinicalEntry['phase'];
                      setEntryPhase(next);
                      if (next === 'antenatal') setEntryType('antenatal_visit');
                      if (next === 'postnatal') setEntryType('newborn_check');
                      if (next === 'intrapartum') setEntryType('birth_outcome');
                    }}
                  >
                    <option value="antenatal">Antenatal</option>
                    <option value="intrapartum">Intrapartum</option>
                    <option value="postnatal">Postnatal / newborn</option>
                    <option value="general">General</option>
                  </select>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="entry-type">
                    Entry type
                  </label>
                  <select
                    id="entry-type"
                    className="input"
                    value={entryType}
                    onChange={(event) => setEntryType(event.target.value)}
                  >
                    <option value="antenatal_visit">Antenatal visit</option>
                    <option value="vitals">Vitals</option>
                    <option value="sickness">Sickness</option>
                    <option value="lab">Lab</option>
                    <option value="fetal_note">Fetal / child note</option>
                    <option value="birth_outcome">Birth outcome</option>
                    <option value="newborn_check">Newborn check</option>
                    <option value="growth">Growth</option>
                    <option value="immunization">Immunization</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="entry-title">
                  Title
                </label>
                <input
                  id="entry-title"
                  className="input"
                  value={entryTitle}
                  onChange={(event) => setEntryTitle(event.target.value)}
                  required
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="care-notes">
                  Notes / findings
                </label>
                <textarea
                  id="care-notes"
                  className="input"
                  rows={4}
                  value={entryNotes}
                  onChange={(event) => setEntryNotes(event.target.value)}
                />
              </div>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save care entry'}
              </button>
            </form>
          ) : (
            <p className="muted">You do not have permission to add care entries.</p>
          )}

          {canUpdate && activeEpisode?.status === 'antenatal' ? (
            <form
              onSubmit={deliverEpisode}
              className="grid"
              style={{ gap: 12, marginTop: 18 }}
            >
              <h4 style={{ margin: 0 }}>Mark birth / start postnatal records</h4>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="deliver-child">
                  Link child profile
                </label>
                <select
                  id="deliver-child"
                  className="input"
                  value={deliverChildId}
                  onChange={(event) => setDeliverChildId(event.target.value)}
                >
                  <option value="">Link later</option>
                  {childrenOptions.map((child) => (
                    <option key={child.id} value={String(child.id)}>
                      {child.displayName}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn secondary" type="submit" disabled={saving}>
                Record birth
              </button>
            </form>
          ) : null}
        </section>
      </div>

      <section className="card" style={{ padding: 18, boxShadow: 'none' }}>
        <h3 className="section-heading">Continuous care record</h3>
        <table className="table">
          <thead>
            <tr>
              <th>When</th>
              <th>Phase</th>
              <th>Type</th>
              <th>Title</th>
              <th>Child</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={6} className="muted">
                  No antenatal or postnatal entries yet.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.recorded_at).toLocaleString()}</td>
                  <td>{titleizeIncident(entry.phase)}</td>
                  <td>{titleizeIncident(entry.entry_type)}</td>
                  <td>{entry.title}</td>
                  <td>
                    {entry.child_id ? (
                      <Link href={`/children/${entry.child_id}`}>
                        {entry.child_name || `Child ${entry.child_id}`}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{entry.notes || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
