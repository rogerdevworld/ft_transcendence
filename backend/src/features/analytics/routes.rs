use axum::{Router, routing::get};

use crate::{features::analytics::handlers::admin_analytics, state::AppState};

pub fn routes() -> Router<AppState> {
    Router::new().route("/admin/analytics", get(admin_analytics))
}
