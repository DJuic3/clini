import type { FieldConfig } from '@/lib/child-records';
import { titleize } from '@/lib/child-records';

export const patientLabResultFields: FieldConfig[] = [
  { name: 'facility_id', label: 'Facility ID', type: 'number' },
  { name: 'encounter_id', label: 'Encounter ID', type: 'number' },
  {
    name: 'test_name',
    label: 'Test name',
    required: true,
    placeholder: 'HB, blood group, HIV, malaria RDT, RBS, urinalysis...',
  },
  { name: 'specimen_type', label: 'Specimen type', placeholder: 'Blood, urine, swab...' },
  { name: 'result_value', label: 'Result value', placeholder: 'e.g. 10.5, positive, O+' },
  { name: 'result_unit', label: 'Unit', placeholder: 'g/dL, mmol/L...' },
  { name: 'reference_range', label: 'Reference range' },
  {
    name: 'interpretation',
    label: 'Interpretation',
    type: 'select',
    options: ['normal', 'abnormal', 'critical', 'pending', 'unknown'].map((value) => ({
      value,
      label: titleize(value),
    })),
  },
  { name: 'result_date', label: 'Result date', type: 'datetime-local' },
  { name: 'ordered_by', label: 'Ordered by' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export const patientPhysicalFindingFields: FieldConfig[] = [
  { name: 'facility_id', label: 'Facility ID', type: 'number' },
  { name: 'encounter_id', label: 'Encounter ID', type: 'number' },
  {
    name: 'finding_type',
    label: 'Finding type',
    type: 'select',
    options: [
      'congenital_anomaly',
      'deformity',
      'disability',
      'injury',
      'obstetric_finding',
      'other',
    ].map((value) => ({ value, label: titleize(value) })),
  },
  { name: 'body_system', label: 'Body system', placeholder: 'Musculoskeletal, heart, skin...' },
  { name: 'body_location', label: 'Body location', placeholder: 'Pelvis, spine, limb...' },
  { name: 'finding_name', label: 'Finding name', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  {
    name: 'severity',
    label: 'Severity',
    type: 'select',
    options: ['mild', 'moderate', 'severe', 'unknown'].map((value) => ({
      value,
      label: titleize(value),
    })),
  },
  {
    name: 'status',
    label: 'Status',
    type: 'select',
    options: ['active', 'resolved', 'monitoring', 'referred'].map((value) => ({
      value,
      label: titleize(value),
    })),
  },
  { name: 'detected_at', label: 'Detected date', type: 'date' },
  { name: 'action_taken', label: 'Action taken', type: 'textarea' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export function defaultValuesForFields(fields: FieldConfig[]) {
  const now = new Date();
  const currentLocalDateTime = new Date(
    now.getTime() - now.getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 16);
  return Object.fromEntries(
    fields.map((field) => {
      if (field.type === 'checkbox') return [field.name, false];
      if (field.type === 'select') return [field.name, field.options?.[0]?.value || ''];
      if (field.type === 'datetime-local' && field.name === 'result_date') {
        return [field.name, currentLocalDateTime];
      }
      return [field.name, ''];
    }),
  ) as Record<string, string | boolean>;
}
