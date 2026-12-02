use axum::{Json, extract::{Path, State}, http::StatusCode};
use chrono::Utc;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter, QueryOrder, QuerySelect, Set};
use serde::{Deserialize, Serialize};

use crate::{
    entities::{activity_event, activity_event::Entity as ActivityEvent, track::Entity as Track, track_comment, track_comment::Entity as TrackComment, track_like, track_like::Entity as TrackLike, user::Entity as User},
    error::AppError,
    features::catalog::authz::{CurrentUser, OptionalCurrentUser},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct CreateTrackCommentDto {
    pub body: String,
}

#[derive(Debug, Serialize)]
pub struct TrackEngagementResponse {
    pub views: u64,
    pub plays: u64,
    pub likes: u64,
    pub comments: u64,
    pub viewer_liked: bool,
}

#[derive(Debug, Serialize)]
pub struct TrackCommentResponse {
    pub id: i32,
    pub track_id: i32,
    pub user_id: i32,
    pub display_name: String,
    pub body: String,
    pub created_at: String,
}

async fn ensure_published_track(state: &AppState, id: i32) -> Result<(), AppError> {
    Track::find_by_id(id)
        .one(&state.db)
        .await?
        .filter(|item| item.status == "PUBLISHED")
        .ok_or_else(|| AppError::NotFound(format!("Contenido publicado {} no encontrado", id)))?;
    Ok(())
}

pub async fn get_engagement(
    State(state): State<AppState>,
    Path(track_id): Path<i32>,
    viewer: OptionalCurrentUser,
) -> Result<Json<TrackEngagementResponse>, AppError> {
    ensure_published_track(&state, track_id).await?;
    let views = ActivityEvent::find()
        .filter(activity_event::Column::TrackId.eq(track_id))
        .filter(activity_event::Column::EventType.eq("VIEW"))
        .count(&state.db).await?;
    let plays = ActivityEvent::find()
        .filter(activity_event::Column::TrackId.eq(track_id))
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .count(&state.db).await?;
    let likes = TrackLike::find().filter(track_like::Column::TrackId.eq(track_id)).count(&state.db).await?;
    let comments = TrackComment::find().filter(track_comment::Column::TrackId.eq(track_id)).count(&state.db).await?;
    let viewer_liked = if let Some(user) = viewer.0 {
        TrackLike::find()
            .filter(track_like::Column::TrackId.eq(track_id))
            .filter(track_like::Column::UserId.eq(user.id))
            .one(&state.db).await?.is_some()
    } else { false };
    Ok(Json(TrackEngagementResponse { views, plays, likes, comments, viewer_liked }))
}

pub async fn list_comments(
    State(state): State<AppState>,
    Path(track_id): Path<i32>,
) -> Result<Json<Vec<TrackCommentResponse>>, AppError> {
    ensure_published_track(&state, track_id).await?;
    let comments = TrackComment::find()
        .filter(track_comment::Column::TrackId.eq(track_id))
        .order_by_desc(track_comment::Column::CreatedAt)
        .limit(100)
        .all(&state.db).await?;
    let mut result = Vec::with_capacity(comments.len());
    for comment in comments {
        let display_name = User::find_by_id(comment.user_id)
            .one(&state.db).await?
            .map(|item| item.display_name)
            .unwrap_or_else(|| "Usuario".to_string());
        result.push(TrackCommentResponse {
            id: comment.id,
            track_id: comment.track_id,
            user_id: comment.user_id,
            display_name,
            body: comment.body,
            created_at: comment.created_at.to_rfc3339(),
        });
    }
    result.reverse();
    Ok(Json(result))
}

pub async fn like_track(
    State(state): State<AppState>,
    Path(track_id): Path<i32>,
    user: CurrentUser,
) -> Result<StatusCode, AppError> {
    ensure_published_track(&state, track_id).await?;
    let exists = TrackLike::find()
        .filter(track_like::Column::TrackId.eq(track_id))
        .filter(track_like::Column::UserId.eq(user.id))
        .one(&state.db).await?;
    if exists.is_none() {
        track_like::ActiveModel { track_id: Set(track_id), user_id: Set(user.id), ..Default::default() }
            .insert(&state.db).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

pub async fn unlike_track(
    State(state): State<AppState>,
    Path(track_id): Path<i32>,
    user: CurrentUser,
) -> Result<StatusCode, AppError> {
    ensure_published_track(&state, track_id).await?;
    TrackLike::delete_many()
        .filter(track_like::Column::TrackId.eq(track_id))
        .filter(track_like::Column::UserId.eq(user.id))
        .exec(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn create_comment(
    State(state): State<AppState>,
    Path(track_id): Path<i32>,
    user: CurrentUser,
    Json(payload): Json<CreateTrackCommentDto>,
) -> Result<(StatusCode, Json<TrackCommentResponse>), AppError> {
    ensure_published_track(&state, track_id).await?;
    let body = payload.body.trim();
    if body.is_empty() || body.chars().count() > 2000 {
        return Err(AppError::BadRequest("El comentario debe tener entre 1 y 2000 caracteres".to_string()));
    }
    let now = Utc::now();
    let inserted = track_comment::ActiveModel {
        track_id: Set(track_id), user_id: Set(user.id), body: Set(body.to_string()),
        created_at: Set(now), updated_at: Set(now), ..Default::default()
    }.insert(&state.db).await?;
    let display_name = User::find_by_id(user.id).one(&state.db).await?
        .map(|item| item.display_name).unwrap_or_else(|| "Usuario".to_string());
    Ok((StatusCode::CREATED, Json(TrackCommentResponse {
        id: inserted.id, track_id, user_id: user.id, display_name,
        body: inserted.body, created_at: inserted.created_at.to_rfc3339(),
    })))
}

pub async fn delete_comment(
    State(state): State<AppState>,
    Path((track_id, comment_id)): Path<(i32, i32)>,
    user: CurrentUser,
) -> Result<StatusCode, AppError> {
    let comment = TrackComment::find_by_id(comment_id).one(&state.db).await?
        .filter(|item| item.track_id == track_id)
        .ok_or_else(|| AppError::NotFound("Comentario no encontrado".to_string()))?;
    if comment.user_id != user.id && user.role != crate::features::catalog::dto::UserRole::Admin {
        return Err(AppError::Forbidden("Solo quien escribió el comentario o ADMIN puede eliminarlo".to_string()));
    }
    TrackComment::delete_by_id(comment_id).exec(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
