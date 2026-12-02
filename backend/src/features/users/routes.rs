use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::users::handlers::{
        apply_for_artist, create, delete, get_by_id, get_me, get_public_by_id, get_public_by_slug, list, update,
    },
    features::artists::handlers::{check_slug_availability, follow, unfollow},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/users", get(list).post(create))
        .route("/users/me", get(get_me))
        .route("/users/me/artist-application", post(apply_for_artist))
        .route("/users/me/analytics", get(crate::features::analytics::handlers::creator_analytics))
        .route("/users/slug-availability", get(check_slug_availability))
        .route("/users/slug/{slug}", get(get_public_by_slug))
        .route("/users/{id}/follow", post(follow).delete(unfollow))
        .route("/users/{id}/public", get(get_public_by_id))
        .route("/users/{id}", get(get_by_id).patch(update).delete(delete))
}
