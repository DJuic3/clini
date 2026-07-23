import { apiFetch } from '@/lib/api';

export type CampaignCategory =
  | 'cleanup'
  | 'conference'
  | 'health_outreach'
  | 'community'
  | 'other';

export interface Campaign {
  id: number;
  title: string;
  summary: string | null;
  category: CampaignCategory;
  imageUrl: string | null;
  location: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
  audience: 'all' | 'mother' | 'caregiver' | 'staff';
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export type CampaignInput = {
  title: string;
  summary?: string | null;
  category?: CampaignCategory;
  imageUrl?: string | null;
  location?: string | null;
  linkUrl?: string | null;
  ctaLabel?: string | null;
  audience?: Campaign['audience'];
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
};

export async function listCampaigns() {
  const data = await apiFetch<{ campaigns: Campaign[] }>(
    '/campaigns?includeInactive=1',
  );
  return data.campaigns;
}

export async function createCampaign(input: CampaignInput) {
  return apiFetch<{ campaignId: number }>('/campaigns', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateCampaign(id: number, input: Partial<CampaignInput>) {
  return apiFetch<{ ok: boolean }>(`/campaigns/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteCampaign(id: number) {
  return apiFetch<{ ok: boolean }>(`/campaigns/${id}`, {
    method: 'DELETE',
  });
}
