use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Deserialize)]
pub struct ClientRagQuery {
    pub question: String,
    pub top_k: Option<usize>,
    pub category: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AiRagQueryPayload<'a> {
    pub question: &'a str,
    pub top_k: usize,
    pub category: Option<&'a str>,
    pub context_docs: Vec<String>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct ClientIngestDoc {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AiRecommendationPayload {
    pub request_text: Option<String>,
    pub liked_tracks: Vec<Value>,
    pub followed_artists: Vec<String>,
    pub candidate_tracks: Vec<Value>,
    pub limit: usize,
}

#[derive(Debug, Deserialize)]
pub struct ClientRecommendationRequest {
    pub request_text: String,
    pub limit: Option<usize>,
}
