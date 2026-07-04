'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import {
  alertFields,
  type ChildAlertType,
  type ChildRecordSection,
  createChildSectionRecord,
  ensureChildProfile,
  payloadFromForm,
  sectionFields,
  titleize,
} from '@/lib/child-records';

const alertTypes: ChildAlertType[] = [
  'allergies',
  'conditions',
  'medications',
  'illnesses',
  'risk-flags',
];

function isSection(value: string): value is ChildRecordSection {
  return [
    'guardians',
    'growth',
    'feeding',
    'immunizations',
    'lab-results',
    'physical-findings',
    'health-records',
    'alerts',
  ].includes(value);
}

export default function NewChildSectionRecordPage() {
  const params = useParams<{ id: string; section: string }>();
  const router = useRouter();
  const childRef = params.id;
  const section = params.section;
  const [alertType, setAlertType] = useState<ChildAlertType>('allergies');
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get('type');
    if (type && alertTypes.includes(type as ChildAlertType)) {
      setAlertType(type as ChildAlertType);
    }
  }, []);

  const fields = useMemo(() => {
    if (!isSection(section)) return [];
    return section === 'alerts' ? alertFields[alertType] : sectionFields[section];
  }, [alertType, section]);

  useEffect(() => {
    const defaults: Record<string, string | boolean> = {};
    const now = new Date();
    const currentLocalDateTime = new Date(
      now.getTime() - now.getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 16);
    const currentDate = currentLocalDateTime.slice(0, 10);
    fields.forEach((field) => {
      if (field.type === 'checkbox') {
        defaults[field.name] = ['lives_with_child', 'has_medical_decision_authority', 'is_active'].includes(
          field.name,
        );
      } else if (field.type === 'select') {
        defaults[field.name] = field.options?.[0]?.value || '';
      } else if (
        field.type === 'datetime-local' &&
        ['measured_at', 'recorded_at', 'record_date', 'result_date'].includes(
          field.name,
        )
      ) {
        defaults[field.name] = currentLocalDateTime;
      } else if (field.type === 'date' && field.name === 'start_date') {
        defaults[field.name] = currentDate;
      } else {
        defaults[field.name] = '';
      }
    });
    setValues(defaults);
  }, [fields]);

  async function submit() {
    if (!isSection(section)) return;
    setSaving(true);
    setError('');
    try {
      const childId = await ensureChildProfile(childRef);
      await createChildSectionRecord(
        childId,
        section,
        payloadFromForm(values, fields),
        section === 'alerts' ? alertType : undefined,
      );
      router.push(`/children/profile-${childId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSaving(false);
    }
  }

  if (!isSection(section)) {
    return (
      <AppShell>
        <div className="card">
          <p className="error">Invalid child record section.</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <Link className="muted" href={`/children/${childRef}`}>
            ← Back to child
          </Link>
          <h2>Add {section === 'alerts' ? titleize(alertType) : titleize(section)}</h2>
          <p className="muted">
            Add this record to the child profile. You can view it again from the
            child detail tabs.
          </p>
        </div>

        <div className="card">
          {section === 'alerts' ? (
            <div className="field">
              <label className="label" htmlFor="alert-type">
                Alert type
              </label>
              <select
                id="alert-type"
                className="input"
                value={alertType}
                onChange={(event) => setAlertType(event.target.value as ChildAlertType)}
              >
                {alertTypes.map((type) => (
                  <option key={type} value={type}>
                    {titleize(type)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          {error ? <p className="error">{error}</p> : null}
          <ChildRecordForm
            fields={fields}
            values={values}
            saving={saving}
            submitLabel="Save record"
            onChange={(name, value) =>
              setValues((current) => ({ ...current, [name]: value }))
            }
            onSubmit={submit}
            onCancel={() => router.push(`/children/${childRef}`)}
          />
        </div>
      </div>
    </AppShell>
  );
}
