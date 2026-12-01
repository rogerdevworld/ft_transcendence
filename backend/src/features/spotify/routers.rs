use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::spotify::handlers::{get_spotify_track_handler, import_spotify_track_handler},
    state::AppState,
};

pub fn create_spotify_router(state: AppState) -> Router {
    Router::new()
        .route("/tracks/{external_id}", get(get_spotify_track_handler))
        .route("/tracks/import", post(import_spotify_track_handler))
        .with_state(state)
}
