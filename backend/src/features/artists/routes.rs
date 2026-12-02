use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::artists::handlers::{follow, get_by_id, get_by_slug, list, list_following, unfollow},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/artists", get(list))
        .route("/artists/slug/{slug}", get(get_by_slug))
        .route("/artists/{id}", get(get_by_id))
        .route("/artists/{id}/follow", post(follow).delete(unfollow))
        .route("/users/me/following", get(list_following))
}
