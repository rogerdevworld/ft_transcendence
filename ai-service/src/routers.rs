use axum::{
    routing::{get, post},
    Router,
};

use crate::{
    handlers::{
        assistant, embed, health, ingest_document, query_rag, rag_generate, recommendations,
        transcribe_audio,
    },
    state::AppState,
};

pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/assistant", post(assistant))
        .route("/recommendations", post(recommendations))
        .route("/rag/documents", post(ingest_document))
        .route("/rag/query", post(query_rag))
        .route("/embed", post(embed))
        .route("/rag/generate", post(rag_generate))
        .route("/audio/transcribe", post(transcribe_audio))
        .with_state(state)
}