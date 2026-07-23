import type { RoleCode } from '@clini_voice_ai/shared';
import { apiFetch } from '@/lib/api';

export interface AdminUser {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  facilityId: number | null;
  facilityName: string | null;
  wardId?: number | null;
  wardName?: string | null;
  caregiverWardIds?: number[];
  caregiverWardNames?: string[];
  languagePref: string;
  isActive: boolean;
  roles: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface FacilityOption {
  id: number;
  name: string;
  code: string;
}

export interface WardOption {
  id: number;
  facilityId: number;
  facilityName?: string | null;
  name: string;
  code: string | null;
  isActive?: boolean | number;
  caregiverCount?: number;
  patientCount?: number;
}

export interface UserFormPayload {
  fullName: string;
  email?: string | null;
  phone?: string | null;
  facilityId?: number | null;
  wardId?: number | null;
  caregiverWardIds?: number[];
  languagePref: 'en' | 'sn' | 'nd';
}

export interface CreateUserPayload extends UserFormPayload {
  roleCode: RoleCode;
}

export interface HealthRecordSummary {
  id: number;
  encounterType: 'maternal' | 'child' | 'general';
  inputMode: string;
  status: string;
  symptoms: Record<string, unknown> | null;
  symptomSummary: string;
  notes: string | null;
  startedAt: string;
  completedAt: string | null;
  riskLevel: string | null;
  recommendedAction: string | null;
  score: string | null;
  rationale: string | null;
}

export interface ChildSummary {
  id: string;
  sourceType: 'profile' | 'encounter';
  displayName: string;
  sex: string | null;
  dateOfBirth: string | null;
  ageYears?: unknown;
  facilityName: string | null;
  guardianNames?: string | null;
  activeRiskFlags?: string | null;
  latestEncounterAt?: string;
  riskLevel?: string | null;
  symptomSummary?: string;
}

export interface UserHealthSummary {
  healthRecords: HealthRecordSummary[];
  children: ChildSummary[];
  labResults: Array<Record<string, unknown>>;
  physicalFindings: Array<Record<string, unknown>>;
}

export interface ChildIdentity {
  childName: string | null;
  motherName: string | null;
  fatherName: string | null;
  nameConfirmed: boolean;
}

export interface ChildDetail {
  id: string;
  sourceType: 'profile' | 'encounter';
  identity?: ChildIdentity;
  linkedProfileId?: number | null;
  profile: Record<string, unknown>;
  guardians: Array<Record<string, unknown>>;
  birthHistory: Record<string, unknown> | null;
  feeding: Array<Record<string, unknown>>;
  growth: Array<Record<string, unknown>>;
  immunizations: Array<Record<string, unknown>>;
  allergies: Array<Record<string, unknown>>;
  conditions: Array<Record<string, unknown>>;
  medications: Array<Record<string, unknown>>;
  illnesses: Array<Record<string, unknown>>;
  labResults: Array<Record<string, unknown>>;
  physicalFindings: Array<Record<string, unknown>>;
  riskFlags: Array<Record<string, unknown>>;
  healthRecords: Array<Record<string, unknown>>;
  visits: Array<Record<string, unknown>>;
  milestones?: Array<Record<string, unknown>>;
  nutrition?: Array<Record<string, unknown>>;
  clinicVisits?: Array<Record<string, unknown>>;
  sickAssessments?: Array<Record<string, unknown>>;
  labRequests?: Array<Record<string, unknown>>;
  appointments?: Array<Record<string, unknown>>;
  healthEducation?: Array<Record<string, unknown>>;
  latestEncounter?: Record<string, unknown>;
}

export async function listAdminUsers() {
  const data = await apiFetch<{ users: AdminUser[] }>('/users');
  return data.users;
}

export async function getAdminUser(userId: number) {
  const data = await apiFetch<{ user: AdminUser }>(`/users/${userId}`);
  return data.user;
}

export async function getUserHealthSummary(userId: number) {
  const data = await apiFetch<{ summary: UserHealthSummary }>(
    `/users/${userId}/health-summary`,
  );
  return data.summary;
}

export async function getChildDetail(childId: string) {
  const data = await apiFetch<{ child: ChildDetail }>(`/children/${childId}`);
  return data.child;
}

export async function createAdminUser(input: CreateUserPayload) {
  const data = await apiFetch<{ user: Pick<AdminUser, 'id' | 'fullName' | 'phone' | 'email'> | null }>(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
  return data.user;
}

export async function updateAdminUser(userId: number, input: UserFormPayload) {
  const data = await apiFetch<{ user: AdminUser | null }>(`/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function assignAdminUserRole(userId: number, roleCode: RoleCode) {
  return apiFetch(`/users/${userId}/roles`, {
    method: 'POST',
    body: JSON.stringify({ roleCode }),
  });
}

export async function updateAdminUserStatus(userId: number, isActive: boolean) {
  return apiFetch(`/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export async function createPatientLabResult(
  userId: number,
  payload: Record<string, unknown>,
) {
  const data = await apiFetch<{ recordId: number }>(`/users/${userId}/lab-results`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.recordId;
}

export async function createPatientPhysicalFinding(
  userId: number,
  payload: Record<string, unknown>,
) {
  const data = await apiFetch<{ recordId: number }>(
    `/users/${userId}/physical-findings`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return data.recordId;
}

export async function listFacilityOptions() {
  const data = await apiFetch<{ facilities: FacilityOption[] }>('/facilities');
  return data.facilities;
}

export async function listWardOptions(options?: {
  facilityId?: number | null;
  includeInactive?: boolean;
}) {
  const params = new URLSearchParams();
  if (options?.facilityId) params.set('facilityId', String(options.facilityId));
  if (options?.includeInactive) params.set('includeInactive', '1');
  const query = params.toString() ? `?${params}` : '';
  const data = await apiFetch<{
    wards: Array<{
      id: number;
      facility_id: number;
      facility_name?: string | null;
      name: string;
      code: string | null;
      description?: string | null;
      is_active: boolean | number;
      caregiver_count?: number;
      patient_count?: number;
    }>;
  }>(`/wards${query}`);
  return data.wards.map((ward) => ({
    id: ward.id,
    facilityId: ward.facility_id,
    facilityName: ward.facility_name || null,
    name: ward.name,
    code: ward.code,
    description: ward.description || null,
    isActive: ward.is_active,
    caregiverCount: Number(ward.caregiver_count || 0),
    patientCount: Number(ward.patient_count || 0),
  }));
}

export async function getWardDetail(wardId: number) {
  const data = await apiFetch<{
    ward: {
      id: number;
      facility_id: number;
      facility_name?: string | null;
      name: string;
      code: string | null;
      description?: string | null;
      is_active: boolean | number;
      caregiver_count?: number;
      patient_count?: number;
    };
    caregivers: Array<{
      id: number;
      full_name: string;
      phone: string | null;
      email: string | null;
    }>;
    patients: Array<{
      id: number;
      full_name: string;
      phone: string | null;
      email: string | null;
    }>;
  }>(`/wards/${wardId}`);

  return {
    ward: {
      id: data.ward.id,
      facilityId: data.ward.facility_id,
      facilityName: data.ward.facility_name || null,
      name: data.ward.name,
      code: data.ward.code,
      description: data.ward.description || null,
      isActive: data.ward.is_active,
      caregiverCount: Number(data.ward.caregiver_count || 0),
      patientCount: Number(data.ward.patient_count || 0),
    },
    caregivers: data.caregivers.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
    })),
    patients: data.patients.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
      email: row.email,
    })),
  };
}

export async function createWard(payload: {
  facilityId: number;
  name: string;
  code?: string | null;
  description?: string | null;
  isActive?: boolean;
}) {
  const data = await apiFetch<{ wardId: number }>('/wards', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.wardId;
}

export async function updateWard(
  id: number,
  payload: {
    facilityId?: number;
    name?: string;
    code?: string | null;
    description?: string | null;
    isActive?: boolean;
  },
) {
  await apiFetch(`/wards/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
