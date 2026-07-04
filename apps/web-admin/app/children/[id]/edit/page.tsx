'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  childProfileFields,
  getChildDetail,
  normalizeInitialValue,
  numericChildId,
  payloadFromForm,
  updateChildProfile,
} from '@/lib/child-records';

export default function EditChildProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const childRef = params.id;
  const childId = numericChildId(childRef);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fields = useMemo(() => childProfileFields, []);

  useEffect(() => {
    setLoading(true);
    getChildDetail(childRef)
      .then((child) => {
        const nextValues: Record<string, string | boolean> = {};
        fields.forEach((field) => {
          nextValues[field.name] = normalizeInitialValue(child.profile[field.name]);
        });
        setValues(nextValues);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load child profile'),
      )
      .finally(() => setLoading(false));
  }, [childRef, fields]);

  async function submit() {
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
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
