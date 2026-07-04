'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SymptomPayload } from '@clini_voice_ai/shared';
import AppShell from '@/components/AppShell';
import { apiFetch, getStoredUser } from '@/lib/api';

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
  const [gestationalWeeks, setGestationalWeeks] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [otherSymptoms, setOtherSymptoms] = useState('');
  const [notes, setNotes] = useState('');
  const [patientName, setPatientName] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nextPatientUserId = params.get('patientUserId');
    const nextEncounterType = params.get('encounterType');
    const nextPatientName = params.get('patientName');

    if (nextPatientUserId) setPatientUserId(nextPatientUserId);
    if (
      nextEncounterType === 'maternal' ||
      nextEncounterType === 'child' ||
      nextEncounterType === 'general'
    ) {
      setEncounterType(nextEncounterType);
    }
    if (nextPatientName) setPatientName(nextPatientName);
  }, []);

  function toggle(key: keyof SymptomPayload) {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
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
    <AppShell>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>New triage encounter</h2>
        <p className="muted">
          Capture danger signs from a web workstation. Leave patient ID blank to
          create the encounter for {user?.fullName || 'the signed-in user'}.
        </p>
        {patientName ? (
          <div className="stat" style={{ marginBottom: 18 }}>
            <h3>Selected patient</h3>
            <p style={{ fontSize: '1rem' }}>
              Creating a {encounterType} health record for {patientName}.
            </p>
          </div>
        ) : null}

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
              <label className="label">Patient user ID</label>
              <input
                className="input"
                type="number"
                min="1"
                value={patientUserId}
                onChange={(e) => setPatientUserId(e.target.value)}
              />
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
    </AppShell>
  );
}
