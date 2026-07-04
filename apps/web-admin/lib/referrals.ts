import { apiFetch } from '@/lib/api';

export type ReferralStatus =
  | 'pending'
  | 'accepted'
  | 'in_transit'
  | 'completed'
  | 'cancelled';

export type ReferralPriority = 'routine' | 'urgent' | 'emergency';

export interface ReferralWorkflowPayload {
  status: ReferralStatus;
  priority: ReferralPriority;
  assignedToUserId?: number | null;
  transferFacilityId?: number | null;
  followUpAt?: string | null;
  escalationReason?: string | null;
  workflowNotes?: string | null;
  outcomeNotes?: string | null;
}

export function isOverdueFollowUp(value?: string | null) {
  if (!value) return false;
  return new Date(value).getTime() < Date.now();
}

export function toDateTimeLocal(value?: string | null) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 16);
}

export function nullableNumber(value: string) {
  return value ? Number(value) : null;
}

export async function updateReferralWorkflow(
  referralId: number,
  payload: ReferralWorkflowPayload,
) {
  await apiFetch(`/referrals/${referralId}/workflow`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
