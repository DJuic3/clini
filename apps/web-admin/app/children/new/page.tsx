'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  childProfileFields,
  createChildProfile,
  createChildSectionRecord,
  payloadFromForm,
} from '@/lib/child-records';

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
  const [saving, setSaving] = useState(false);

  const fields = useMemo(() => childProfileFields, []);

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

  async function submit() {
    setSaving(true);
    setError('');
    try {
      const params = new URLSearchParams(window.location.search);
      const motherUserId = params.get('motherUserId');
      const motherName = params.get('motherName') || 'Mother / guardian';
      const childId = await createChildProfile(payloadFromForm(values, fields));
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
          {error ? <p className="error">{error}</p> : null}
          <ChildRecordForm
            fields={fields}
            values={values}
            saving={saving}
            submitLabel="Create child profile"
            onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
            onSubmit={submit}
            onCancel={() => router.push('/children')}
          />
        </div>
      </div>
    </AppShell>
  );
}
