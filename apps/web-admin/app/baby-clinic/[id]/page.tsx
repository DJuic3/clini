'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ChildRecordForm } from '@/components/ChildRecordForm';
import { getStoredUser } from '@/lib/api';
import {
  alertFields,
  birthHistoryFields,
  childProfileFields,
  type ChildAlertType,
  type ChildhoodDisease,
  type ChildRecordSection,
  createChildSectionRecord,
  defaultValuesForChildFields,
  ensureChildProfile,
  facilityFormField,
  formatChildProfileForDisplay,
  getChildDetail,
  listChildhoodDiseases,
  normalizeInitialValue,
  payloadFromForm,
  saveBirthHistory,
  sectionFields,
  titleize,
  updateChildProfile,
  withDiseaseOptions,
  withFacilityOptions,
} from '@/lib/child-records';
import { listFacilityOptions, type ChildDetail } from '@/lib/user-admin';
import { resolveChildDisplayName } from '@clini_voice_ai/shared';

type BabyClinicTab =
  | 'personal'
  | 'growth'
  | 'immunizations'
  | 'milestones'
  | 'nutrition'
  | 'visits'
  | 'sick'
  | 'illnesses'
  | 'medications'
  | 'labs'
  | 'appointments'
  | 'mother'
  | 'birth'
  | 'education';

type ActiveForm =
  | { kind: 'section'; section: ChildRecordSection; alertType?: ChildAlertType }
  | { kind: 'birth' }
  | { kind: 'personal' };

const tabs: Array<{ id: BabyClinicTab; label: string }> = [
  { id: 'personal', label: 'Child personal details' },
  { id: 'growth', label: 'Growth Monitoring' },
  { id: 'immunizations', label: 'Immunization Management' },
  { id: 'milestones', label: 'Developmental Milestones' },
  { id: 'nutrition', label: 'Nutrition Assessment' },
  { id: 'visits', label: 'Clinic Visits' },
  { id: 'sick', label: 'Sick Child Assessment' },
  { id: 'illnesses', label: 'Past Illnesses' },
  { id: 'medications', label: 'Medication Management' },
  { id: 'labs', label: 'Laboratory Requests' },
  { id: 'appointments', label: 'Appointment Management' },
  { id: 'mother', label: 'Mother Information' },
  { id: 'birth', label: 'Birth Information' },
  { id: 'education', label: 'Health Education' },
];

const tabSection: Partial<
  Record<BabyClinicTab, { section: ChildRecordSection; alertType?: ChildAlertType }>
> = {
  growth: { section: 'growth' },
  immunizations: { section: 'immunizations' },
  milestones: { section: 'milestones' },
  nutrition: { section: 'nutrition' },
  visits: { section: 'clinic-visits' },
  sick: { section: 'sick-assessments' },
  illnesses: { section: 'alerts', alertType: 'illnesses' },
  medications: { section: 'alerts', alertType: 'medications' },
  labs: { section: 'lab-requests' },
  appointments: { section: 'appointments' },
  mother: { section: 'guardians' },
  education: { section: 'health-education' },
};

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
    if (match) return match[1];
  }
  return String(value);
}

function DetailRow({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="detail-row">
      <div className="detail-label">{label}</div>
      <div className="detail-value">{displayValue(value)}</div>
    </div>
  );
}

