import { apiFetch } from '@/lib/api-client';
import type { RagQueryRequest, RagQueryResponse } from './types';

export async function askAiAssistant(payload: RagQueryRequest): Promise<RagQueryResponse> {
  const response = await apiFetch('/api/ai/rag/query', {
    method: 'POST',
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const detail = await response.text();
    let message = detail;
    try {
      const payload = JSON.parse(detail) as { message?: string; error?: string };
      message = payload.message || payload.error || detail;
    } catch {}
    throw new Error(message || `La API de IA respondió ${response.status}`);
  }

  const result = (await response.json()) as RagQueryResponse;
  if (typeof result.answer !== 'string') {
    throw new Error('La API de IA devolvió una respuesta sin el campo "answer".');
  }
  return result;
}
