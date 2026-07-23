import { apiFetch } from '@/lib/api';
import { resolveChildDisplayName } from '@clini_voice_ai/shared';
import type { ChildDetail } from '@/lib/user-admin';

export type ChildRecordSection =
  | 'guardians'
  | 'growth'
  | 'feeding'
  | 'immunizations'
  | 'lab-results'
  | 'physical-findings'
  | 'health-records'
  | 'milestones'
  | 'nutrition'
  | 'clinic-visits'
  | 'sick-assessments'
  | 'lab-requests'
  | 'appointments'
  | 'health-education'
  | 'alerts';

export type ChildAlertType =
  | 'allergies'
  | 'conditions'
  | 'medications'
  | 'illnesses'
  | 'risk-flags';

export interface ChildProfileSummary {
  id: string;
  numericId: number;
  sourceType: 'profile' | 'encounter';
  fullName?: string | null;
  childName: string | null;
  displayName: string;
  nameConfirmed?: boolean;
  systemChildId: string;
  sex: 'male' | 'female' | null;
  dateOfBirth: string | null;
  ageYears: unknown;
  facilityName: string | null;
  guardianNames: string | null;
  motherName?: string | null;
  activeRiskFlags: string | null;
  latestEncounterAt: string | null;
  riskLevel: string | null;
  symptomSummary: string | null;
}

export interface FieldConfig {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'datetime-local' | 'textarea' | 'select' | 'checkbox';
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
  helpText?: string;
  placeholder?: string;
}

