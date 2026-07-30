import { apiFetch, apiFetchBlob, apiUploadForm } from '@/lib/api';

export type CareTipCategory =
  | 'nutrition'
  | 'hygiene'
  | 'growth'
  | 'immunization'
  | 'breastfeeding'
  | 'safety'
  | 'fitness'
  | 'other';

export type CareTipAudience = 'mother' | 'caregiver' | 'all';

export interface CareTip {
  id: number;
  title: string;
  summary: string | null;
  body: string;
  category: CareTipCategory;
  audience: CareTipAudience;
  imageUrl: string | null;
  imageStored?: boolean;
  sortOrder: number;
  isActive: boolean;
  publishedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type CareTipInput = {
  title: string;
  summary?: string | null;
  body: string;
  category?: CareTipCategory;
  audience?: CareTipAudience;
  sortOrder?: number;
  isActive?: boolean;
  publishedAt?: string | null;
  notifyAudience?: boolean;
};

export async function listCareTips() {
  const data = await apiFetch<{ tips: CareTip[] }>(
    '/care-tips?includeInactive=1',
  );
  return data.tips;
}

export async function getCareTip(id: number) {
  const data = await apiFetch<{ tip: CareTip }>(`/care-tips/${id}`);
  return data.tip;
}

export async function createCareTip(input: CareTipInput) {
  return apiFetch<{ tipId: number; notified: number }>('/care-tips', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateCareTip(
  id: number,
  input: Partial<CareTipInput>,
) {
  return apiFetch<{ ok: boolean; notified: number }>(`/care-tips/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteCareTip(id: number) {
  return apiFetch<{ ok: boolean }>(`/care-tips/${id}`, {
    method: 'DELETE',
  });
}

export async function notifyCareTip(id: number) {
  return apiFetch<{ ok: boolean; sent: number }>(`/care-tips/${id}/notify`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function uploadCareTipImage(id: number, file: File) {
  const form = new FormData();
  form.append('image', file);
  return apiUploadForm<{ ok: boolean; tip: CareTip }>(
    `/care-tips/${id}/image`,
    form,
  );
}

export async function deleteCareTipImage(id: number) {
  return apiFetch<{ ok: boolean; tip: CareTip }>(`/care-tips/${id}/image`, {
    method: 'DELETE',
  });
}

export async function fetchCareTipImageBlob(imageUrl: string) {
  const path = imageUrl.startsWith('http')
    ? imageUrl
    : imageUrl.startsWith('/')
      ? imageUrl
      : `/${imageUrl}`;
  if (path.startsWith('http')) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('Unable to load image');
    return res.blob();
  }
  return apiFetchBlob(path);
}
