'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import { payloadFromForm } from '@/lib/child-records';
import {
  defaultValuesForFields,
  patientLabResultFields,
} from '@/lib/patient-records';
import { createPatientLabResult } from '@/lib/user-admin';

export default function NewPatientLabResultPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const userId = Number(params.id);
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    defaultValuesForFields(patientLabResultFields),
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError('');
    try {
      await createPatientLabResult(
        userId,
        payloadFromForm(values, patientLabResultFields),
      );
      router.push(`/users/${userId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lab result');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link className="muted" href={`/users/${userId}`}>
            ← Back to mother
          </Link>
          <h2>Add mother lab / blood result</h2>
          <p className="muted">
            Capture blood, urine, or other lab results such as HB, blood group,
            HIV, malaria, glucose, urinalysis, or syphilis tests.
          </p>
        </div>
        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <ChildRecordForm
            fields={patientLabResultFields}
            values={values}
            saving={saving}
            submitLabel="Save lab result"
            onChange={(name, value) =>
              setValues((current) => ({ ...current, [name]: value }))
            }
            onSubmit={submit}
            onCancel={() => router.push(`/users/${userId}`)}
          />
        </div>
      </div>
    </AppShell>
  );
}
