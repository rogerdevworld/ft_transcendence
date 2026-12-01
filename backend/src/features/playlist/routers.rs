use axum::{
    Router,
    routing::{get, patch},
};

use crate::{
    features::playlist::handlers::{create, delete, get_by_id, list, update},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/playlists", get(list).post(create))
        .route(
            "/playlists/{id}",
            get(get_by_id).patch(update).delete(delete),
        )
}
