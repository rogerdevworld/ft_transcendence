use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct AssistantRequest {
    pub question: String,
    #[serde(default)]
    pub context_docs: Vec<String>,
}

#[derive(Serialize)]
pub struct AssistantResponse {
    pub answer: String,
    pub model: String,
}

#[derive(Serialize)]
pub struct OllamaGenerateRequest<'a> {
    pub model: &'a str,
    pub prompt: String,
    pub stream: bool,
}

#[derive(Deserialize)]
pub struct OllamaGenerateResponse {
    pub response: String,
}

#[derive(Serialize)]
pub struct OllamaEmbedRequest<'a> {
    pub model: &'a str,
    pub input: &'a str,
}

#[derive(Deserialize)]
pub struct OllamaEmbedResponse {
    #[serde(default)]
    pub embeddings: Vec<Vec<f32>>,
    #[serde(default)]
    pub embedding: Vec<f32>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct TrackItem {
    pub id: serde_json::Value,
    pub title: String,
    pub genre: Option<String>,
    #[serde(default)]
    pub artist: Option<String>,
    #[serde(default)]
    pub media_kind: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    pub mood: Option<String>,
}

#[derive(Deserialize)]
pub struct RecommendationRequest {
    #[serde(default)]
    pub request_text: Option<String>,
    #[serde(default)]
    pub liked_tracks: Vec<TrackItem>,
    #[serde(default)]
    pub followed_artists: Vec<String>,
    #[serde(default)]
    pub candidate_tracks: Vec<TrackItem>,
    #[serde(default = "default_limit")]
    pub limit: usize,
}

fn default_limit() -> usize {
    5
}

#[derive(Serialize)]
pub struct ScoredTrack {
    pub score: i32,
    #[serde(flatten)]
    pub track: TrackItem,
}

#[derive(Serialize)]
pub struct RecommendationResponse {
    pub recommendations: Vec<ScoredTrack>,
    pub embed_model: String,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct KnowledgeDoc {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: Option<String>,
    pub embedding: Vec<f32>,
}

#[derive(Deserialize)]
pub struct IngestDocRequest {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: Option<String>,
}

#[derive(Serialize)]
pub struct IngestDocResponse {
    pub id: String,
    pub dimensions: usize,
    pub stored: bool,
}

#[derive(Deserialize)]
pub struct RagQueryRequest {
    pub question: String,
    #[serde(default = "default_top_k")]
    pub top_k: usize,
    pub category: Option<String>,
    #[serde(default)]
    pub context_docs: Vec<String>,
}

fn default_top_k() -> usize {
    3
}

#[derive(Serialize)]
pub struct RetrievedSource {
    pub id: String,
    pub title: String,
    pub score: f32,
}

#[derive(Serialize)]
pub struct RagQueryResponse {
    pub answer: String,
    pub sources: Vec<RetrievedSource>,
    pub chat_model: String,
    pub embed_model: String,
}

#[derive(Serialize)]
pub struct AudioTranscribeResponse {
    pub text: String,
    pub translation: Option<String>,
    pub raw_output: String,
}

#[derive(Deserialize)]
pub struct EmbedRequest {
    pub text: String,
}

#[derive(Serialize)]
pub struct EmbedResponse {
    pub embedding: Vec<f32>,
}

#[derive(Deserialize)]
pub struct RagContextChunk {
    pub id: String,
    pub title: String,
    pub category: String,
    pub content: String,
}

#[derive(Deserialize)]
pub struct RagGenerateRequest {
    pub question: String,
    #[serde(default)]
    pub contexts: Vec<RagContextChunk>,
}

#[derive(Serialize)]
pub struct RagGenerateResponse {
    pub answer: String,
}
