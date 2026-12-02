use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::notifications::handlers::{list, mark_all_read, mark_read},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/notifications", get(list))
        .route("/notifications/read-all", post(mark_all_read))
        .route("/notifications/{id}/read", post(mark_read))
}
