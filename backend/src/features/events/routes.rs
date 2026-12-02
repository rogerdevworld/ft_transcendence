use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::events::handlers::{
        create, list_admin, list_artist, list_mine, list_public, moderate,
    },
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/events", get(list_public).post(create))
        .route("/events/mine", get(list_mine))
        .route("/events/{id}/moderate", post(moderate))
        .route("/artists/{id}/events", get(list_artist))
        .route("/admin/events", get(list_admin))
}
