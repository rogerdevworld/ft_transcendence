use axum::{
    Json,
    extract::{Path, State},
};

use crate::{
    error::AppError,
    features::{
        catalog::authz::CurrentUser,
        notifications::{dto::NotificationResponse, service},
    },
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<NotificationResponse>>, AppError> {
    Ok(Json(service::list(&state.db, current_user.id).await?))
}

pub async fn mark_read(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<NotificationResponse>, AppError> {
    Ok(Json(
        service::mark_read(&state.db, current_user.id, id).await?,
    ))
}

pub async fn mark_all_read(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<serde_json::Value>, AppError> {
    let updated = service::mark_all_read(&state.db, current_user.id).await?;
    Ok(Json(serde_json::json!({ "updated": updated })))
}
