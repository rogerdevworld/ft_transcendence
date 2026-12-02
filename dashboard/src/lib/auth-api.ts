export interface AuthUser {
  id: string | number;
  email?: string;
  username?: string;
  display_name?: string;
  role?: string;
  [key: string]: unknown;
}

export interface LoginChallengeResponse {
  challenge_id: string;
  expires_in?: number;
}

export interface Verify2faResponse {
  access_token: string;
  user: AuthUser;
}

export interface RegisterPayload {
  email: string;
  password: string;
  display_name: string;
}

export interface RegisterResponse {
  access_token?: string;
  user?: AuthUser;
  challenge_id?: string;
  message?: string;
}

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? '/api').replace(/\/$/, '');
const TOKEN_KEY = 'access_token';
const USER_KEY = 'current_user';

function persistAccessToken(accessToken: string): void {
  if (typeof window === 'undefined') return;

  localStorage.setItem(TOKEN_KEY, accessToken);
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${TOKEN_KEY}=${encodeURIComponent(accessToken)}; Path=/; Max-Age=86400; SameSite=Lax${secure}`;
}

function persistSession(data: Verify2faResponse): void {
  if (typeof window === 'undefined') return;

  persistAccessToken(data.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

export async function loginWithCredentials(payload: {
  email: string;
  password: string;
}): Promise<LoginChallengeResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Credenciales inválidas');
  }

  return res.json();
}

export async function verifyTwoFactor(payload: {
  challenge_id: string;
  code: string;
}): Promise<Verify2faResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/verify-2fa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Código 2FA inválido o caducado');
  }

  const data: Verify2faResponse = await res.json();
  persistSession(data);
  return data;
}

export async function registerAccount(payload: RegisterPayload): Promise<RegisterResponse> {
  const res = await fetch(`${API_BASE_URL}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'No se pudo crear la cuenta');
  }

  const data: RegisterResponse = await res.json().catch(() => ({}));

  if (typeof window !== 'undefined' && data.access_token) {
    persistAccessToken(data.access_token);
    if (data.user) {
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    }
  }

  return data;
}

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getCurrentUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  document.cookie = `${TOKEN_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
}