import { apiFetch } from '@/lib/api';

export interface AppSetting {
  settingKey: string;
  settingValue: string | null;
  description: string | null;
  updatedAt: string;
}

export async function requestPasswordReset(identifier: string) {
  return apiFetch<{
    success: boolean;
    resetToken?: string;
    resetUrl?: string;
    deliveryStatus?: string;
  }>(
    '/auth/forgot-password',
    {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    },
  );
}

export async function resetPassword(token: string, newPassword: string) {
  return apiFetch<{ success: boolean }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function createUserPasswordReset(userId: number) {
  return apiFetch<{
    resetToken: string;
    resetUrl: string;
    deliveryStatus?: string;
    expiresInHours: number;
  }>(
    `/users/${userId}/password-reset`,
    { method: 'POST' },
  );
}

export async function listSettings() {
  const data = await apiFetch<{ settings: AppSetting[] }>('/settings');
  return data.settings;
}

export async function updateSettings(settings: Record<string, string | null>) {
  return apiFetch<{ success: boolean }>('/settings', {
    method: 'PATCH',
    body: JSON.stringify({ settings }),
  });
}

export async function getAuditLog(id: number) {
  const data = await apiFetch<{ log: Record<string, unknown> }>(`/audit/${id}`);
  return data.log;
}

export async function listNotifications(filters: {
  status?: string;
  severity?: string;
  type?: string;
} = {}) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.type) params.set('type', filters.type);
  const data = await apiFetch<{ notifications: Array<Record<string, unknown>> }>(
    `/notifications${params.toString() ? `?${params.toString()}` : ''}`,
  );
  return data.notifications;
}

export async function getNotificationSummary() {
  return apiFetch<{ unread: number }>('/notifications/summary');
}

export async function markNotificationRead(id: number) {
  return apiFetch<{ success: boolean }>(`/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export async function markAllNotificationsRead() {
  return apiFetch<{ success: boolean; updated: number }>('/notifications/read-all', {
    method: 'PATCH',
  });
}

export type AnnouncementAudience = 'all' | 'mother' | 'caregiver' | 'staff';

export async function createAnnouncement(input: {
  title: string;
  message?: string | null;
  severity?: 'info' | 'warning' | 'critical';
  audience: AnnouncementAudience;
  facilityId?: number | null;
}) {
  return apiFetch<{
    success: boolean;
    sent: number;
    audience: AnnouncementAudience;
    facilityId: number | null;
  }>('/notifications/announce', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listAiDatasets() {
  const data = await apiFetch<{
    datasets: Array<{
      file: string;
      records: number;
      intents: number;
      domains: string[];
    }>;
  }>('/ai-admin/datasets');
  return data.datasets;
}

export async function searchAiRecords(query: string, file?: string) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (file) params.set('file', file);
  const data = await apiFetch<{ records: Array<Record<string, unknown>> }>(
    `/ai-admin/records?${params.toString()}`,
  );
  return data.records;
}

export async function testAssistantQuestion(question: string) {
  return apiFetch<Record<string, unknown>>('/assistant/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function importAiJsonl(jsonl: string, filename?: string) {
  return apiFetch<{ filename: string; records: number }>('/ai-admin/imports', {
    method: 'POST',
    body: JSON.stringify({ jsonl, filename: filename || undefined }),
  });
}
