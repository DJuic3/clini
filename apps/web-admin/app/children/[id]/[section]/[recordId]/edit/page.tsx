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
  getChildDetail,
  normalizeInitialValue,
  numericChildId,
  payloadFromForm,
  sectionFields,
  titleize,
  updateChildSectionRecord,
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

function recordsForSection(
  child: Awaited<ReturnType<typeof getChildDetail>>,
  section: ChildRecordSection,
  alertType: ChildAlertType,
) {
  if (section === 'health-records') return child.healthRecords;
  if (section === 'lab-results') return child.labResults;
  if (section === 'physical-findings') return child.physicalFindings;
  if (section === 'alerts') {
    if (alertType === 'risk-flags') return child.riskFlags;
    if (alertType === 'conditions') return child.conditions;
    return child[alertType];
  }
  return child[section];
}

export default function EditChildSectionRecordPage() {
  const params = useParams<{ id: string; section: string; recordId: string }>();
  const router = useRouter();
  const childRef = params.id;
  const childId = numericChildId(childRef);
  const recordId = Number(params.recordId);
  const section = params.section;
  const [alertType, setAlertType] = useState<ChildAlertType>('allergies');
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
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
    if (!isSection(section)) return;
    setLoading(true);
    getChildDetail(childRef)
      .then((child) => {
        const record = recordsForSection(child, section, alertType).find(
          (item) => Number(item.id) === recordId,
        );
        if (!record) {
          setError('Record not found');
          return;
        }
        const nextValues: Record<string, string | boolean> = {};
        fields.forEach((field) => {
          nextValues[field.name] = normalizeInitialValue(record[field.name]);
        });
        setValues(nextValues);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load record'),
      )
      .finally(() => setLoading(false));
  }, [alertType, childRef, fields, recordId, section]);

  async function submit() {
    if (!isSection(section)) return;
    setSaving(true);
    setError('');
    try {
      await updateChildSectionRecord(
        childId,
        section,
        recordId,
        payloadFromForm(values, fields),
        section === 'alerts' ? alertType : undefined,
      );
      router.push(`/children/${childRef}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update record');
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
          <h2>Edit {section === 'alerts' ? titleize(alertType) : titleize(section)}</h2>
          <p className="muted">Update this child clinical record.</p>
        </div>

        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {loading ? <p className="muted">Loading record…</p> : null}
          {!loading && !error ? (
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
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}
