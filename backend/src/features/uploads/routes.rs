use axum::{
    Router,
    extract::DefaultBodyLimit,
    routing::{get, post},
};

use crate::{
    features::uploads::handlers::{get_uploaded_image, upload_image, upload_media},
    state::AppState,
};

const BODY_LIMIT_BYTES: usize = 520 * 1024 * 1024; // 520 MB con margen para multipart

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/uploads/images", post(upload_image))
        .route("/uploads/images/{filename}", get(get_uploaded_image))
        .route("/uploads/media", post(upload_media))
        .layer(DefaultBodyLimit::max(BODY_LIMIT_BYTES))
}
