use axum::{
    routing::{delete, get, patch, post},
    Router,
};

use crate::{
    features::albums::handlers::{
        create, delete_album, get_by_id, list, moderate, update,
    },
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/albums", get(list))
        .route("/albums", post(create))
        .route("/albums/{id}", get(get_by_id))
        .route("/albums/{id}", patch(update))
        .route("/albums/{id}", delete(delete_album))
        .route("/albums/{id}/moderate", post(moderate))
}