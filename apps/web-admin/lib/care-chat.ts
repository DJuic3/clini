import { apiFetch } from '@/lib/api';

export interface CareConversationAdmin {
  id: number;
  motherUserId: number;
  caregiverUserId: number;
  motherName: string;
  motherPhone: string | null;
  motherEmail: string | null;
  caregiverName: string;
  caregiverPhone: string | null;
  caregiverEmail: string | null;
  facilityId: number | null;
  facilityName: string | null;
  lastMessageAt: string | null;
  lastBody: string | null;
  messageCount: number;
}

export interface CareMessageAdmin {
  id: number;
  conversationId: number;
  senderUserId: number;
  senderName: string;
  sentByUserId: number | null;
  sentByName: string | null;
  body: string;
  createdAt: string;
  onBehalfOfMother: boolean;
  messageType?: 'text' | 'voice';
  mediaMime?: string | null;
  durationMs?: number | null;
  hasMedia?: boolean;
}

export interface CareConversationDetail {
  id: number;
  motherUserId: number;
  caregiverUserId: number;
  motherName: string;
  caregiverName: string;
}

export async function listAdminCareConversations(q?: string) {
  const params = new URLSearchParams();
  if (q?.trim()) params.set('q', q.trim());
  const qs = params.toString();
  const data = await apiFetch<{ conversations: CareConversationAdmin[] }>(
    `/care/admin/conversations${qs ? `?${qs}` : ''}`,
  );
  return data.conversations;
}

export async function listAdminCareMessages(conversationId: number) {
  const data = await apiFetch<{
    conversation: CareConversationDetail;
    messages: CareMessageAdmin[];
  }>(`/care/conversations/${conversationId}/messages`);
  return data;
}

export async function sendAdminCareMessage(
  conversationId: number,
  body: string,
) {
  return apiFetch<{ messageId: number; asClinic: boolean }>(
    `/care/conversations/${conversationId}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ body }),
    },
  );
}
