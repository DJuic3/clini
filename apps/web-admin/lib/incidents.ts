import { apiFetch } from '@/lib/api';

export type IncidentCategory =
  | 'pregnancy_complication'
  | 'sickness'
  | 'prediction'
  | 'child_health'
  | 'assistance_request'
  | 'domestic_abuse'
  | 'other';

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'monitoring' | 'resolved' | 'closed';

export interface IncidentRow {
  id: number;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string | null;
  mother_user_id: number | null;
  mother_name?: string | null;
  child_id: number | null;
  child_name?: string | null;
  pregnancy_episode_id: number | null;
  encounter_id: number | null;
  facility_name?: string | null;
  assigned_caregiver_user_id?: number | null;
  caregiver_name?: string | null;
  caregiver_dispatched_at?: string | null;
  nurse_notified_at?: string | null;
  ambulance_requested_at?: string | null;
  ambulance_requested_by?: number | null;
  ambulance_requested_by_name?: string | null;
  ambulance_notes?: string | null;
  response_notes?: string | null;
  occurred_at: string;
  resolved_at: string | null;
  created_by_name?: string | null;
  predicted_from_json?: string | Record<string, unknown> | null;
}

export interface CaregiverOption {
  id: number;
  fullName: string;
  facilityId: number | null;
}

export interface MotherOption {
  id: number;
  fullName: string;
  facilityId: number | null;
}

export interface PredictionSuggestion {
  category: IncidentCategory;
  severity: IncidentSeverity;
  title: string;
  description: string;
  encounterId: number | null;
  predictedFrom: Record<string, unknown>;
}

export interface PregnancyEpisode {
  id: number;
  mother_user_id: number;
  status: 'antenatal' | 'delivered' | 'lost' | 'closed';
  lmp_date: string | null;
  edd_date: string | null;
  gestational_weeks: number | null;
  gravida: number | null;
  para: number | null;
  child_id: number | null;
  child_name?: string | null;
  facility_name?: string | null;
  notes: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface ClinicalEntry {
  id: number;
  mother_user_id: number;
  pregnancy_episode_id: number | null;
  child_id: number | null;
  child_name?: string | null;
  incident_id: number | null;
  phase: 'antenatal' | 'intrapartum' | 'postnatal' | 'general';
  entry_type: string;
  title: string;
  notes: string | null;
  findings_json?: string | Record<string, unknown> | null;
  recorded_at: string;
  created_by_name?: string | null;
}

export function titleizeIncident(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function listIncidents() {
  const data = await apiFetch<{ incidents: IncidentRow[] }>('/incidents');
  return data.incidents;
}

export async function getIncident(id: number) {
  return apiFetch<{ incident: IncidentRow; clinicalEntries: ClinicalEntry[] }>(
    `/incidents/${id}`,
  );
}

export async function createIncident(input: {
  category: IncidentCategory;
  severity: IncidentSeverity;
  title: string;
  description?: string | null;
  motherUserId?: number | null;
  childId?: number | null;
  pregnancyEpisodeId?: number | null;
  encounterId?: number | null;
  predictedFrom?: Record<string, unknown> | null;
  occurredAt?: string | null;
}) {
  return apiFetch<{ incidentId: number }>('/incidents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateIncident(
  id: number,
  input: {
    category?: IncidentCategory;
    status?: IncidentStatus;
    severity?: IncidentSeverity;
    title?: string;
    description?: string | null;
    motherUserId?: number | null;
    childId?: number | null;
    pregnancyEpisodeId?: number | null;
    encounterId?: number | null;
    facilityId?: number | null;
    occurredAt?: string | null;
  },
) {
  return apiFetch<{ ok: boolean }>(`/incidents/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function listIncidentMothers() {
  const data = await apiFetch<{ mothers: MotherOption[] }>('/incidents/mother-options');
  return data.mothers;
}

export async function listIncidentCaregivers() {
  const data = await apiFetch<{ caregivers: CaregiverOption[] }>(
    '/incidents/caregiver-options',
  );
  return data.caregivers;
}

export async function dispatchIncidentCaregiver(
  id: number,
  input: { caregiverUserId?: number; responseNotes?: string | null } = {},
) {
  return apiFetch<{ ok: boolean; caregiverUserId: number; nurseAlerted: number }>(
    `/incidents/${id}/dispatch-caregiver`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function requestIncidentAmbulance(
  id: number,
  input: { ambulanceNotes?: string | null } = {},
) {
  return apiFetch<{ ok: boolean; nurseAlerted: number }>(
    `/incidents/${id}/request-ambulance`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export async function getPredictionSuggestions(motherUserId: number) {
  return apiFetch<{
    encountersReviewed: number;
    suggestions: PredictionSuggestion[];
  }>(`/incidents/predictions/${motherUserId}`);
}

export async function listPregnancyEpisodes(motherUserId: number) {
  const data = await apiFetch<{ episodes: PregnancyEpisode[] }>(
    `/incidents/pregnancy-episodes/by-mother/${motherUserId}`,
  );
  return data.episodes;
}

export async function createPregnancyEpisode(input: {
  motherUserId: number;
  lmpDate?: string | null;
  eddDate?: string | null;
  gestationalWeeks?: number | null;
  gravida?: number | null;
  para?: number | null;
  notes?: string | null;
}) {
  return apiFetch<{ episodeId: number }>('/incidents/pregnancy-episodes', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function markPregnancyDelivered(
  episodeId: number,
  input: { childId?: number | null; notes?: string | null } = {},
) {
  return apiFetch<{ ok: boolean }>(`/incidents/pregnancy-episodes/${episodeId}/deliver`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listClinicalEntries(filters: {
  motherUserId?: number;
  pregnancyEpisodeId?: number;
  childId?: number;
  incidentId?: number;
}) {
  const params = new URLSearchParams();
  if (filters.motherUserId) params.set('motherUserId', String(filters.motherUserId));
  if (filters.pregnancyEpisodeId) {
    params.set('pregnancyEpisodeId', String(filters.pregnancyEpisodeId));
  }
  if (filters.childId) params.set('childId', String(filters.childId));
  if (filters.incidentId) params.set('incidentId', String(filters.incidentId));
  const data = await apiFetch<{ entries: ClinicalEntry[] }>(
    `/incidents/clinical-entries?${params.toString()}`,
  );
  return data.entries;
}

export async function createClinicalEntry(input: {
  motherUserId: number;
  pregnancyEpisodeId?: number | null;
  childId?: number | null;
  incidentId?: number | null;
  phase: ClinicalEntry['phase'];
  entryType: string;
  title: string;
  notes?: string | null;
  findings?: Record<string, unknown> | null;
}) {
  return apiFetch<{ entryId: number }>('/incidents/clinical-entries', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
