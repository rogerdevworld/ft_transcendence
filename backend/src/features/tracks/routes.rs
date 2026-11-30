use axum::{
    routing::{delete, get, patch, post},
    Router,
};

use crate::{
    features::tracks::handlers::{
        create, delete as delete_track, enhance, get_by_id, list, update, moderate
    },
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/tracks", get(list))
        .route("/tracks", post(create))
        .route("/tracks/{id}", get(get_by_id))
        .route("/tracks/{id}", patch(update))
        .route("/tracks/{id}", delete(delete_track))
        .route("/tracks/{id}/enhance", post(enhance))
        .route("/tracks/{id}/moderate", post(moderate))
}