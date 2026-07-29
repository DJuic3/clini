import type { AuthUser, LoginResponse } from '@clini_voice_ai/shared';

function isLoopbackHost(hostname: string) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  );
}

function isLoopbackApiUrl(url: string) {
  try {
    return isLoopbackHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

function resolveApiUrl() {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (typeof window === 'undefined') {
    return configured || process.env.API_PROXY_TARGET || 'http://127.0.0.1:4000';
  }

  const pageIsLocal = isLoopbackHost(window.location.hostname);

  // Never call localhost from a remote browser tab (Private Network Access).
  if (!configured || (!pageIsLocal && isLoopbackApiUrl(configured))) {
    return '/backend';
  }

  return configured;
}

const API_URL = resolveApiUrl();
const TOKEN_KEY = 'clini_voice_token';
const USER_KEY = 'clini_voice_user';
const TOKEN_COOKIE = 'clini_voice_token';

function setSessionCookie(token: string) {
  if (typeof document === 'undefined') return;
  document.cookie = `${TOKEN_COOKIE}=${encodeURIComponent(
    token,
  )}; Path=/; SameSite=Lax`;
}

function clearSessionCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${TOKEN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setSession(token: string, user: AuthUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  setSessionCookie(token);
}

export function clearSession() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
  clearSessionCookie();
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

function formatApiError(error: unknown): string {
  if (!error) return 'Request failed';
  if (typeof error === 'string') return error;
  if (typeof error !== 'object' || error === null) return 'Request failed';

  const flattened = error as {
    formErrors?: string[];
    fieldErrors?: Record<string, string[]>;
    message?: string;
  };

  if (flattened.fieldErrors || flattened.formErrors) {
    const parts: string[] = [];
    flattened.formErrors?.forEach((message) => parts.push(message));
    Object.entries(flattened.fieldErrors || {}).forEach(([field, messages]) => {
      messages.forEach((message) => parts.push(`${field}: ${message}`));
    });
    if (parts.length > 0) return parts.join('. ');
  }

  if (typeof flattened.message === 'string') return flattened.message;
  return 'Request failed';
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      clearSession();
    }
    throw new Error(formatApiError(data.error));
  }
  return data as T;
}

export async function apiFetchBlob(path: string): Promise<Blob> {
  const token = getToken();
  const headers: HeadersInit = {};
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, { headers });
  if (!res.ok) {
    if (res.status === 401) clearSession();
    throw new Error('Unable to load media');
  }
  return res.blob();
}

export async function apiUploadForm<T>(
  path: string,
  form: FormData,
): Promise<T> {
  const token = getToken();
  const headers: HeadersInit = {};
  if (token) {
    (headers as Record<string, string>).Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearSession();
    throw new Error(formatApiError((data as { error?: unknown }).error));
  }
  return data as T;
}

export async function login(
  identifier: string,
  password: string,
): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function updateProfile(input: {
  fullName: string;
  phone?: string | null;
  email?: string | null;
  languagePref: 'en' | 'sn' | 'nd';
}): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function getCurrentUser(): Promise<AuthUser> {
  const data = await apiFetch<{ user: AuthUser; token?: string }>('/auth/me');
  if (data.token) {
    setSession(data.token, data.user);
  }
  return data.user;
}
