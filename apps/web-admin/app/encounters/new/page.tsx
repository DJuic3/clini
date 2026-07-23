'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SymptomPayload } from '@clini_voice_ai/shared';
import { apiFetch, getStoredUser } from '@/lib/api';

interface EncounterPatientOption {
  id: number;
  fullName: string;
}

const SYMPTOMS: { key: keyof SymptomPayload; label: string }[] = [
  { key: 'severeHeadache', label: 'Severe headache' },
  { key: 'blurredVision', label: 'Blurred vision' },
  { key: 'convulsions', label: 'Convulsions' },
  { key: 'vaginalBleeding', label: 'Vaginal bleeding' },
  { key: 'severeAbdominalPain', label: 'Severe abdominal pain' },
  { key: 'fever', label: 'Fever' },
  { key: 'reducedFetalMovement', label: 'Reduced fetal movement' },
  { key: 'unableToFeed', label: 'Under-5 unable to feed/breastfeed' },
  { key: 'vomitingEverything', label: 'Vomiting everything' },
  { key: 'lethargy', label: 'Lethargy / unconscious' },
  { key: 'chestIndrawing', label: 'Chest indrawing' },
  { key: 'rapidBreathing', label: 'Fast breathing' },
  { key: 'diarrhea', label: 'Diarrhoea / dehydration concern' },
];

