import { apiFetch } from '@/lib/api';

export interface AdBanner {
  id: number;
  title: string;
  body: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
  placement: 'home' | 'care' | 'all';
  audience: 'all' | 'mother' | 'caregiver' | 'staff';
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export type AdBannerInput = {
  title: string;
  body?: string | null;
  imageUrl?: string | null;
  linkUrl?: string | null;
  ctaLabel?: string | null;
  placement?: AdBanner['placement'];
  audience?: AdBanner['audience'];
  sortOrder?: number;
  isActive?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
};

export async function listAdBanners() {
  const data = await apiFetch<{ banners: AdBanner[] }>(
    '/banners?includeInactive=1',
  );
  return data.banners;
}

export async function createAdBanner(input: AdBannerInput) {
  return apiFetch<{ bannerId: number }>('/banners', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateAdBanner(id: number, input: Partial<AdBannerInput>) {
  return apiFetch<{ ok: boolean }>(`/banners/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteAdBanner(id: number) {
  return apiFetch<{ ok: boolean }>(`/banners/${id}`, {
    method: 'DELETE',
  });
}

/** Swap sort order with another banner. */
export async function swapBannerSortOrder(a: AdBanner, b: AdBanner) {
  await Promise.all([
    updateAdBanner(a.id, { sortOrder: b.sortOrder }),
    updateAdBanner(b.id, { sortOrder: a.sortOrder }),
  ]);
}
