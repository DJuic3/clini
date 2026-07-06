'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  childProfileFields,
  ensureChildProfile,
  facilityFormField,
  getChildDetail,
  normalizeInitialValue,
  numericChildId,
  payloadFromForm,
  updateChildProfile,
} from '@/lib/child-records';
import { listFacilityOptions } from '@/lib/user-admin';

export default function EditChildProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const childRef = params.id;
  const childId = numericChildId(childRef);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [linkedMother, setLinkedMother] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [facilities, setFacilities] = useState<Array<{ id: number; name: string }>>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
    if (!childRef.startsWith('encounter-')) {
      return;
    }

    setLoading(true);
    ensureChildProfile(childRef)
      .then((profileId) => {
        router.replace(`/children/profile-${profileId}/edit`);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Failed to prepare child profile',
        );
        setLoading(false);
      });
  }, [childRef, router]);

  useEffect(() => {
    if (!childRef.startsWith('profile-')) {
      return;
    }

    setLoading(true);
    getChildDetail(childRef)
      .then((child) => {
        const nextValues: Record<string, string | boolean> = {};
        fields.forEach((field) => {
          const value = child.profile[field.name];
          if (field.name === 'full_name' && child.identity?.childName) {
            nextValues[field.name] = normalizeInitialValue(child.identity.childName);
            return;
          }
          nextValues[field.name] = normalizeInitialValue(value);
        });
        const patientUserId = child.profile.patient_user_id;
        if (patientUserId) {
          const motherName =
            child.identity?.motherName ||
            String(child.profile.mother_name || child.profile.patient_user_name || 'Linked mother');
          setLinkedMother({
            id: Number(patientUserId),
            name: motherName,
          });
        } else {
          setLinkedMother(null);
        }
        setValues(nextValues);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load child profile'),
      )
      .finally(() => setLoading(false));
  }, [childRef, fields]);

  async function submit() {
    if (!childRef.startsWith('profile-')) {
      return;
    }

    setSaving(true);
    setError('');
    try {
      await updateChildProfile(childId, payloadFromForm(values, fields));
      router.push(`/children/${childRef}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update child profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link className="muted" href={`/children/${childRef}`}>
            ← Back to child
          </Link>
          <h2>Edit child profile</h2>
          <p className="muted">Update the child identity and registration details.</p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading child profile…</p> : null}
          {!loading ? (
            <>
              {linkedMother ? (
                <div className="stat" style={{ marginBottom: 20 }}>
                  <h3>Linked mother</h3>
                  <p style={{ fontSize: '1rem' }}>{linkedMother.name}</p>
                  <Link className="btn secondary" href={`/users/${linkedMother.id}`}>
                    View mother profile
                  </Link>
                </div>
              ) : null}
              <ChildRecordForm
                fields={fields}
                values={values}
                saving={saving}
                submitLabel="Save profile"
                onChange={(name, value) =>
                  setValues((current) => ({ ...current, [name]: value }))
                }
                onSubmit={submit}
                onCancel={() => router.push(`/children/${childRef}`)}
              />
            </>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
