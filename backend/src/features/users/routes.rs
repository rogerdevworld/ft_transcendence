use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::users::handlers::{
        apply_for_artist, create, delete, get_by_id, get_me, list, update,
    },
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/users", get(list).post(create))
        .route("/users/me", get(get_me))
        .route("/users/me/artist-application", post(apply_for_artist))
        .route("/users/{id}", get(get_by_id).patch(update).delete(delete))
}
