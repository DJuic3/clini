'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  birthHistoryFields,
  ensureChildProfile,
  getChildDetail,
  normalizeInitialValue,
  payloadFromForm,
  saveBirthHistory,
} from '@/lib/child-records';

export default function EditBirthHistoryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const childRef = params.id;
  const fields = useMemo(() => birthHistoryFields, []);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    getChildDetail(childRef)
      .then((child) => {
        const birthHistory = child.birthHistory || {};
        const nextValues: Record<string, string | boolean> = {};
        fields.forEach((field) => {
          nextValues[field.name] = normalizeInitialValue(birthHistory[field.name]);
        });
        setValues(nextValues);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load birth history'),
      )
      .finally(() => setLoading(false));
  }, [childRef, fields]);

  async function submit() {
    setSaving(true);
    setError('');
    try {
      const childId = await ensureChildProfile(childRef);
      await saveBirthHistory(childId, payloadFromForm(values, fields));
      router.push(`/children/profile-${childId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save birth history');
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
          <h2>Edit birth history</h2>
          <p className="muted">
            Record delivery details, APGAR scores, NICU admission, and early-life
            conditions.
          </p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading birth history…</p> : null}
          {!loading ? (
            <ChildRecordForm
              fields={fields}
              values={values}
              saving={saving}
              submitLabel="Save birth history"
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