function RecordTable({
  rows,
  columns,
  emptyText,
}: {
  rows: Array<Record<string, unknown>>;
  columns: Array<{ key: string; label: string }>;
  emptyText: string;
}) {
  if (rows.length === 0) {
    return <p className="muted">{emptyText}</p>;
  }

  return (
    <table className="table">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key}>{column.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={String(row.id)}>
            {columns.map((column) => (
              <td key={column.key}>
                {displayValue(
                  typeof row[column.key] === 'string' &&
                    String(row[column.key]).includes('T')
                    ? String(row[column.key]).replace('T', ' ').slice(0, 16)
                    : row[column.key],
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function BabyClinicChildPage() {
  const params = useParams<{ id: string }>();
  const childRef = params.id;
  const [child, setChild] = useState<ChildDetail | null>(null);
  const [tab, setTab] = useState<BabyClinicTab>('personal');
  const [activeForm, setActiveForm] = useState<ActiveForm | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [facilities, setFacilities] = useState<Array<{ id: number; name: string }>>([]);
  const [diseases, setDiseases] = useState<ChildhoodDisease[]>([]);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const user = getStoredUser();
  const canManage = Boolean(user?.permissions.includes('baby_clinic:manage'));

  async function reloadChild() {
    const next = await getChildDetail(childRef);
    setChild(next);
    return next;
  }

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    const match = tabs.find((item) => item.id === requested);
    if (match) setTab(match.id);
  }, []);

  useEffect(() => {
    setLoading(true);
    getChildDetail(childRef)
      .then(setChild)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load child'),
      )
      .finally(() => setLoading(false));
  }, [childRef]);

  useEffect(() => {
    listFacilityOptions()
      .then(setFacilities)
      .catch(() => setFacilities([]));
    listChildhoodDiseases()
      .then(setDiseases)
      .catch(() => setDiseases([]));
  }, []);

  useEffect(() => {
    setActiveForm(null);
    setFormError('');
  }, [tab]);

  const formFields = useMemo(() => {
    if (!activeForm) return [];
    let fields =
      activeForm.kind === 'personal'
        ? [...childProfileFields, facilityFormField(facilities)]
        : activeForm.kind === 'birth'
          ? birthHistoryFields
          : activeForm.section === 'alerts'
            ? alertFields[activeForm.alertType || 'medications']
            : sectionFields[activeForm.section];
    if (activeForm.kind === 'section') {
      fields = withFacilityOptions(fields, facilities);
      if (
        activeForm.section === 'sick-assessments' ||
        activeForm.alertType === 'illnesses'
      ) {
        fields = withDiseaseOptions(fields, diseases);
      }
    }
    return fields;
  }, [activeForm, diseases, facilities]);

  function openSectionForm(section: ChildRecordSection, alertType?: ChildAlertType) {
    const fields =
      section === 'alerts'
        ? alertFields[alertType || 'medications']
        : sectionFields[section];
    const defaults = defaultValuesForChildFields(fields);
    if (section === 'guardians') {
      defaults.relationship = 'mother';
      defaults.is_primary = true;
      defaults.lives_with_child = true;
      defaults.has_medical_decision_authority = true;
    }
    const childFacilityId = child?.profile?.facility_id;
    if (
      fields.some((field) => field.name === 'facility_id') &&
      childFacilityId != null &&
      childFacilityId !== ''
    ) {
      defaults.facility_id = String(childFacilityId);
    }
    setValues(defaults);
    setFormError('');
    setActiveForm({ kind: 'section', section, alertType });
  }

  function openBirthForm(current: ChildDetail) {
    const nextValues: Record<string, string | boolean> = {};
    birthHistoryFields.forEach((field) => {
      nextValues[field.name] = normalizeInitialValue(
        current.birthHistory?.[field.name],
      );
    });
    setValues(nextValues);
    setFormError('');
    setActiveForm({ kind: 'birth' });
  }

  function openPersonalForm(current: ChildDetail) {
    const fields = [...childProfileFields, facilityFormField(facilities)];
    const nextValues: Record<string, string | boolean> = {};
    fields.forEach((field) => {
      if (field.name === 'full_name' && current.identity?.childName) {
        nextValues[field.name] = normalizeInitialValue(current.identity.childName);
        return;
      }
      nextValues[field.name] = normalizeInitialValue(current.profile[field.name]);
    });
    setValues(nextValues);
    setFormError('');
    setActiveForm({ kind: 'personal' });
  }

  async function submitForm() {
    if (!activeForm) return;
    setSaving(true);
    setFormError('');
    try {
      const childId = await ensureChildProfile(childRef);
      if (activeForm.kind === 'personal') {
        await updateChildProfile(
          childId,
          payloadFromForm(values, formFields),
        );
      } else if (activeForm.kind === 'birth') {
        await saveBirthHistory(childId, payloadFromForm(values, formFields));
      } else {
        await createChildSectionRecord(
          childId,
          activeForm.section,
          payloadFromForm(values, formFields),
          activeForm.alertType,
        );
      }
      await reloadChild();
      setActiveForm(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSaving(false);
    }
  }

  const displayName = child
    ? resolveChildDisplayName(String(child.profile?.full_name || ''), {
        confirmedName: child.identity?.childName,
      })
    : `Child ${childRef}`;

  const mothers = (child?.guardians || []).filter((guardian) =>
    ['mother', 'caregiver'].includes(String(guardian.relationship || '').toLowerCase()),
  );
  const profileRows = child
    ? formatChildProfileForDisplay(child.profile, child.identity)
    : [];

  function renderAddButton(label = 'Add record') {
    if (!canManage || !child) return null;
    const mapping = tabSection[tab];
    if (!mapping) return null;
    return (
      <div style={{ marginBottom: 14 }}>
        <button
          className="btn"
          type="button"
          onClick={() => openSectionForm(mapping.section, mapping.alertType)}
        >
          {label}
        </button>
      </div>
    );
  }

  const formTitle = useMemo(() => {
    if (!activeForm) return '';
    if (activeForm.kind === 'personal') return 'Edit personal details';
    if (activeForm.kind === 'birth') {
      return child?.birthHistory ? 'Edit birth information' : 'Add birth information';
    }
    const titles: Partial<Record<ChildRecordSection, string>> = {
      growth: 'Add growth monitoring',
      immunizations: 'Add immunization',
      milestones: 'Add developmental milestone',
      nutrition: 'Add nutrition assessment',
      'clinic-visits': 'Add clinic visit',
      'sick-assessments': 'Add sick child assessment',
      alerts: 'Add medication',
      'lab-requests': 'Add laboratory request',
      appointments: 'Add appointment',
      guardians: 'Add mother / guardian',
      'health-education': 'Add health education',
    };
    if (activeForm.alertType === 'illnesses') return 'Add past illness';
    if (activeForm.alertType === 'medications') return 'Add medication';
    return titles[activeForm.section] || 'Add record';
  }, [activeForm, child?.birthHistory]);

  useEffect(() => {
    if (!activeForm) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setActiveForm(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeForm]);

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 12,
            alignItems: 'flex-start',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <Link href="/baby-clinic" className="muted">
              ← Back to baby clinic
            </Link>
            <h2 style={{ marginBottom: 0 }}>{displayName}</h2>
            <p className="muted" style={{ marginBottom: 0 }}>
              Baby clinic record managed by caregivers and admins.
            </p>
          </div>
        </div>
        {error ? <p className="error">{error}</p> : null}
        {loading ? <p className="muted">Loading baby clinic record…</p> : null}
      </div>

      {child ? (
        <div className="card">
          <div className="tabs" role="tablist" aria-label="Baby clinic sections">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`tab-button ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ marginTop: 18 }}>
            {tab === 'personal' ? (
              <div className="grid" style={{ gap: 14 }}>
                {canManage ? (
                  <div>
                    <button
                      className="btn"
                      type="button"
                      onClick={() => openPersonalForm(child)}
                    >
                      Edit personal details
                    </button>
                  </div>
                ) : null}
                <div className="detail-list">
                  {profileRows.map((row) => (
                    <DetailRow
                      key={row.label}
                      label={titleize(row.label)}
                      value={row.value}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {tab === 'growth' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.growth || []}
                  emptyText="No growth monitoring records yet."
                  columns={[
                    { key: 'measured_at', label: 'Measured' },
                    { key: 'age_months', label: 'Age (mo)' },
                    { key: 'weight_kg', label: 'Weight' },
                    { key: 'length_height_cm', label: 'Length/height' },
                    { key: 'muac_cm', label: 'MUAC' },
                    { key: 'nutrition_status', label: 'Status' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'immunizations' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.immunizations || []}
                  emptyText="No immunization records yet."
                  columns={[
                    { key: 'vaccine_type', label: 'Vaccine' },
                    { key: 'dose_label', label: 'Dose' },
                    { key: 'status', label: 'Status' },
                    { key: 'date_given', label: 'Given' },
                    { key: 'next_scheduled_date', label: 'Next due' },
                    { key: 'clinic_name', label: 'Clinic' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'milestones' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.milestones || []}
                  emptyText="No developmental milestones recorded yet."
                  columns={[
                    { key: 'assessed_at', label: 'Assessed' },
                    { key: 'age_months', label: 'Age (mo)' },
                    { key: 'domain', label: 'Domain' },
                    { key: 'milestone_name', label: 'Milestone' },
                    { key: 'status', label: 'Status' },
                    { key: 'notes', label: 'Notes' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'nutrition' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.nutrition || []}
                  emptyText="No nutrition assessments yet."
                  columns={[
                    { key: 'assessed_at', label: 'Assessed' },
                    { key: 'feeding_type', label: 'Feeding' },
                    { key: 'appetite', label: 'Appetite' },
                    { key: 'nutrition_status', label: 'Status' },
                    { key: 'muac_cm', label: 'MUAC' },
                    { key: 'notes', label: 'Notes' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'visits' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.clinicVisits || []}
                  emptyText="No clinic visits recorded yet."
                  columns={[
                    { key: 'visit_at', label: 'Visit' },
                    { key: 'visit_type', label: 'Type' },
                    { key: 'chief_complaint', label: 'Complaint' },
                    { key: 'findings', label: 'Findings' },
                    { key: 'plan', label: 'Plan' },
                    { key: 'next_visit_date', label: 'Next visit' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'sick' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.sickAssessments || []}
                  emptyText="No sick child assessments yet."
                  columns={[
                    { key: 'assessed_at', label: 'Assessed' },
                    { key: 'disease_name', label: 'Disease' },
                    { key: 'symptoms_summary', label: 'Symptoms' },
                    { key: 'danger_signs', label: 'Danger signs' },
                    { key: 'classification', label: 'Classification' },
                    { key: 'severity', label: 'Severity' },
                    { key: 'action_taken', label: 'Action' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'illnesses' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.illnesses || []}
                  emptyText="No past illnesses recorded yet."
                  columns={[
                    { key: 'disease_name', label: 'Disease' },
                    { key: 'illness_name', label: 'Illness' },
                    { key: 'onset_date', label: 'Onset' },
                    { key: 'resolved_date', label: 'Resolved' },
                    { key: 'outcome', label: 'Outcome' },
                    { key: 'treatment_summary', label: 'Treatment' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'medications' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.medications || []}
                  emptyText="No medications recorded yet."
                  columns={[
                    { key: 'medication_name', label: 'Medication' },
                    { key: 'dose_text', label: 'Dose' },
                    { key: 'frequency_text', label: 'Frequency' },
                    { key: 'status', label: 'Status' },
                    { key: 'start_date', label: 'Start' },
                    { key: 'prescribed_by', label: 'Prescribed by' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'labs' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.labRequests || []}
                  emptyText="No laboratory requests yet."
                  columns={[
                    { key: 'requested_at', label: 'Requested' },
                    { key: 'test_name', label: 'Test' },
                    { key: 'priority', label: 'Priority' },
                    { key: 'status', label: 'Status' },
                    { key: 'reason', label: 'Reason' },
                    { key: 'result_summary', label: 'Result' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'appointments' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.appointments || []}
                  emptyText="No appointments scheduled yet."
                  columns={[
                    { key: 'scheduled_at', label: 'Scheduled' },
                    { key: 'appointment_type', label: 'Type' },
                    { key: 'status', label: 'Status' },
                    { key: 'purpose', label: 'Purpose' },
                    { key: 'notes', label: 'Notes' },
                  ]}
                />
              </>
            ) : null}

            {tab === 'mother' ? (
              <div className="grid" style={{ gap: 14 }}>
                {renderAddButton('Add mother / guardian')}
                {mothers.length === 0 && (child.guardians || []).length === 0 ? (
                  <p className="muted">No mother/guardian information linked yet.</p>
                ) : null}
                {(mothers.length ? mothers : child.guardians || []).map((guardian) => (
                  <div
                    key={String(guardian.id || guardian.full_name)}
                    className="card"
                    style={{ padding: 16, boxShadow: 'none' }}
                  >
                    <h3 style={{ marginTop: 0 }}>
                      {displayValue(guardian.full_name)}
                    </h3>
                    <div className="detail-list">
                      <DetailRow
                        label="Relationship"
                        value={titleize(String(guardian.relationship || 'guardian'))}
                      />
                      <DetailRow label="Phone" value={guardian.phone} />
                      <DetailRow label="Address" value={guardian.address} />
                      <DetailRow
                        label="Preferred language"
                        value={guardian.preferred_language}
                      />
                    </div>
                  </div>
                ))}
                {child.identity?.motherName ? (
                  <DetailRow label="Mother name" value={child.identity.motherName} />
                ) : null}
              </div>
            ) : null}

            {tab === 'birth' ? (
              <div className="grid" style={{ gap: 14 }}>
                {canManage ? (
                  <div>
                    <button
                      className="btn"
                      type="button"
                      onClick={() => openBirthForm(child)}
                    >
                      {child.birthHistory
                        ? 'Edit birth information'
                        : 'Add birth information'}
                    </button>
                  </div>
                ) : null}
                {child.birthHistory ? (
                  <div className="detail-list">
                    {Object.entries(child.birthHistory)
                      .filter(
                        ([key]) =>
                          ![
                            'id',
                            'child_id',
                            'recorded_by_user_id',
                            'updated_by_user_id',
                            'created_at',
                            'updated_at',
                          ].includes(key),
                      )
                      .map(([key, value]) => (
                        <DetailRow key={key} label={titleize(key)} value={value} />
                      ))}
                  </div>
                ) : (
                  <p className="muted">No birth information recorded yet.</p>
                )}
              </div>
            ) : null}

            {tab === 'education' ? (
              <>
                {renderAddButton()}
                <RecordTable
                  rows={child.healthEducation || []}
                  emptyText="No health education sessions recorded yet."
                  columns={[
                    { key: 'provided_at', label: 'Provided' },
                    { key: 'topic', label: 'Topic' },
                    { key: 'audience', label: 'Audience' },
                    { key: 'method', label: 'Method' },
                    { key: 'summary', label: 'Summary' },
                    { key: 'follow_up_needed', label: 'Follow-up' },
                  ]}
                />
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeForm ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setActiveForm(null)}
        >
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="baby-clinic-form-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <h3 id="baby-clinic-form-title">{formTitle}</h3>
              <button
                className="modal-close"
                type="button"
                aria-label="Close"
                onClick={() => setActiveForm(null)}
              >
                ×
              </button>
            </div>
            {formError ? <p className="error">{formError}</p> : null}
            <ChildRecordForm
              fields={formFields}
              values={values}
              saving={saving}
              submitLabel="Save record"
              onChange={(name, value) => {
                setValues((current) => {
                  const next = { ...current, [name]: value };
                  if (name === 'disease_id' && typeof value === 'string' && value) {
                    const disease = diseases.find(
                      (item) => String(item.id) === value,
                    );
                    if (disease) {
                      if (activeForm?.kind === 'section') {
                        if (activeForm.section === 'sick-assessments') {
                          next.classification = disease.name;
                        }
                        if (activeForm.alertType === 'illnesses') {
                          next.illness_name = disease.name;
                        }
                      }
                    }
                  }
                  return next;
                });
              }}
              onSubmit={submitForm}
              onCancel={() => setActiveForm(null)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
