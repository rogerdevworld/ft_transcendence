use axum::{
    Json,
    extract::{Path, Query, State},
};

use crate::{
    error::AppError,
    features::{
        catalog::authz::CurrentUser,
        events::{
            dto::{CreateEventDto, EventFilter, EventResponse, ModerateEventDto},
            service,
        },
    },
    state::AppState,
};

pub async fn list_public(
    State(state): State<AppState>,
) -> Result<Json<Vec<EventResponse>>, AppError> {
    Ok(Json(service::list_public(&state.db).await?))
}

pub async fn list_artist(
    State(state): State<AppState>,
    Path(artist_id): Path<i32>,
) -> Result<Json<Vec<EventResponse>>, AppError> {
    Ok(Json(service::list_artist(&state.db, artist_id).await?))
}

pub async fn list_mine(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<EventResponse>>, AppError> {
    Ok(Json(service::list_mine(&state.db, current_user.id).await?))
}

pub async fn list_admin(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Query(filter): Query<EventFilter>,
) -> Result<Json<Vec<EventResponse>>, AppError> {
    Ok(Json(
        service::list_admin(&state.db, &current_user, filter.status).await?,
    ))
}

pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateEventDto>,
) -> Result<Json<EventResponse>, AppError> {
    Ok(Json(
        service::create(&state.db, &current_user, payload).await?,
    ))
}

pub async fn moderate(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<ModerateEventDto>,
) -> Result<Json<EventResponse>, AppError> {
    Ok(Json(
        service::moderate(&state.db, &current_user, id, payload).await?,
    ))
}
