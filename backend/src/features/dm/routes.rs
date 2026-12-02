use axum::{Router, routing::get};

use crate::{
    features::dm::handlers::{conversation, send_message, ws_connect},
    state::AppState,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/dm/{user_id}", get(conversation).post(send_message))
        .route("/dm/ws/{user_id}", get(ws_connect))
}
