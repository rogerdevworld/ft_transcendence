use axum::{
    Router,
    routing::{delete, get, patch, post},
};

use crate::{
    features::tracks::handlers::{
        create, delete as delete_track, enhance, get_by_id, list, moderate, record_play, update,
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
        .route("/tracks/{id}/plays", post(record_play))
}
