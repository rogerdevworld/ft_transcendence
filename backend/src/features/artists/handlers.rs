use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};

use crate::{
    error::AppError,
    features::{
        artists::{
            dto::{ArtistListItemResponse, ArtistPublicProfileResponse, ArtistSearchQuery},
            service,
        },
        catalog::authz::CurrentUser,
    },
    state::AppState,
};

pub async fn list(
    State(state): State<AppState>,
    Query(query): Query<ArtistSearchQuery>,
) -> Result<Json<Vec<ArtistListItemResponse>>, AppError> {
    Ok(Json(
        service::list(&state.db, query.q.as_deref(), query.creator_type.as_deref()).await?,
    ))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<ArtistPublicProfileResponse>, AppError> {
    Ok(Json(service::get_by_id(&state.db, id).await?))
}

pub async fn get_by_slug(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<ArtistPublicProfileResponse>, AppError> {
    Ok(Json(service::get_by_slug(&state.db, &slug).await?))
}

#[derive(serde::Serialize)]
pub struct SlugAvailabilityResponse {
    pub available: bool,
}

#[derive(serde::Deserialize)]
pub struct SlugAvailabilityQuery {
    pub slug: String,
}

pub async fn check_slug_availability(
    State(state): State<AppState>,
    Query(query): Query<SlugAvailabilityQuery>,
    current_user: CurrentUser,
) -> Result<Json<SlugAvailabilityResponse>, AppError> {
    let slug = query.slug.trim().to_ascii_lowercase();
    let available = service::is_public_slug_available(&state.db, &slug, Some(current_user.id)).await?;
    Ok(Json(SlugAvailabilityResponse { available }))
}

pub async fn follow(
    State(state): State<AppState>,
    Path(artist_id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    service::follow(&state.db, current_user.id, artist_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn unfollow(
    State(state): State<AppState>,
    Path(artist_id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    service::unfollow(&state.db, current_user.id, artist_id).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn list_following(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<ArtistListItemResponse>>, AppError> {
    Ok(Json(
        service::list_following(&state.db, current_user.id).await?,
    ))
}
