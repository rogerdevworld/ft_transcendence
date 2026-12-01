use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
};
use chrono::Utc;
use redis::AsyncCommands;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::{
    entities::{playlist, playlist_track, track},
    error::AppError,
    features::{
        catalog::authz::{SessionData, session_redis_key},
        playlist::dto::{
            CreatePlaylistDto, PlaylistResponse, PlaylistTrackItem, UpdatePlaylistDto,
        },
    },
    state::AppState,
};

fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    let raw = headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?;
    let token = raw.strip_prefix("Bearer ")?.trim();
    if token.is_empty() { None } else { Some(token) }
}

async fn get_session_from_headers(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<Option<SessionData>, AppError> {
    let Some(token) = extract_bearer_token(headers) else {
        return Ok(None);
    };

    let mut conn = state.redis.clone();
    let raw: Option<String> = conn
        .get(session_redis_key(token))
        .await
        .map_err(|e| AppError::Internal(format!("Error leyendo sesión en Redis: {}", e)))?;

    let Some(json_str) = raw else {
        return Ok(None);
    };

    let session: SessionData = serde_json::from_str(&json_str)
        .map_err(|e| AppError::Internal(format!("Sesión corrupta en Redis: {}", e)))?;

    Ok(Some(session))
}

async fn require_session(state: &AppState, headers: &HeaderMap) -> Result<SessionData, AppError> {
    get_session_from_headers(state, headers)
        .await?
        .ok_or(AppError::Unauthorized)
}

async fn load_playlist_response(
    state: &AppState,
    pl: playlist::Model,
) -> Result<PlaylistResponse, AppError> {
    let items = playlist_track::Entity::find()
        .filter(playlist_track::Column::PlaylistId.eq(pl.id))
        .order_by_asc(playlist_track::Column::Position)
        .order_by_asc(playlist_track::Column::Id)
        .all(&state.db)
        .await?;

    let tracks = items
        .into_iter()
        .map(|pt| PlaylistTrackItem {
            track_id: pt.track_id,
            position: pt.position,
        })
        .collect();

    Ok(PlaylistResponse {
        id: pl.id,
        user_id: pl.user_id,
        title: pl.title,
        description: pl.description,
        is_public: pl.is_public,
        tracks,
    })
}

async fn attach_tracks(
    state: &AppState,
    playlist_id: i32,
    track_ids: &[i32],
) -> Result<(), AppError> {
    if track_ids.is_empty() {
        return Ok(());
    }

    let existing_tracks = playlist_track::Entity::find()
        .filter(playlist_track::Column::PlaylistId.eq(playlist_id))
        .all(&state.db)
        .await?;

    let mut next_pos = existing_tracks
        .iter()
        .map(|t| t.position + 1)
        .max()
        .unwrap_or(0);

    let now = Utc::now();

    for &tid in track_ids {
        // Verifica que el track exista en `tracks`
        let found_track = track::Entity::find_by_id(tid).one(&state.db).await?;
        if found_track.is_none() {
            return Err(AppError::NotFound(format!("Track {} no encontrado", tid)));
        }

        // Evita duplicados dentro de la misma playlist
        let already_in = existing_tracks.iter().any(|t| t.track_id == tid);
        if already_in {
            continue;
        }

        let new_item = playlist_track::ActiveModel {
            playlist_id: Set(playlist_id),
            track_id: Set(tid),
            position: Set(next_pos),
            added_at: Set(now),
            ..Default::default()
        };
        new_item.insert(&state.db).await?;
        next_pos += 1;
    }

    Ok(())
}

// GET /api/playlists
pub async fn list(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<PlaylistResponse>>, AppError> {
    let session = get_session_from_headers(&state, &headers).await?;

    let rows = match session {
        Some(sess) => {
            playlist::Entity::find()
                .filter(
                    Condition::any()
                        .add(playlist::Column::IsPublic.eq(true))
                        .add(playlist::Column::UserId.eq(sess.user_id)),
                )
                .order_by_desc(playlist::Column::Id)
                .all(&state.db)
                .await?
        }
        None => {
            playlist::Entity::find()
                .filter(playlist::Column::IsPublic.eq(true))
                .order_by_desc(playlist::Column::Id)
                .all(&state.db)
                .await?
        }
    };

    let mut out = Vec::with_capacity(rows.len());
    for pl in rows {
        out.push(load_playlist_response(&state, pl).await?);
    }

    Ok(Json(out))
}

// POST /api/playlists
pub async fn create(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<CreatePlaylistDto>,
) -> Result<(StatusCode, Json<PlaylistResponse>), AppError> {
    let session = require_session(&state, &headers).await?;

    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::BadRequest(
            "El título (title) de la playlist es obligatorio".to_string(),
        ));
    }

    let description = payload
        .description
        .map(|d| d.trim().to_string())
        .filter(|d| !d.is_empty());

    let is_public = payload.is_public.unwrap_or(true);
    let now = Utc::now();

    let new_pl = playlist::ActiveModel {
        user_id: Set(session.user_id),
        title: Set(title),
        description: Set(description),
        is_public: Set(is_public),
        created_at: Set(now),
        updated_at: Set(now),
        ..Default::default()
    };

    let created = new_pl.insert(&state.db).await?;

    if let Some(ref track_ids) = payload.track_ids {
        attach_tracks(&state, created.id, track_ids).await?;
    }

    let response = load_playlist_response(&state, created).await?;
    Ok((StatusCode::CREATED, Json(response)))
}

