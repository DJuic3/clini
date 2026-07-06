'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  ChildProfileVoiceAssist,
  type ChildVoiceCapture,
} from '@/components/ChildProfileVoiceAssist';
import {
  childProfileFields,
  createChildProfile,
  createChildSectionRecord,
  facilityFormField,
  payloadFromForm,
} from '@/lib/child-records';
import { listFacilityOptions } from '@/lib/user-admin';

type InputMode = 'form' | 'voice' | 'mixed';

export default function NewChildProfilePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string | boolean>>(() => ({
    sex: 'female',
    place_of_birth: 'unknown',
    multiple_birth_type: 'singleton',
    patient_user_id: '',
  }));
  const [error, setError] = useState('');
  const [motherLink, setMotherLink] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [facilities, setFacilities] = useState<Array<{ id: number; name: string }>>([]);
  const [saving, setSaving] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('form');
  const [entryMode, setEntryMode] = useState<'form' | 'voice-wizard'>('form');
  const [voiceReviewPending, setVoiceReviewPending] = useState(false);
  const [formTouched, setFormTouched] = useState(false);

  const fields = useMemo(
    () => [...childProfileFields, facilityFormField(facilities)],
    [facilities],
  );

  useEffect(() => {
    listFacilityOptions()
      .then(setFacilities)
      .catch(() => setFacilities([]));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const motherUserId = params.get('motherUserId');
    if (!motherUserId) return;
    setMotherLink({
      id: motherUserId,
      name: params.get('motherName') || 'Selected mother',
    });
    setValues((current) => ({
      ...current,
      patient_user_id: motherUserId,
    }));
  }, []);

  function handleFieldChange(name: string, value: string | boolean) {
    setFormTouched(true);
    if (inputMode === 'voice') {
      setInputMode('mixed');
    }
    setValues((current) => ({ ...current, [name]: value }));
  }

  function applyVoiceCapture(captured: ChildVoiceCapture) {
    setValues((current) => ({
      ...current,
      ...captured,
    }));
    setVoiceReviewPending(true);
    setEntryMode('form');
    setInputMode(formTouched || inputMode === 'mixed' ? 'mixed' : 'voice');
  }

  async function submit() {
    setSaving(true);
    setError('');
    try {
      const params = new URLSearchParams(window.location.search);
      const motherUserId = params.get('motherUserId');
      const motherName = params.get('motherName') || 'Mother / guardian';
      const payload = payloadFromForm(values, fields);
      const existingNotes = String(values.notes || '').trim();
      if (inputMode !== 'form') {
        const voiceNote = `[Profile captured with ${inputMode} input — confirm details before saving.]`;
        payload.notes = existingNotes
          ? `${voiceNote} ${existingNotes}`
          : voiceNote;
      }
      const childId = await createChildProfile({
        ...payload,
        patient_user_id: values.patient_user_id
          ? Number(values.patient_user_id)
          : null,
        facility_id:
          payload.facility_id === null || payload.facility_id === undefined
            ? null
            : Number(payload.facility_id),
      });
      if (motherUserId) {
        await createChildSectionRecord(childId, 'guardians', {
          linked_user_id: Number(motherUserId),
          full_name: motherName,
          relationship: 'mother',
          identity_type: 'none',
          is_primary: true,
          lives_with_child: true,
          has_medical_decision_authority: true,
        });
      }
      router.push(`/children/profile-${childId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create child profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link className="muted" href="/children">
            ← Back to children
          </Link>
          <h2>Create child profile</h2>
          <p className="muted">
            Capture the core child identity details first. Health records,
            guardians, birth history, and monitoring records can be added from
            the profile page.
          </p>
          {motherLink ? (
            <div className="stat" style={{ marginTop: 14 }}>
              <h3>Linked mother</h3>
              <p style={{ fontSize: '1rem' }}>
                This child record will be linked to {motherLink.name}.
              </p>
              <Link className="btn secondary" href={`/users/${motherLink.id}`}>
                View mother profile
              </Link>
            </div>
          ) : (
            <p className="muted">
              To create a mother first, go to{' '}
              <Link href="/mothers/new">Create mother</Link>.
            </p>
          )}
        </div>

        <div className="card">
          <div className="input-mode-bar">
            <div>
              <p className="label">How to enter details</p>
              <p className="muted">
                Use the form, or say <strong>Hey Bravo Ai</strong> /{' '}
                <strong>Hie Bravo Ai</strong>, then <strong>next</strong> to
                move through voice assist.
              </p>
            </div>
            <div className="input-mode-actions">
              <button
                className={`btn ${entryMode === 'form' ? '' : 'secondary'}`}
                type="button"
                onClick={() => setEntryMode('form')}
              >
                Form
              </button>
              <button
                className={`btn ${entryMode === 'voice-wizard' ? '' : 'secondary'}`}
                type="button"
                onClick={() => {
                  setEntryMode('voice-wizard');
                  setVoiceReviewPending(false);
                }}
              >
                Voice assist
              </button>
            </div>
          </div>

          {voiceReviewPending ? (
            <div className="clinical-confirmation voice-review-banner">
              <strong>Review voice-captured details</strong>
              <p className="muted">
                Check name spelling, date of birth, and sex below before
                creating the profile.
              </p>
            </div>
          ) : null}

          {error ? <p className="error">{error}</p> : null}

          {entryMode === 'voice-wizard' ? (
            <ChildProfileVoiceAssist
              onApply={applyVoiceCapture}
              onCancel={() => setEntryMode('form')}
            />
          ) : (
            <ChildRecordForm
              fields={fields}
              values={values}
              saving={saving}
              submitLabel="Create child profile"
              onChange={handleFieldChange}
              onSubmit={submit}
              onCancel={() => router.push('/children')}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}
