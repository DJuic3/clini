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

export async function getCampaign(id: number) {
  const data = await apiFetch<{ campaign: Campaign }>(`/campaigns/${id}`);
  return data.campaign;
}

/** Activate one campaign and set every other campaign inactive. */
export async function activateOnlyCampaign(id: number, campaigns: Campaign[]) {
  await updateCampaign(id, { isActive: true });
  await Promise.all(
    campaigns
      .filter((campaign) => campaign.id !== id && campaign.isActive)
      .map((campaign) => updateCampaign(campaign.id, { isActive: false })),
  );
}

/** Swap sort order with another campaign. */
export async function swapCampaignSortOrder(a: Campaign, b: Campaign) {
  await Promise.all([
    updateCampaign(a.id, { sortOrder: b.sortOrder }),
    updateCampaign(b.id, { sortOrder: a.sortOrder }),
  ]);
}
