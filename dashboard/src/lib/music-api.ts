import { apiFetch } from './api-client';

export async function musicRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await apiFetch(path, init);
  const raw = await response.text();

  if (!response.ok) {
    let message = `La API respondió ${response.status}`;
    if (raw) {
      try {
        const payload: unknown = JSON.parse(raw);
        if (typeof payload === 'object' && payload !== null && 'message' in payload) {
          const apiMessage = (payload as { message?: unknown }).message;
          if (typeof apiMessage === 'string') message = apiMessage;
        }
      } catch {
        message = raw;
      }
    }
    throw new Error(message);
  }

  if (!raw) return undefined as T;
  return JSON.parse(raw) as T;
}

export function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}
