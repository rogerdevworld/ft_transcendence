use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::spotify::handlers::{get_spotify_track_handler, import_spotify_track_handler},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/spotify/tracks/{external_id}",
            get(get_spotify_track_handler),
        )
        .route("/spotify/tracks/import", post(import_spotify_track_handler))
}
