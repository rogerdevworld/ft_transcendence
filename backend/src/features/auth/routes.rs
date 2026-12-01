use axum::{
    Router,
    routing::{get, post},
};

use crate::{
    features::auth::handlers::{
        ft_callback, ft_login, google_callback, google_login, login, logout, verify_2fa,
    },
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/auth/login", post(login))
        .route("/auth/verify-2fa", post(verify_2fa))
        .route("/auth/logout", post(logout))
        .route("/auth/google", get(google_login))
        .route("/auth/google/callback", get(google_callback))
        .route("/auth/42", get(ft_login))
        .route("/auth/42/callback", get(ft_callback))
}