export const childProfileFields: FieldConfig[] = [
  {
    name: 'full_name',
    label: 'Full name',
    required: true,
    placeholder: 'Confirm name from caregiver or birth record',
    helpText: 'Confirm spelling when this profile came from a voice encounter.',
  },
  {
    name: 'date_of_birth',
    label: 'Date of birth',
    type: 'date',
    required: true,
    helpText: 'Use the birth record date where available.',
  },
  {
    name: 'sex',
    label: 'Sex',
    type: 'select',
    required: true,
    options: [
      { value: 'male', label: 'Male' },
      { value: 'female', label: 'Female' },
    ],
  },
  {
    name: 'birth_weight_kg',
    label: 'Birth weight (kg)',
    type: 'number',
    helpText: 'Enter kilograms, for example 3.2.',
  },
  { name: 'birth_height_cm', label: 'Birth height (cm)', type: 'number' },
  {
    name: 'place_of_birth',
    label: 'Place of birth',
    type: 'select',
    options: ['hospital', 'clinic', 'home', 'other', 'unknown'].map((value) => ({
      value,
      label: titleize(value),
    })),
  },
  { name: 'place_of_birth_name', label: 'Place of birth name' },
  {
    name: 'multiple_birth_type',
    label: 'Multiple birth type',
    type: 'select',
    options: ['singleton', 'twin', 'triplet', 'higher_order', 'unknown'].map(
      (value) => ({ value, label: titleize(value) }),
    ),
  },
  { name: 'birth_order', label: 'Birth order', type: 'number' },
  { name: 'current_address', label: 'Current address', type: 'textarea' },
  { name: 'current_location', label: 'Current location' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

const PROFILE_DISPLAY_HIDDEN_KEYS = new Set([
  'id',
  'system_child_id',
  'patient_user_id',
  'facility_id',
  'mother_name',
  'father_name',
  'mother_or_patient_name',
  'facility_name',
]);

export function facilityFormField(
  facilities: Array<{ id: number; name: string }>,
): FieldConfig {
  return {
    name: 'facility_id',
    label: 'Facility',
    type: 'select',
    options: [
      { value: '', label: 'Not set' },
      ...facilities.map((facility) => ({
        value: String(facility.id),
        label: facility.name,
      })),
    ],
  };
}

export function withFacilityOptions(
  fields: FieldConfig[],
  facilities: Array<{ id: number; name: string }>,
): FieldConfig[] {
  const facilityField = facilityFormField(facilities);
  return fields.map((field) =>
    field.name === 'facility_id' ? facilityField : field,
  );
}

export function formatChildProfileForDisplay(
  profile: Record<string, unknown>,
  identity?: {
    childName?: string | null;
    motherName?: string | null;
    fatherName?: string | null;
  },
): Array<{ label: string; value: unknown }> {
  const entries: Array<{ label: string; value: unknown }> = [];
  const linkedMother =
    identity?.motherName ||
    profile.mother_name ||
    profile.mother_or_patient_name ||
    profile.patient_user_name;
  const father = identity?.fatherName || profile.father_name;

  if (linkedMother || profile.patient_user_id) {
    entries.push({
      label: 'Linked mother',
      value: linkedMother || '—',
    });
  }

  if (father) {
    entries.push({
      label: 'Father',
      value: father,
    });
  }

  if (profile.facility_name || profile.facility_id) {
    entries.push({
      label: 'Facility',
      value: profile.facility_name || '—',
    });
  }

  for (const [key, value] of Object.entries(profile)) {
    if (PROFILE_DISPLAY_HIDDEN_KEYS.has(key)) continue;
    if (key === 'full_name') {
      entries.push({
        label: 'Child name',
        value: resolveChildDisplayName(String(value || ''), {
          confirmedName: identity?.childName,
          pendingFallback: '—',
        }),
      });
      continue;
    }
    entries.push({ label: titleize(key), value: formatIsoDateTimeDisplay(value) });
  }

  return entries;
}

export const birthHistoryFields: FieldConfig[] = [
  { name: 'gestational_age_weeks', label: 'Gestational age (weeks)', type: 'number' },
  {
    name: 'delivery_method',
    label: 'Delivery method',
    type: 'select',
    options: ['normal', 'c_section', 'assisted', 'unknown'].map((value) => ({
      value,
      label: titleize(value),
    })),
  },
  { name: 'apgar_score_1_min', label: 'APGAR score 1 min', type: 'number' },
  { name: 'apgar_score_5_min', label: 'APGAR score 5 min', type: 'number' },
  { name: 'apgar_score_10_min', label: 'APGAR score 10 min', type: 'number' },
  { name: 'complications_during_birth', label: 'Birth complications', type: 'textarea' },
  { name: 'nicu_admission', label: 'NICU admission', type: 'checkbox' },
  { name: 'nicu_days', label: 'NICU days', type: 'number' },
  { name: 'congenital_conditions', label: 'Congenital conditions', type: 'textarea' },
  { name: 'birth_attendant', label: 'Birth attendant' },
  {
    name: 'source',
    label: 'Source',
    type: 'select',
    options: ['caregiver_report', 'birth_record', 'clinic_record', 'imported', 'other'].map(
      (value) => ({ value, label: titleize(value) }),
    ),
  },
];

export const sectionFields: Record<Exclude<ChildRecordSection, 'alerts'>, FieldConfig[]> = {
  guardians: [
    { name: 'full_name', label: 'Guardian full name', required: true },
    {
      name: 'relationship',
      label: 'Relationship',
      type: 'select',
      options: ['mother', 'father', 'grandparent', 'aunt_uncle', 'guardian', 'caregiver', 'other'].map(
        (value) => ({ value, label: titleize(value) }),
      ),
    },
    { name: 'linked_user_id', label: 'Linked user ID', type: 'number' },
    {
      name: 'identity_type',
      label: 'Identity type',
      type: 'select',
      options: ['national_id', 'passport', 'birth_record', 'other', 'none'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'identity_number', label: 'Identity number' },
    { name: 'phone', label: 'Phone' },
    { name: 'secondary_phone', label: 'Secondary phone' },
    { name: 'address', label: 'Address', type: 'textarea' },
    { name: 'location', label: 'Location' },
    { name: 'emergency_contact_name', label: 'Emergency contact name' },
    { name: 'emergency_contact_phone', label: 'Emergency contact phone' },
    { name: 'emergency_contact_relationship', label: 'Emergency relationship' },
    { name: 'preferred_language', label: 'Preferred language' },
    { name: 'is_primary', label: 'Primary guardian', type: 'checkbox' },
    { name: 'lives_with_child', label: 'Lives with child', type: 'checkbox' },
    {
      name: 'has_medical_decision_authority',
      label: 'Medical decision authority',
      type: 'checkbox',
    },
    { name: 'start_date', label: 'Start date', type: 'date' },
    { name: 'end_date', label: 'End date', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  growth: [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    {
      name: 'measured_at',
      label: 'Measured at',
      type: 'datetime-local',
      helpText: 'Defaults to now for new growth checks.',
    },
    { name: 'age_months', label: 'Age months', type: 'number' },
    { name: 'weight_kg', label: 'Weight (kg)', type: 'number', placeholder: 'e.g. 7.4' },
    { name: 'length_height_cm', label: 'Length/height (cm)', type: 'number' },
    { name: 'head_circumference_cm', label: 'Head circumference (cm)', type: 'number' },
    { name: 'muac_cm', label: 'MUAC (cm)', type: 'number' },
    { name: 'growth_percentile', label: 'Growth percentile', type: 'number' },
    { name: 'weight_for_age_z_score', label: 'Weight-for-age Z score', type: 'number' },
    {
      name: 'nutrition_status',
      label: 'Nutrition status',
      type: 'select',
      options: [
        'normal',
        'at_risk',
        'moderate_acute_malnutrition',
        'severe_acute_malnutrition',
        'overweight',
        'unknown',
      ].map((value) => ({ value, label: titleize(value) })),
    },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  feeding: [
    {
      name: 'recorded_at',
      label: 'Recorded at',
      type: 'datetime-local',
      helpText: 'Defaults to now for new feeding notes.',
    },
    { name: 'age_months', label: 'Age months', type: 'number' },
    {
      name: 'breastfeeding_status',
      label: 'Breastfeeding status',
      type: 'select',
      options: ['exclusive', 'partial', 'none', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'formula_feeding_details', label: 'Formula feeding details', type: 'textarea' },
    {
      name: 'feeding_frequency',
      label: 'Feeding frequency',
      placeholder: 'e.g. every 2 to 3 hours',
    },
    { name: 'vomiting', label: 'Vomiting', type: 'checkbox' },
    { name: 'poor_latch', label: 'Poor latch', type: 'checkbox' },
    { name: 'poor_appetite', label: 'Poor appetite', type: 'checkbox' },
    { name: 'feeding_issues', label: 'Feeding issues', type: 'textarea' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  immunizations: [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    {
      name: 'vaccine_type',
      label: 'Vaccine type',
      required: true,
      placeholder: 'BCG, OPV, DPT, Measles...',
    },
    { name: 'dose_label', label: 'Dose label' },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['scheduled', 'given', 'missed', 'deferred'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'date_given', label: 'Date given', type: 'date' },
    { name: 'next_scheduled_date', label: 'Next scheduled date', type: 'date' },
    { name: 'batch_number', label: 'Batch number' },
    { name: 'clinic_name', label: 'Clinic name' },
    { name: 'administered_by_user_id', label: 'Administered by user ID', type: 'number' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'lab-results': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'test_name', label: 'Test name', required: true, placeholder: 'HB, blood group, malaria RDT, HIV, glucose...' },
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
  ],
  'physical-findings': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    {
      name: 'finding_type',
      label: 'Finding type',
      type: 'select',
      options: ['congenital_anomaly', 'deformity', 'disability', 'injury', 'developmental_concern', 'other'].map(
        (value) => ({ value, label: titleize(value) }),
      ),
    },
    { name: 'body_system', label: 'Body system', placeholder: 'Musculoskeletal, heart, skin...' },
    { name: 'body_location', label: 'Body location', placeholder: 'Left foot, spine, face...' },
    { name: 'finding_name', label: 'Finding name', required: true, placeholder: 'Club foot, cleft lip, limb deformity...' },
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
  ],
  'health-records': [
    { name: 'encounter_id', label: 'Encounter ID', type: 'number' },
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    {
      name: 'record_type',
      label: 'Record type',
      type: 'select',
      options: ['registration', 'visit', 'triage', 'follow_up', 'home_visit', 'note', 'other'].map(
        (value) => ({ value, label: titleize(value) }),
      ),
    },
    {
      name: 'record_date',
      label: 'Record date',
      type: 'datetime-local',
      helpText: 'Defaults to now for new clinical records.',
    },
    { name: 'summary', label: 'Summary' },
    { name: 'clinical_notes', label: 'Clinical notes', type: 'textarea' },
    { name: 'metadata_json', label: 'Metadata JSON', type: 'textarea' },
  ],
  milestones: [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'assessed_at', label: 'Assessed at', type: 'datetime-local' },
    { name: 'age_months', label: 'Age months', type: 'number' },
    {
      name: 'domain',
      label: 'Domain',
      type: 'select',
      options: ['motor', 'language', 'social', 'cognitive', 'other'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'milestone_name', label: 'Milestone', required: true },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['achieved', 'delayed', 'not_yet', 'concern'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  nutrition: [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'assessed_at', label: 'Assessed at', type: 'datetime-local' },
    { name: 'age_months', label: 'Age months', type: 'number' },
    { name: 'feeding_type', label: 'Feeding type' },
    { name: 'meals_per_day', label: 'Meals per day', type: 'number' },
    {
      name: 'appetite',
      label: 'Appetite',
      type: 'select',
      options: ['good', 'fair', 'poor', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    {
      name: 'nutrition_status',
      label: 'Nutrition status',
      type: 'select',
      options: [
        'normal',
        'at_risk',
        'moderate_malnutrition',
        'severe_malnutrition',
        'overweight',
        'unknown',
      ].map((value) => ({ value, label: titleize(value) })),
    },
    { name: 'muac_cm', label: 'MUAC (cm)', type: 'number' },
    { name: 'counseling_given', label: 'Counseling given', type: 'checkbox' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'clinic-visits': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'visit_at', label: 'Visit at', type: 'datetime-local' },
    {
      name: 'visit_type',
      label: 'Visit type',
      type: 'select',
      options: ['well_child', 'sick_child', 'follow_up', 'immunization', 'growth', 'other'].map(
        (value) => ({ value, label: titleize(value) }),
      ),
    },
    { name: 'chief_complaint', label: 'Chief complaint' },
    { name: 'findings', label: 'Findings', type: 'textarea' },
    { name: 'plan', label: 'Plan', type: 'textarea' },
    { name: 'next_visit_date', label: 'Next visit date', type: 'date' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'sick-assessments': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    {
      name: 'disease_id',
      label: 'Disease',
      type: 'select',
      options: [{ value: '', label: 'Select disease' }],
      helpText: 'Choose from the childhood disease catalog.',
    },
    { name: 'assessed_at', label: 'Assessed at', type: 'datetime-local' },
    { name: 'symptoms_summary', label: 'Symptoms summary', type: 'textarea' },
    { name: 'danger_signs', label: 'Danger signs', type: 'textarea' },
    {
      name: 'classification',
      label: 'Classification / diagnosis notes',
      helpText: 'Filled from the disease name if left blank.',
    },
    {
      name: 'severity',
      label: 'Severity',
      type: 'select',
      options: ['low', 'medium', 'high', 'critical'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'action_taken', label: 'Action taken', type: 'textarea' },
    { name: 'referral_needed', label: 'Referral needed', type: 'checkbox' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'lab-requests': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'requested_at', label: 'Requested at', type: 'datetime-local' },
    { name: 'test_name', label: 'Test name', required: true },
    { name: 'reason', label: 'Reason', type: 'textarea' },
    {
      name: 'priority',
      label: 'Priority',
      type: 'select',
      options: ['routine', 'urgent', 'stat'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['requested', 'collected', 'completed', 'cancelled'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'result_summary', label: 'Result summary', type: 'textarea' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  appointments: [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'scheduled_at', label: 'Scheduled at', type: 'datetime-local', required: true },
    {
      name: 'appointment_type',
      label: 'Appointment type',
      type: 'select',
      options: ['clinic', 'immunization', 'growth', 'follow_up', 'lab', 'other'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['scheduled', 'completed', 'missed', 'cancelled', 'rescheduled'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'purpose', label: 'Purpose' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'health-education': [
    { name: 'facility_id', label: 'Facility ID', type: 'number' },
    { name: 'provided_at', label: 'Provided at', type: 'datetime-local' },
    { name: 'topic', label: 'Topic', required: true },
    {
      name: 'audience',
      label: 'Audience',
      type: 'select',
      options: ['mother', 'caregiver', 'family', 'other'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    {
      name: 'method',
      label: 'Method',
      type: 'select',
      options: ['verbal', 'leaflet', 'demo', 'group', 'other'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'summary', label: 'Summary', type: 'textarea' },
    { name: 'follow_up_needed', label: 'Follow-up needed', type: 'checkbox' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
};

export const alertFields: Record<ChildAlertType, FieldConfig[]> = {
  allergies: [
    {
      name: 'allergen_type',
      label: 'Allergen type',
      type: 'select',
      options: ['medicine', 'food', 'environmental', 'other', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'allergen_name', label: 'Allergen name', required: true },
    { name: 'reaction', label: 'Reaction', type: 'textarea' },
    {
      name: 'severity',
      label: 'Severity',
      type: 'select',
      options: ['mild', 'moderate', 'severe', 'life_threatening', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'first_observed_date', label: 'First observed date', type: 'date' },
    { name: 'is_active', label: 'Active', type: 'checkbox' },
  ],
  conditions: [
    { name: 'condition_name', label: 'Condition name', required: true },
    { name: 'diagnosis_date', label: 'Diagnosis date', type: 'date' },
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
      options: ['active', 'resolved', 'monitoring'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  medications: [
    { name: 'medication_name', label: 'Medication name', required: true },
    { name: 'indication', label: 'Indication' },
    { name: 'dose_text', label: 'Dose' },
    { name: 'frequency_text', label: 'Frequency' },
    { name: 'start_date', label: 'Start date', type: 'date' },
    { name: 'end_date', label: 'End date', type: 'date' },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['current', 'stopped', 'completed', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'prescribed_by', label: 'Prescribed by' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  illnesses: [
    {
      name: 'disease_id',
      label: 'Disease',
      type: 'select',
      options: [{ value: '', label: 'Select disease' }],
      helpText: 'Choose from the childhood disease catalog.',
    },
    {
      name: 'illness_name',
      label: 'Illness name',
      required: true,
      helpText: 'Filled from the disease name if you select one above.',
    },
    { name: 'onset_date', label: 'Onset date', type: 'date' },
    { name: 'resolved_date', label: 'Resolved date', type: 'date' },
    { name: 'treatment_summary', label: 'Treatment summary', type: 'textarea' },
    {
      name: 'outcome',
      label: 'Outcome',
      type: 'select',
      options: ['recovered', 'ongoing', 'referred', 'unknown'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  'risk-flags': [
    {
      name: 'flag_type',
      label: 'Flag type',
      type: 'select',
      options: [
        'low_birth_weight',
        'prematurity',
        'malnutrition',
        'missed_immunization',
        'chronic_condition',
        'social_risk',
        'other',
      ].map((value) => ({ value, label: titleize(value) })),
    },
    { name: 'flag_label', label: 'Flag label', required: true },
    {
      name: 'severity',
      label: 'Severity',
      type: 'select',
      options: ['low', 'medium', 'high', 'critical'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      options: ['active', 'resolved', 'monitoring'].map((value) => ({
        value,
        label: titleize(value),
      })),
    },
    { name: 'detected_at', label: 'Detected at', type: 'datetime-local' },
    { name: 'resolved_at', label: 'Resolved at', type: 'datetime-local' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
};

export function titleize(value: string) {
  return value.replace(/-/g, '_').replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Trim ISO datetimes like 1950-07-28T22:00:00.000Z → 1950-07-28T22:00:00 */
export function formatIsoDateTimeDisplay(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const match = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
  return match ? match[1] : value;
}

export function numericChildId(childRef: string) {
  return Number(childRef.replace('profile-', ''));
}

export async function ensureChildProfile(childRef: string) {
  if (childRef.startsWith('profile-')) {
    return numericChildId(childRef);
  }
  const data = await apiFetch<{ childId: number }>(
    `/children/${childRef}/ensure-profile`,
    { method: 'POST' },
  );
  return data.childId;
}

export async function confirmChildProfile(childId: number) {
  return apiFetch<{ success: boolean }>(`/children/profiles/${childId}/confirm`, {
    method: 'POST',
  });
}

export function normalizeInitialValue(value: unknown) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return text.slice(0, 16);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return text;
}

export function defaultValuesForChildFields(
  fields: FieldConfig[],
): Record<string, string | boolean> {
  const now = new Date();
  const currentLocalDateTime = new Date(
    now.getTime() - now.getTimezoneOffset() * 60000,
  )
    .toISOString()
    .slice(0, 16);
  const currentDate = currentLocalDateTime.slice(0, 10);
  const defaults: Record<string, string | boolean> = {};

  fields.forEach((field) => {
    if (field.type === 'checkbox') {
      defaults[field.name] = [
        'lives_with_child',
        'has_medical_decision_authority',
        'is_active',
      ].includes(field.name);
    } else if (field.type === 'select') {
      defaults[field.name] = field.options?.[0]?.value || '';
    } else if (
      field.type === 'datetime-local' &&
      [
        'measured_at',
        'recorded_at',
        'record_date',
        'result_date',
        'assessed_at',
        'visit_at',
        'requested_at',
        'scheduled_at',
        'provided_at',
      ].includes(field.name)
    ) {
      defaults[field.name] = currentLocalDateTime;
    } else if (field.type === 'date' && field.name === 'start_date') {
      defaults[field.name] = currentDate;
    } else {
      defaults[field.name] = '';
    }
  });

  return defaults;
}

function padDatePart(value: number) {
  return String(value).padStart(2, '0');
}

export function normalizeDateInput(value: string) {
  const trimmed = value.trim();
  const slashMatch = trimmed.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (slashMatch) {
    return `${slashMatch[1]}-${padDatePart(Number(slashMatch[2]))}-${padDatePart(Number(slashMatch[3]))}`;
  }
  return trimmed;
}

export function payloadFromForm(
  values: Record<string, string | boolean>,
  fields: FieldConfig[],
) {
  const payload: Record<string, unknown> = {};
  fields.forEach((field) => {
    const value = values[field.name];
    if (field.type === 'checkbox') {
      payload[field.name] = Boolean(value);
      return;
    }
    if (value === '' || value === undefined) {
      payload[field.name] = null;
      return;
    }
    if (field.name === 'facility_id' || field.name === 'patient_user_id') {
      payload[field.name] = Number(value);
      return;
    }
    if (field.name === 'disease_id') {
      payload[field.name] =
        value === '' || value === null || value === undefined ? null : Number(value);
      return;
    }
    if (field.type === 'number') {
      payload[field.name] = Number(value);
      return;
    }
    if (field.name === 'date_of_birth') {
      payload[field.name] = normalizeDateInput(String(value));
      return;
    }
    if (field.name === 'metadata_json') {
      try {
        payload[field.name] = JSON.parse(String(value));
      } catch {
        payload[field.name] = String(value);
      }
      return;
    }
    payload[field.name] = value;
  });
  return payload;
}

export async function listChildProfiles() {
  const data = await apiFetch<{ children: ChildProfileSummary[] }>('/children/profiles');
  return data.children;
}

export interface ChildhoodDisease {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string | null;
  common_symptoms: string | null;
  is_active: boolean | number;
}

export async function listChildhoodDiseases(options?: {
  includeInactive?: boolean;
}) {
  const query = options?.includeInactive ? '?includeInactive=1' : '';
  const data = await apiFetch<{ diseases: ChildhoodDisease[] }>(`/diseases${query}`);
  return data.diseases;
}

export async function createChildhoodDisease(payload: {
  code: string;
  name: string;
  category: string;
  description?: string | null;
  commonSymptoms?: string | null;
  isActive?: boolean;
}) {
  const data = await apiFetch<{ diseaseId: number }>('/diseases', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.diseaseId;
}

export async function updateChildhoodDisease(
  id: number,
  payload: {
    code?: string;
    name?: string;
    category?: string;
    description?: string | null;
    commonSymptoms?: string | null;
    isActive?: boolean;
  },
) {
  await apiFetch(`/diseases/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function withDiseaseOptions(
  fields: FieldConfig[],
  diseases: ChildhoodDisease[],
): FieldConfig[] {
  return fields.map((field) => {
    if (field.name !== 'disease_id') return field;
    return {
      ...field,
      options: [
        { value: '', label: 'Select disease' },
        ...diseases.map((disease) => ({
          value: String(disease.id),
          label: disease.name,
        })),
      ],
    };
  });
}

export async function createChildProfile(payload: Record<string, unknown>) {
  const data = await apiFetch<{ childId: number }>('/children/profiles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.childId;
}

export async function updateChildProfile(
  childId: number,
  payload: Record<string, unknown>,
) {
  await apiFetch(`/children/profiles/${childId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function getChildDetail(childRef: string) {
  const data = await apiFetch<{ child: ChildDetail }>(`/children/${childRef}`);
  return data.child;
}

export async function saveBirthHistory(
  childId: number,
  payload: Record<string, unknown>,
) {
  await apiFetch(`/children/profiles/${childId}/birth-history`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function createChildSectionRecord(
  childId: number,
  section: ChildRecordSection,
  payload: Record<string, unknown>,
  alertType?: ChildAlertType,
) {
  const path =
    section === 'alerts'
      ? `/children/profiles/${childId}/alerts/${alertType}`
      : `/children/profiles/${childId}/${section}`;
  const data = await apiFetch<{ recordId: number }>(path, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.recordId;
}

export async function updateChildSectionRecord(
  childId: number,
  section: ChildRecordSection,
  recordId: number,
  payload: Record<string, unknown>,
  alertType?: ChildAlertType,
) {
  const path =
    section === 'alerts'
      ? `/children/profiles/${childId}/alerts/${alertType}/${recordId}`
      : `/children/profiles/${childId}/${section}/${recordId}`;
  await apiFetch(path, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