export default function NewEncounterPage() {
  const router = useRouter();
  const user = getStoredUser();
  const [encounterType, setEncounterType] =
    useState<'maternal' | 'child' | 'general'>('maternal');
  const [inputMode, setInputMode] = useState<'voice' | 'form' | 'mixed'>('form');
  const [patientUserId, setPatientUserId] = useState('');
  const [patients, setPatients] = useState<EncounterPatientOption[]>([]);
  const [gestationalWeeks, setGestationalWeeks] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [otherSymptoms, setOtherSymptoms] = useState('');
  const [notes, setNotes] = useState('');
  const [transcript, setTranscript] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [error, setError] = useState('');
  const [nlpHint, setNlpHint] = useState('');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextPatientUserId = params.get('patientUserId');
    const nextEncounterType = params.get('encounterType');

    if (nextPatientUserId) setPatientUserId(nextPatientUserId);
    if (
      nextEncounterType === 'maternal' ||
      nextEncounterType === 'child' ||
      nextEncounterType === 'general'
    ) {
      setEncounterType(nextEncounterType);
    }
  }, []);

  useEffect(() => {
    setLoadingPatients(true);
    apiFetch<{ patients: EncounterPatientOption[] }>('/encounters/patient-options')
      .then((data) => setPatients(data.patients))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load patients'),
      )
      .finally(() => setLoadingPatients(false));
  }, []);

  const selectedPatient = useMemo(
    () => patients.find((patient) => String(patient.id) === patientUserId) || null,
    [patientUserId, patients],
  );

  function toggle(key: keyof SymptomPayload) {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function extractFromTranscript() {
    const text = transcript.trim();
    if (!text) {
      setError('Enter a voice transcript first.');
      return;
    }
    setExtracting(true);
    setError('');
    setNlpHint('');
    try {
      const result = await apiFetch<{
        symptoms: SymptomPayload;
        predictedCount: number;
      }>('/assistant/extract-symptoms', {
        method: 'POST',
        body: JSON.stringify({ transcript: text }),
      });
      setSelected((prev) => {
        const next = { ...prev };
        for (const [key, value] of Object.entries(result.symptoms)) {
          if (value === true) next[key] = true;
        }
        return next;
      });
      if (inputMode === 'form') setInputMode('mixed');
      setNlpHint(
        result.predictedCount > 0
          ? `Suggested ${result.predictedCount} symptom(s) from transcript. Review before saving.`
          : 'No known danger-sign keywords found in the transcript.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract symptoms');
    } finally {
      setExtracting(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const symptoms: SymptomPayload = {};
    for (const item of SYMPTOMS) {
      symptoms[item.key] = !!selected[item.key] as never;
    }
    if (encounterType === 'maternal') symptoms.isPregnant = true;
    if (gestationalWeeks) symptoms.gestationalWeeks = Number(gestationalWeeks);
    if (ageYears) {
      const age = Number(ageYears);
      if (encounterType === 'child' && age > 5) {
        setError('Child triage is limited to children up to 5 years old');
        setLoading(false);
        return;
      }
      symptoms.ageYears = age;
    } else if (encounterType === 'child') {
      setError('Enter the child age in years for under-5 triage');
      setLoading(false);
      return;
    }
    if (otherSymptoms.trim()) {
      symptoms.otherSymptoms = otherSymptoms
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }

    try {
      const result = await apiFetch<{ encounterId: number }>('/encounters', {
        method: 'POST',
        body: JSON.stringify({
          patientUserId: patientUserId ? Number(patientUserId) : undefined,
          encounterType,
          inputMode,
          symptoms,
          notes: notes || undefined,
          transcriptText: transcript.trim() || undefined,
        }),
      });
      router.push(`/encounters/${result.encounterId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create encounter');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
        <h2 style={{ marginTop: 0 }}>New triage encounter</h2>
        <p className="muted">
          Capture danger signs from a web workstation. Leave patient blank to
          create the encounter for {user?.fullName || 'the signed-in user'}.
        </p>

        <form onSubmit={onSubmit} className="grid" style={{ gap: 0 }}>
          <div className="grid grid-4">
            <div className="field">
              <label className="label">Encounter type</label>
              <select
                className="input"
                value={encounterType}
                onChange={(e) =>
                  setEncounterType(e.target.value as typeof encounterType)
                }
              >
                <option value="maternal">Maternal</option>
                <option value="child">Child under 5</option>
                <option value="general">General</option>
              </select>
            </div>
            <div className="field">
              <label className="label">Input mode</label>
              <select
                className="input"
                value={inputMode}
                onChange={(e) => setInputMode(e.target.value as typeof inputMode)}
              >
                <option value="form">Form</option>
                <option value="voice">Voice</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="patient-name">
                Patient
              </label>
              <select
                id="patient-name"
                className="input"
                value={patientUserId}
                onChange={(e) => setPatientUserId(e.target.value)}
                disabled={loadingPatients}
              >
                <option value="">
                  {user?.fullName
                    ? `Myself (${user.fullName})`
                    : 'Myself (signed-in user)'}
                </option>
                {patients
                  .filter((patient) => patient.id !== user?.id)
                  .map((patient) => (
                    <option key={patient.id} value={String(patient.id)}>
                      {patient.fullName}
                    </option>
                  ))}
              </select>
              {loadingPatients ? (
                <p className="muted">Loading patients…</p>
              ) : selectedPatient ? (
                <p className="muted">
                  Creating a {encounterType} encounter for {selectedPatient.fullName}.
                </p>
              ) : null}
            </div>
            <div className="field">
              <label className="label">
                {encounterType === 'child' ? 'Child age years (0-5)' : 'Age years'}
              </label>
              <input
                className="input"
                type="number"
                min="0"
                max={encounterType === 'child' ? 5 : undefined}
                value={ageYears}
                onChange={(e) => setAgeYears(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label className="label">Gestational weeks</label>
            <input
              className="input"
              type="number"
              min="0"
              value={gestationalWeeks}
              onChange={(e) => setGestationalWeeks(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label">Voice / free-text transcript</label>
            <textarea
              className="input"
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste or type what was said, e.g. child has fever and fast breathing"
            />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
              <button
                className="btn secondary"
                type="button"
                disabled={extracting || !transcript.trim()}
                onClick={extractFromTranscript}
              >
                {extracting ? 'Extracting…' : 'Suggest symptoms from transcript'}
              </button>
            </div>
            {nlpHint ? <p className="muted">{nlpHint}</p> : null}
          </div>

          <div className="field">
            <label className="label">Danger signs and symptoms</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {SYMPTOMS.map((item) => {
                const active = !!selected[item.key];
                return (
                  <button
                    key={String(item.key)}
                    className={`btn ${active ? '' : 'secondary'}`}
                    type="button"
                    onClick={() => toggle(item.key)}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="field">
            <label className="label">Other symptoms</label>
            <input
              className="input"
              placeholder="Comma-separated"
              value={otherSymptoms}
              onChange={(e) => setOtherSymptoms(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="label">Clinical notes</label>
            <textarea
              className="input"
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Assessing…' : 'Assess risk'}
          </button>
          {error ? <p className="error">{error}</p> : null}
        </form>
      </div>
  );
}
