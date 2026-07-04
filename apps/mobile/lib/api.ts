import * as SecureStore from 'expo-secure-store';
import type { AuthUser, LoginResponse, RiskResult } from '@clini_voice_ai/shared';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000';

const TOKEN_KEY = 'clini_voice_token';
const USER_KEY = 'clini_voice_user';

export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setSession(token: string, user: AuthUser) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function clearSession() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

export async function getStoredUser(): Promise<AuthUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Request failed',
    );
  }
  return data as T;
}

export async function login(identifier: string, pin: string) {
  return apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, pin }),
  });
}

export async function createEncounter(payload: {
  encounterType: 'maternal' | 'child' | 'general';
  inputMode: 'voice' | 'form' | 'mixed';
  symptoms: Record<string, boolean | number | string[] | undefined>;
  notes?: string;
}) {
  return apiFetch<{
    encounterId: number;
    referralId: number | null;
    risk: RiskResult;
  }>('/encounters', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