// GET /api/playlists/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<Json<PlaylistResponse>, AppError> {
    let pl = playlist::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Playlist {} no encontrada", id)))?;

    if !pl.is_public {
        let session = require_session(&state, &headers).await?;
        if pl.user_id != session.user_id {
            return Err(AppError::Unauthorized);
        }
    }

    let response = load_playlist_response(&state, pl).await?;
    Ok(Json(response))
}

// PATCH /api/playlists/{id}
pub async fn update(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<i32>,
    Json(payload): Json<UpdatePlaylistDto>,
) -> Result<Json<PlaylistResponse>, AppError> {
    let session = require_session(&state, &headers).await?;

    let pl = playlist::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Playlist {} no encontrada", id)))?;

    if pl.user_id != session.user_id {
        return Err(AppError::Unauthorized);
    }

    let mut active: playlist::ActiveModel = pl.into();
    let mut touched = false;

    if let Some(title) = payload.title {
        let trimmed = title.trim().to_string();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "title no puede estar vacío".to_string(),
            ));
        }
        active.title = Set(trimmed);
        touched = true;
    }

    if let Some(description) = payload.description {
        let trimmed = description.trim().to_string();
        active.description = Set(if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        });
        touched = true;
    }

    if let Some(is_public) = payload.is_public {
        active.is_public = Set(is_public);
        touched = true;
    }

    if let Some(ref remove_ids) = payload.remove_track_ids {
        if !remove_ids.is_empty() {
            playlist_track::Entity::delete_many()
                .filter(playlist_track::Column::PlaylistId.eq(id))
                .filter(playlist_track::Column::TrackId.is_in(remove_ids.clone()))
                .exec(&state.db)
                .await?;
            touched = true;
        }
    }

    if let Some(ref add_ids) = payload.add_track_ids {
        if !add_ids.is_empty() {
            attach_tracks(&state, id, add_ids).await?;
            touched = true;
        }
    }

    if touched {
        active.updated_at = Set(Utc::now());
    }

    let updated = active.update(&state.db).await?;
    let response = load_playlist_response(&state, updated).await?;
    Ok(Json(response))
}

// DELETE /api/playlists/{id}
pub async fn delete(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<i32>,
) -> Result<StatusCode, AppError> {
    let session = require_session(&state, &headers).await?;

    let pl = playlist::Entity::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Playlist {} no encontrada", id)))?;

    if pl.user_id != session.user_id {
        return Err(AppError::Unauthorized);
    }

    playlist::Entity::delete_by_id(id).exec(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
