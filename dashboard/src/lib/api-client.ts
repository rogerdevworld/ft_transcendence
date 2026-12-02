import { clearSession, getAccessToken } from './auth-api';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? '/api').replace(/\/$/, '');

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const url = input.startsWith('/api/') ? `${API_BASE_URL}${input.slice(4)}` : input;
  const response = await fetch(url, { ...init, headers });

  if (response.status === 401 && typeof window !== 'undefined') {
    clearSession();
    window.location.href = '/dashboard/login';
  }

  return response;
}
