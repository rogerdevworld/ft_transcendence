use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set};

use crate::{
    entities::live_stream::{self, Entity as LiveStream},
    error::AppError,
    features::{
        catalog::authz::{CurrentUser, ensure_artist_or_admin, ensure_owner_or_admin},
        live_streams::dto::{CreateLiveStreamDto, LiveStreamResponse, UpdateLiveStreamDto},
    },
    state::AppState,
};

fn validate_ppv(is_ppv: bool, price_cents: Option<i32>) -> Result<Option<i32>, AppError> {
    if is_ppv {
        match price_cents {
            Some(price) if price > 0 => Ok(Some(price)),
            _ => Err(AppError::BadRequest(
                "El contenido PPV requiere un precio en céntimos mayor que cero".to_string(),
            )),
        }
    } else if price_cents.is_some() {
        Err(AppError::BadRequest(
            "price_cents solo se puede indicar cuando is_ppv es true".to_string(),
        ))
    } else {
        Ok(None)
    }
}

fn validate_playback_url(value: Option<String>) -> Result<Option<String>, AppError> {
    let Some(value) = value else { return Ok(None) };
    let trimmed = value.trim();
    let parsed = reqwest::Url::parse(trimmed)
        .map_err(|_| AppError::BadRequest("playback_url debe ser una URL HTTP(S) válida".to_string()))?;
    if !matches!(parsed.scheme(), "http" | "https") || parsed.host_str().is_none() {
        return Err(AppError::BadRequest(
            "playback_url debe usar http o https y tener un host".to_string(),
        ));
    }
    Ok(Some(trimmed.to_string()))
}

fn to_response(stream: live_stream::Model) -> LiveStreamResponse {
    LiveStreamResponse {
        id: stream.id,
        owner_id: stream.owner_id,
        title: stream.title,
        description: stream.description,
        playback_url: stream.playback_url,
        status: stream.status,
        scheduled_at: stream.scheduled_at.map(|date| date.to_rfc3339()),
        started_at: stream.started_at.map(|date| date.to_rfc3339()),
        ended_at: stream.ended_at.map(|date| date.to_rfc3339()),
        is_ppv: stream.is_ppv,
        price_cents: stream.price_cents,
    }
}

// GET /api/live-streams: listar emisiones públicas en directo y programadas.
pub async fn list(
    State(state): State<AppState>,
) -> Result<Json<Vec<LiveStreamResponse>>, AppError> {
    let streams = LiveStream::find()
        .filter(live_stream::Column::Status.is_in(["LIVE", "SCHEDULED"]))
        .order_by_asc(live_stream::Column::ScheduledAt)
        .all(&state.db)
        .await?;
    Ok(Json(streams.into_iter().map(to_response).collect()))
}

pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<LiveStreamResponse>, AppError> {
    let stream = LiveStream::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Emisión {} no encontrada", id)))?;
    Ok(Json(to_response(stream)))
}

// POST /api/live-streams: crea una emisión programada.
pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateLiveStreamDto>,
) -> Result<(StatusCode, Json<LiveStreamResponse>), AppError> {
    ensure_artist_or_admin(&current_user)?;
    let title = payload.title.trim();
    if title.is_empty() {
        return Err(AppError::BadRequest("title es obligatorio".to_string()));
    }
    let is_ppv = payload.is_ppv.unwrap_or(false);
    let price_cents = validate_ppv(is_ppv, payload.price_cents)?;
    let playback_url = validate_playback_url(payload.playback_url)?;
    let created = live_stream::ActiveModel {
        owner_id: Set(current_user.id),
        title: Set(title.to_string()),
        description: Set(payload.description.map(|value| value.trim().to_string()).filter(|value| !value.is_empty())),
        playback_url: Set(playback_url),
        status: Set("SCHEDULED".to_string()),
        scheduled_at: Set(payload.scheduled_at),
        is_ppv: Set(is_ppv),
        price_cents: Set(price_cents),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;
    Ok((StatusCode::CREATED, Json(to_response(created))))
}

pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateLiveStreamDto>,
) -> Result<Json<LiveStreamResponse>, AppError> {
    let stream = LiveStream::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Emisión {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(stream.owner_id))?;
    let mut active: live_stream::ActiveModel = stream.clone().into();
    if let Some(title) = payload.title {
        if title.trim().is_empty() {
            return Err(AppError::BadRequest("title no puede estar vacío".to_string()));
        }
        active.title = Set(title.trim().to_string());
    }
    if let Some(description) = payload.description {
        let description = description.trim();
        active.description = Set(if description.is_empty() {
            None
        } else {
            Some(description.to_string())
        });
    }
    if let Some(url) = payload.playback_url {
        active.playback_url = Set(validate_playback_url(Some(url))?);
    }
    if let Some(scheduled_at) = payload.scheduled_at {
        active.scheduled_at = Set(Some(scheduled_at));
    }
    if payload.is_ppv.is_some() || payload.price_cents.is_some() {
        let is_ppv = payload.is_ppv.unwrap_or(stream.is_ppv);
        let price = if is_ppv {
            payload.price_cents.or(stream.price_cents)
        } else {
            None
        };
        active.is_ppv = Set(is_ppv);
        active.price_cents = Set(validate_ppv(is_ppv, price)?);
    }
    active.updated_at = Set(chrono::Utc::now());
    Ok(Json(to_response(active.update(&state.db).await?)))
}

pub async fn start(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<LiveStreamResponse>, AppError> {
    let stream = LiveStream::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Emisión {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(stream.owner_id))?;
    if stream.playback_url.as_deref().map(str::is_empty).unwrap_or(true) {
        return Err(AppError::BadRequest("Configura playback_url antes de iniciar la emisión".to_string()));
    }
    if stream.status == "ENDED" {
        return Err(AppError::BadRequest("Una emisión finalizada no se puede reiniciar".to_string()));
    }
    let mut active: live_stream::ActiveModel = stream.into();
    active.status = Set("LIVE".to_string());
    active.started_at = Set(Some(chrono::Utc::now()));
    active.ended_at = Set(None);
    active.updated_at = Set(chrono::Utc::now());
    Ok(Json(to_response(active.update(&state.db).await?)))
}

pub async fn end(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<LiveStreamResponse>, AppError> {
    let stream = LiveStream::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Emisión {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(stream.owner_id))?;
    let mut active: live_stream::ActiveModel = stream.into();
    active.status = Set("ENDED".to_string());
    active.ended_at = Set(Some(chrono::Utc::now()));
    active.updated_at = Set(chrono::Utc::now());
    Ok(Json(to_response(active.update(&state.db).await?)))
}

pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    let stream = LiveStream::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Emisión {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(stream.owner_id))?;
    LiveStream::delete_by_id(id).exec(&state.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
