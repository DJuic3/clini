import { apiFetch } from '@/lib/api';

export type SuggestionCategory =
  | 'improvement'
  | 'bug'
  | 'feature'
  | 'content'
  | 'other';

export type SuggestionStatus =
  | 'new'
  | 'reviewed'
  | 'planned'
  | 'done'
  | 'dismissed';

export type AppSuggestion = {
  id: number;
  userId: number;
  category: SuggestionCategory;
  message: string;
  status: SuggestionStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
  userName: string | null;
  userPhone: string | null;
  userEmail: string | null;
  userRoles: string[];
  facilityName: string | null;
};

export async function listSuggestions(filters?: {
  status?: string;
  category?: string;
}) {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters?.category && filters.category !== 'all') {
    params.set('category', filters.category);
  }
  const qs = params.toString();
  const data = await apiFetch<{ suggestions: AppSuggestion[] }>(
    `/suggestions${qs ? `?${qs}` : ''}`,
  );
  return data.suggestions;
}

export async function updateSuggestion(
  id: number,
  input: { status: SuggestionStatus; adminNote?: string | null },
) {
  return apiFetch<{ ok: boolean }>(`/suggestions/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
