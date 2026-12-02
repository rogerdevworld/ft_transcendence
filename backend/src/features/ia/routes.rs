use axum::{
    Router,
    routing::{get, post},
};

use crate::state::AppState;

use super::handlers::{
    ask_assistant, get_my_recommendations, index_knowledge_doc, recommend_for_prompt,
};

pub fn ai_routes() -> Router<AppState> {
    Router::new()
        .route("/rag/query", post(ask_assistant))
        .route("/rag/documents", post(index_knowledge_doc))
        .route(
            "/recommendations",
            get(get_my_recommendations).post(recommend_for_prompt),
        )
}
