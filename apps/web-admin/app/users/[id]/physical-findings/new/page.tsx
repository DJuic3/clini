'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import { payloadFromForm } from '@/lib/child-records';
import {
  defaultValuesForFields,
  patientPhysicalFindingFields,
} from '@/lib/patient-records';
import { createPatientPhysicalFinding } from '@/lib/user-admin';

export default function NewPatientPhysicalFindingPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const userId = Number(params.id);
  const [values, setValues] = useState<Record<string, string | boolean>>(() =>
    defaultValuesForFields(patientPhysicalFindingFields),
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    setError('');
    try {
      await createPatientPhysicalFinding(
        userId,
        payloadFromForm(values, patientPhysicalFindingFields),
      );
      router.push(`/users/${userId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save physical finding',
      );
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
          <h2>Add mother physical finding / deformity</h2>
          <p className="muted">
            Capture deformities, disabilities, congenital anomalies, injuries,
            obstetric findings, and other physical exam notes.
          </p>
        </div>
        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          <ChildRecordForm
            fields={patientPhysicalFindingFields}
            values={values}
            saving={saving}
            submitLabel="Save physical finding"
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
