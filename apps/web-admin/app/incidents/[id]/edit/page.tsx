'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  getIncident,
  listIncidentMothers,
  listPregnancyEpisodes,
  titleizeIncident,
  updateIncident,
  type IncidentCategory,
  type IncidentSeverity,
  type IncidentStatus,
  type MotherOption,
  type PregnancyEpisode,
} from '@/lib/incidents';

function toDateTimeLocal(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function EditIncidentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const incidentId = Number(params.id);
  const [mothers, setMothers] = useState<MotherOption[]>([]);
  const [episodes, setEpisodes] = useState<PregnancyEpisode[]>([]);
  const [category, setCategory] = useState<IncidentCategory>('pregnancy_complication');
  const [severity, setSeverity] = useState<IncidentSeverity>('medium');
  const [status, setStatus] = useState<IncidentStatus>('open');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [motherUserId, setMotherUserId] = useState('');
  const [pregnancyEpisodeId, setPregnancyEpisodeId] = useState('');
  const [childId, setChildId] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [incidentData, motherRows] = await Promise.all([
          getIncident(incidentId),
          listIncidentMothers(),
        ]);
        const incident = incidentData.incident;
        setMothers(motherRows);
        setCategory(incident.category);
        setSeverity(incident.severity);
        setStatus(incident.status);
        setTitle(incident.title);
        setDescription(incident.description || '');
        setMotherUserId(
          incident.mother_user_id ? String(incident.mother_user_id) : '',
        );
        setPregnancyEpisodeId(
          incident.pregnancy_episode_id
            ? String(incident.pregnancy_episode_id)
            : '',
        );
        setChildId(incident.child_id ? String(incident.child_id) : '');
        setOccurredAt(toDateTimeLocal(incident.occurred_at));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load incident');
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [incidentId]);

  useEffect(() => {
    if (!motherUserId) {
      setEpisodes([]);
      return;
    }
    listPregnancyEpisodes(Number(motherUserId))
      .then(setEpisodes)
      .catch(() => setEpisodes([]));
  }, [motherUserId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateIncident(incidentId, {
        category,
        severity,
        status,
        title,
        description: description || null,
        motherUserId: motherUserId ? Number(motherUserId) : null,
        pregnancyEpisodeId: pregnancyEpisodeId
          ? Number(pregnancyEpisodeId)
          : null,
        childId: childId ? Number(childId) : null,
        occurredAt: occurredAt ? new Date(occurredAt).toISOString() : null,
      });
      router.push(`/incidents/${incidentId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save incident');
    } finally {
      setSaving(false);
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
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <Link href={`/incidents/${incidentId}`} className="muted">
              ← Back to incident
            </Link>
            <h2 style={{ marginBottom: 0 }}>Edit incident #{incidentId}</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Update category, severity, links, status, and clinical notes.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn secondary" href={`/incidents/${incidentId}`}>
              View
            </Link>
            <Link className="btn secondary" href="/incidents">
              All incidents
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading incident…</p> : null}
        {!loading ? (
          <form onSubmit={onSubmit} className="grid" style={{ gap: 14 }}>
            <div className="grid grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="category">
                  Category
                </label>
                <select
                  id="category"
                  className="input"
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as IncidentCategory)
                  }
                >
                  <option value="pregnancy_complication">
                    Pregnancy complication
                  </option>
                  <option value="sickness">Sickness</option>
                  <option value="prediction">Prediction</option>
                  <option value="child_health">Child health</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="severity">
                  Severity
                </label>
                <select
                  id="severity"
                  className="input"
                  value={severity}
                  onChange={(event) =>
                    setSeverity(event.target.value as IncidentSeverity)
                  }
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div className="grid grid-2">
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
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="occurred-at">
                  Occurred at
                </label>
                <input
                  id="occurred-at"
                  className="input"
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(event) => setOccurredAt(event.target.value)}
                />
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="title">
                Title
              </label>
              <input
                id="title"
                className="input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="description">
                Description
              </label>
              <textarea
                id="description"
                className="input"
                rows={5}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>

            <div className="grid grid-2">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="mother">
                  Mother
                </label>
                <select
                  id="mother"
                  className="input"
                  value={motherUserId}
                  onChange={(event) => setMotherUserId(event.target.value)}
                >
                  <option value="">Unassigned</option>
                  {mothers.map((mother) => (
                    <option key={mother.id} value={String(mother.id)}>
                      {mother.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="episode">
                  Pregnancy episode
                </label>
                <select
                  id="episode"
                  className="input"
                  value={pregnancyEpisodeId}
                  onChange={(event) => setPregnancyEpisodeId(event.target.value)}
                  disabled={!motherUserId}
                >
                  <option value="">None</option>
                  {episodes.map((episode) => (
                    <option key={episode.id} value={String(episode.id)}>
                      #{episode.id} · {titleizeIncident(episode.status)}
                      {episode.gestational_weeks
                        ? ` · ${episode.gestational_weeks}w`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="child-id">
                Child profile ID
              </label>
              <input
                id="child-id"
                className="input"
                type="number"
                min={1}
                value={childId}
                onChange={(event) => setChildId(event.target.value)}
                placeholder="Optional linked child profile id"
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save changes'}
              </button>
              <Link className="btn secondary" href={`/incidents/${incidentId}`}>
                Cancel
              </Link>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
