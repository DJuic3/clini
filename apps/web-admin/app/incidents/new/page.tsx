'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createIncident,
  getPredictionSuggestions,
  listIncidentMothers,
  listPregnancyEpisodes,
  titleizeIncident,
  type IncidentCategory,
  type IncidentSeverity,
  type MotherOption,
  type PredictionSuggestion,
  type PregnancyEpisode,
} from '@/lib/incidents';

export default function NewIncidentPage() {
  const router = useRouter();
  const [mothers, setMothers] = useState<MotherOption[]>([]);
  const [episodes, setEpisodes] = useState<PregnancyEpisode[]>([]);
  const [suggestions, setSuggestions] = useState<PredictionSuggestion[]>([]);
  const [encountersReviewed, setEncountersReviewed] = useState(0);
  const [motherUserId, setMotherUserId] = useState('');
  const [pregnancyEpisodeId, setPregnancyEpisodeId] = useState('');
  const [category, setCategory] = useState<IncidentCategory>('pregnancy_complication');
  const [severity, setSeverity] = useState<IncidentSeverity>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [encounterId, setEncounterId] = useState<number | null>(null);
  const [predictedFrom, setPredictedFrom] = useState<Record<string, unknown> | null>(
    null,
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextMother = params.get('motherUserId');
    if (nextMother) setMotherUserId(nextMother);

    listIncidentMothers()
      .then(setMothers)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load mothers'),
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!motherUserId) {
      setEpisodes([]);
      setSuggestions([]);
      setEncountersReviewed(0);
      return;
    }

    Promise.all([
      listPregnancyEpisodes(Number(motherUserId)),
      getPredictionSuggestions(Number(motherUserId)),
    ])
      .then(([episodeRows, prediction]) => {
        setEpisodes(episodeRows);
        setSuggestions(prediction.suggestions);
        setEncountersReviewed(prediction.encountersReviewed);
        const openEpisode = episodeRows.find((row) => row.status === 'antenatal');
        if (openEpisode) setPregnancyEpisodeId(String(openEpisode.id));
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load mother context'),
      );
  }, [motherUserId]);

  const selectedMother = useMemo(
    () => mothers.find((mother) => String(mother.id) === motherUserId) || null,
    [motherUserId, mothers],
  );

  function applySuggestion(suggestion: PredictionSuggestion) {
    setCategory(suggestion.category);
    setSeverity(suggestion.severity);
    setTitle(suggestion.title);
    setDescription(suggestion.description);
    setEncounterId(suggestion.encounterId);
    setPredictedFrom(suggestion.predictedFrom);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await createIncident({
        category,
        severity,
        title,
        description: description || null,
        motherUserId: motherUserId ? Number(motherUserId) : null,
        pregnancyEpisodeId: pregnancyEpisodeId ? Number(pregnancyEpisodeId) : null,
        encounterId,
        predictedFrom,
      });
      router.push(`/incidents/${result.incidentId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create incident');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <Link href="/incidents" className="muted">
          ← Back to incidents
        </Link>
        <h2>Create incident</h2>
        <p className="muted">
          Record a pregnancy complication, sickness, child-health event, or a
          prediction generated from the mother&apos;s triage entries.
        </p>
      </div>

      <div className="grid grid-2">
        <section className="card">
          {error ? <p className="error">{error}</p> : null}
          <form onSubmit={onSubmit} className="grid" style={{ gap: 14 }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="mother">
                Mother
              </label>
              <select
                id="mother"
                className="input"
                value={motherUserId}
                onChange={(event) => setMotherUserId(event.target.value)}
                required
                disabled={loading}
              >
                <option value="">Select mother</option>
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
                <option value="">None / not linked</option>
                {episodes.map((episode) => (
                  <option key={episode.id} value={String(episode.id)}>
                    #{episode.id} · {titleizeIncident(episode.status)}
                    {episode.gestational_weeks
                      ? ` · ${episode.gestational_weeks}w`
                      : ''}
                  </option>
                ))}
              </select>
              {selectedMother ? (
                <p className="muted" style={{ marginBottom: 0 }}>
                  Open or create a pregnancy episode from the mother&apos;s care
                  page to keep antenatal notes until birth.
                </p>
              ) : null}
            </div>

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
                <option value="pregnancy_complication">Pregnancy complication</option>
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

            <button className="btn" type="submit" disabled={saving || loading}>
              {saving ? 'Saving…' : 'Create incident'}
            </button>
          </form>
        </section>

        <section className="card">
          <h3 style={{ marginTop: 0 }}>Predictions from mother entries</h3>
          <p className="muted">
            {motherUserId
              ? `Reviewed ${encountersReviewed} recent maternal encounter${
                  encountersReviewed === 1 ? '' : 's'
                }. Select a suggestion to prefill this incident.`
              : 'Choose a mother to generate predictions from her triage history.'}
          </p>
          {suggestions.length === 0 ? (
            <p className="muted">No prediction suggestions yet.</p>
          ) : (
            <div className="grid" style={{ gap: 10 }}>
              {suggestions.map((suggestion, index) => (
                <button
                  key={`${suggestion.title}-${index}`}
                  type="button"
                  className="btn secondary"
                  style={{ textAlign: 'left' }}
                  onClick={() => applySuggestion(suggestion)}
                >
                  <strong>{suggestion.title}</strong>
                  <div className="muted" style={{ marginTop: 4 }}>
                    {titleizeIncident(suggestion.category)} · {suggestion.severity}
                  </div>
                  <div style={{ marginTop: 6 }}>{suggestion.description}</div>
                </button>
              ))}
            </div>
          )}
          {selectedMother ? (
            <p style={{ marginTop: 16, marginBottom: 0 }}>
              <Link href={`/users/${selectedMother.id}?tab=pregnancy`}>
                Open {selectedMother.fullName}&apos;s pregnancy care timeline →
              </Link>
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
