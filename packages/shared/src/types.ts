import type { PermissionCode } from './permissions';
import type { RoleCode } from './roles';

export interface AuthUser {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  facilityId: number | null;
  facilityName: string | null;
  /** Ward IDs assigned to caregivers (possibly multiple). */
  wardIds: number[];
  /** Display names for wardIds (same order when available). */
  wardNames: string[];
  languagePref: string;
  /** Relative API path when set, e.g. /auth/avatar/12 */
  avatarUrl: string | null;
  mustChangePassword: boolean;
  roles: RoleCode[];
  permissions: PermissionCode[];
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface Facility {
  id: number;
  name: string;
  code: string;
  district: string;
  ward: string | null;
}

export interface EncounterInput {
  patientUserId: number;
  encounterType: 'maternal' | 'child' | 'general';
  inputMode?: 'voice' | 'form' | 'mixed';
  symptoms: SymptomPayload;
  notes?: string;
}

export interface SymptomPayload {
  ageYears?: number;
  isPregnant?: boolean;
  gestationalWeeks?: number;
  gravida?: number;
  para?: number;
  severeHeadache?: boolean;
  blurredVision?: boolean;
  convulsions?: boolean;
  vaginalBleeding?: boolean;
  severeAbdominalPain?: boolean;
  fever?: boolean;
  reducedFetalMovement?: boolean;
  unableToFeed?: boolean;
  vomitingEverything?: boolean;
  lethargy?: boolean;
  chestIndrawing?: boolean;
  rapidBreathing?: boolean;
  diarrhea?: boolean;
  otherSymptoms?: string[];
}

export interface RiskResult {
  riskLevel: 'low' | 'medium' | 'high';
  score: number;
  recommendedAction: 'home_care' | 'observe' | 'refer';
  rationale: string;
  protocolSnippets: string[];
  modelVersion: string;
}

export interface ReferralInput {
  encounterId: number;
  priority?: 'routine' | 'urgent' | 'emergency';
  reason: string;
}
