export interface RagQueryRequest {
  question: string;
  top_k?: number;
  category?: string;
}

export interface RagQueryResponse {
  answer: string;
  sources?: Array<{ id: string; title: string; score: number }>;
  chat_model?: string;
  embed_model?: string;
}
