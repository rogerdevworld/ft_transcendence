use axum::{
    Router,
    routing::{get, patch, post},
};

use crate::{
    features::tickets::handlers::{create, get_by_id, list, send_message, update},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/tickets", get(list))
        .route("/tickets", post(create))
        .route("/tickets/{id}", get(get_by_id))
        .route("/tickets/{id}", patch(update))
        .route("/tickets/{id}/messages", post(send_message))
}
