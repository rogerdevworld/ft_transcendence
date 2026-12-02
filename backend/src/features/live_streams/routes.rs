use axum::{Router, routing::{get, post}};

use crate::{features::live_streams::handlers, state::AppState};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/live-streams", get(handlers::list).post(handlers::create))
        .route("/live-streams/{id}", get(handlers::get_by_id).patch(handlers::update).delete(handlers::delete))
        .route("/live-streams/{id}/start", post(handlers::start))
        .route("/live-streams/{id}/end", post(handlers::end))
}
