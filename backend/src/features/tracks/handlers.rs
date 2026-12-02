use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DeleteResult, EntityTrait, QueryFilter, Set, TryIntoModel,
};

use crate::{
    entities::albums::Entity as Album,
    error::AppError,
    features::{
        analytics::handlers::record_activity,
        catalog::authz::{
            CurrentUser, OptionalCurrentUser, ensure_admin, ensure_artist_or_admin,
            ensure_owner_or_admin,
        },
        catalog::dto::{
            MediaAssetDto, MediaKind, PublishStatus, SourceKind, parse_images, serialize_images,
        },
        tracks::{
            dto::{
                CreateTrackDto, EnhanceTrackDto, EnhanceTrackResponse, LyricLine, TrackResponse,
                UpdateTrackDto,
            },
            model::{
                self, AssetActiveModel, DEFAULT_CHUNK_SIZE, Entity as Track, TrackAsset,
                calculate_total_chunks, normalize_media_kind, normalize_source_kind,
            },
        },
    },
    state::AppState,
};

pub(crate) fn validate_ppv_price(is_ppv: bool, price_cents: Option<i32>) -> Result<Option<i32>, AppError> {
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

pub fn parse_media_kind(raw: &str) -> MediaKind {
    match raw.trim().to_ascii_uppercase().as_str() {
        "VIDEO" => MediaKind::Video,
        "PODCAST" => MediaKind::Podcast,
        "AUDIOBOOK" => MediaKind::Audiobook,
        _ => MediaKind::Audio,
    }
}

pub fn parse_source_kind(raw: &str) -> SourceKind {
    match raw.trim().to_ascii_uppercase().as_str() {
        "EXTERNAL" => SourceKind::External,
        "P2P" => SourceKind::P2p,
        _ => SourceKind::Local,
    }
}

pub fn status_to_db(status: &PublishStatus) -> String {
    match status {
        PublishStatus::Published => "PUBLISHED".to_string(),
        PublishStatus::UnderReview => "UNDER_REVIEW".to_string(),
        other => format!("{other:?}").to_ascii_uppercase(),
    }
}

pub fn parse_publish_status(raw: &str) -> PublishStatus {
    match raw.trim().to_ascii_uppercase().as_str() {
        "DRAFT" => PublishStatus::Draft,
        "PROCESSING" => PublishStatus::Processing,
        "UNDER_REVIEW" => PublishStatus::UnderReview,
        "REJECTED" | "BANNED" => PublishStatus::Rejected,
        "ARCHIVED" => PublishStatus::Archived,
        "HIDDEN" => PublishStatus::Hidden,
        _ => PublishStatus::Published,
    }
}

pub fn parse_lyrics(raw: &Option<String>) -> Vec<LyricLine> {
    let mut lines: Vec<LyricLine> = raw
        .as_deref()
        .and_then(|s| serde_json::from_str::<Vec<LyricLine>>(s).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|l| !l.text.trim().is_empty())
        .map(|mut l| {
            l.text = l.text.trim().to_string();
            l
        })
        .collect();

    lines.sort_by_key(|l| l.time_ms);
    lines
}

pub fn serialize_lyrics(lines: &Option<Vec<LyricLine>>) -> Option<String> {
    let mut cleaned: Vec<LyricLine> = lines
        .as_ref()?
        .iter()
        .filter(|l| !l.text.trim().is_empty())
        .cloned()
        .map(|mut l| {
            l.text = l.text.trim().to_string();
            l
        })
        .collect();

    if cleaned.is_empty() {
        return None;
    }

    cleaned.sort_by_key(|l| l.time_ms);
    serde_json::to_string(&cleaned).ok()
}

pub(crate) fn to_response(
    track: model::Model,
    asset: Option<crate::entities::track_asset::Model>,
) -> TrackResponse {
    let status = parse_publish_status(&track.status);
    let images = parse_images(&track.images);
    let lyrics = parse_lyrics(&track.lyrics_json);

    TrackResponse {
        id: track.id,
        title: track.title,
        artist: track.artist,
        album_id: track.album_id,
        media_kind: parse_media_kind(&track.media_kind),
        source_kind: parse_source_kind(&track.source_kind),
        status,
        owner_id: track.owner_id,
        external_source: track.external_source,
        external_id: track.external_id,
        duration_secs: track.duration_secs,
        is_ad: track.is_ad,
        is_ppv: track.is_ppv,
        price_cents: track.price_cents,
        images,
        lyrics,
        asset: asset.map(|a| MediaAssetDto {
            file_size: a.file_size.max(0) as u64,
            chunk_size: a.chunk_size.max(0) as u64,
            total_chunks: a.total_chunks.max(0) as u64,
            mime_type: a.mime_type,
        }),
    }
}

async fn ensure_album_exists(
    db: &sea_orm::DatabaseConnection,
    album_id: i32,
) -> Result<(), AppError> {
    Album::find_by_id(album_id)
        .one(db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Álbum {} no encontrado", album_id)))?;
    Ok(())
}

// POST /api/tracks
pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateTrackDto>,
) -> Result<(StatusCode, Json<TrackResponse>), AppError> {
    ensure_artist_or_admin(&current_user)?;
    let title = payload.title.trim().to_string();
    let artist = payload.artist.trim().to_string();

    if title.is_empty() || artist.is_empty() {
        return Err(AppError::BadRequest(
            "title y artist son obligatorios".to_string(),
        ));
    }

    if let Some(album_id) = payload.album_id {
        ensure_album_exists(&state.db, album_id).await?;
    }

    let media_kind = normalize_media_kind(payload.media_kind);
    let has_external = payload
        .external_id
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let source_kind = normalize_source_kind(payload.source_kind, has_external);
    let publish_status = if current_user.role == crate::features::catalog::dto::UserRole::Admin {
        payload.status.unwrap_or(PublishStatus::Published)
    } else {
        PublishStatus::UnderReview
    };
    let images_json = serialize_images(&payload.images);
    let lyrics_json = serialize_lyrics(&payload.lyrics);
    let local_file_meta = match &payload.file_path {
        Some(path) if !path.trim().is_empty() => {
            let meta = tokio::fs::metadata(path.trim()).await.map_err(|_| {
                AppError::BadRequest(format!("No se encontró el archivo en {}", path))
            })?;
            Some((path.trim().to_string(), meta.len() as i64))
        }
        _ => None,
    };

    let new_track = model::ActiveModel {
        title: Set(title),
        artist: Set(artist),
        album_id: Set(payload.album_id),
        media_kind: Set(media_kind.clone()),
        source_kind: Set(source_kind),
        status: Set(status_to_db(&publish_status)),
        owner_id: Set(
            if current_user.role == crate::features::catalog::dto::UserRole::Admin {
                payload.owner_id.or(Some(current_user.id))
            } else {
                Some(current_user.id)
            },
        ),
        external_source: Set(payload.external_source),
        external_id: Set(payload.external_id),
        duration_secs: Set(payload.duration_secs.unwrap_or(0).max(0)),
        is_ad: Set(payload.is_ad.unwrap_or(false)),
        is_ppv: Set(payload.is_ppv.unwrap_or(false)),
        price_cents: Set(validate_ppv_price(payload.is_ppv.unwrap_or(false), payload.price_cents)?),
        images: Set(images_json),
        lyrics_json: Set(lyrics_json),
        ..Default::default()
    };

    let created_track = new_track.insert(&state.db).await?;

    let created_asset = if let Some((file_path, file_size)) = local_file_meta {
        let chunk_size = payload.chunk_size.unwrap_or(DEFAULT_CHUNK_SIZE).max(1024);
        let total_chunks = calculate_total_chunks(file_size, chunk_size);
        let mime_type = payload.mime_type.unwrap_or_else(|| {
            if media_kind == "VIDEO" {
                "video/mp4".to_string()
            } else {
                "audio/mpeg".to_string()
            }
        });

        let new_asset = AssetActiveModel {
            track_id: Set(created_track.id),
            file_path: Set(file_path),
            mime_type: Set(mime_type),
            file_size: Set(file_size),
            chunk_size: Set(chunk_size),
            total_chunks: Set(total_chunks),
            ..Default::default()
        };

        Some(new_asset.insert(&state.db).await?)
    } else {
        None
    };

    Ok((
        StatusCode::CREATED,
        Json(to_response(created_track, created_asset)),
    ))
}

// GET /api/tracks
pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<TrackResponse>>, AppError> {
    let tracks = Track::find()
        .filter(model::Column::Status.eq("PUBLISHED"))
        .all(&state.db)
        .await?;
    let mut result = Vec::with_capacity(tracks.len());

    for t in tracks {
        let asset = TrackAsset::find()
            .filter(crate::entities::track_asset::Column::TrackId.eq(t.id))
            .one(&state.db)
            .await?;
        result.push(to_response(t, asset));
    }

    Ok(Json(result))
}

// GET /api/tracks/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<TrackResponse>, AppError> {
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .filter(|track| track.status == "PUBLISHED")
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;

    let asset = TrackAsset::find()
        .filter(crate::entities::track_asset::Column::TrackId.eq(track.id))
        .one(&state.db)
        .await?;

    Ok(Json(to_response(track, asset)))
}

// PATCH /api/tracks/{id}
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateTrackDto>,
) -> Result<Json<TrackResponse>, AppError> {
    ensure_artist_or_admin(&current_user)?;
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, track.owner_id)?;

    if let Some(album_id) = payload.album_id {
        ensure_album_exists(&state.db, album_id).await?;
    }

    let current_is_ppv = track.is_ppv;
    let current_price_cents = track.price_cents;
    let mut active: model::ActiveModel = track.into();

    if let Some(title) = payload.title {
        let trimmed = title.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "title no puede estar vacío".to_string(),
            ));
        }
        active.title = Set(trimmed.to_string());
    }

    if let Some(artist) = payload.artist {
        let trimmed = artist.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "artist no puede estar vacío".to_string(),
            ));
        }
        active.artist = Set(trimmed.to_string());
    }

    if let Some(album_id) = payload.album_id {
        active.album_id = Set(Some(album_id));
    }

    if let Some(kind) = payload.media_kind {
        let raw_kind = match kind {
            MediaKind::Audio => "AUDIO",
            MediaKind::Video => "VIDEO",
            MediaKind::Podcast => "PODCAST",
            MediaKind::Audiobook => "AUDIOBOOK",
        };
        active.media_kind = Set(normalize_media_kind(Some(raw_kind.to_string())));
    }

    if current_user.role == crate::features::catalog::dto::UserRole::Admin
        && let Some(status) = payload.status
    {
        active.status = Set(status_to_db(&status));
    }
    if current_user.role != crate::features::catalog::dto::UserRole::Admin {
        active.status = Set("UNDER_REVIEW".to_string());
    }

    if let Some(duration_secs) = payload.duration_secs {
        active.duration_secs = Set(duration_secs.max(0));
    }

    if let Some(is_ad) = payload.is_ad {
        active.is_ad = Set(is_ad);
    }
    if payload.is_ppv.is_some() || payload.price_cents.is_some() {
        let is_ppv = payload.is_ppv.unwrap_or(current_is_ppv);
        let price_cents = if is_ppv {
            payload.price_cents.or(current_price_cents)
        } else {
            None
        };
        active.is_ppv = Set(is_ppv);
        active.price_cents = Set(validate_ppv_price(is_ppv, price_cents)?);
    }

    if let Some(images) = payload.images {
        active.images = Set(serialize_images(&Some(images)));
    }

    if let Some(lyrics) = payload.lyrics {
        active.lyrics_json = Set(serialize_lyrics(&Some(lyrics)));
    }

    let updated_track = active.update(&state.db).await?;

    let asset = TrackAsset::find()
        .filter(crate::entities::track_asset::Column::TrackId.eq(updated_track.id))
        .one(&state.db)
        .await?;

    Ok(Json(to_response(updated_track, asset)))
}

// DELETE /api/tracks/{id}
pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    ensure_artist_or_admin(&current_user)?;
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, track.owner_id)?;

    if let Some(asset) = TrackAsset::find()
        .filter(crate::entities::track_asset::Column::TrackId.eq(track.id))
        .one(&state.db)
        .await?
    {
        let _ = tokio::fs::remove_file(&asset.file_path).await;
        let asset_active: crate::entities::track_asset::ActiveModel = asset.into();
        asset_active.delete(&state.db).await?;
    }

    let active: model::ActiveModel = track.into();
    let _res: DeleteResult = active.delete(&state.db).await?;

    Ok(StatusCode::NO_CONTENT)
}

// POST /api/tracks/{id}/enhance
pub async fn enhance(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<EnhanceTrackDto>,
) -> Result<Json<EnhanceTrackResponse>, AppError> {
    ensure_admin(&current_user)?;
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;

    let track_id = track.id;
    let mut target_media_kind = track.media_kind.clone();
    let mut active: model::ActiveModel = track.into();
    let mut touched = false;

    if let Some(kind) = payload.media_kind {
        let raw_kind = match kind {
            MediaKind::Audio => "AUDIO",
            MediaKind::Video => "VIDEO",
            MediaKind::Podcast => "PODCAST",
            MediaKind::Audiobook => "AUDIOBOOK",
        };
        let normalized = normalize_media_kind(Some(raw_kind.to_string()));
        target_media_kind = normalized.clone();
        active.media_kind = Set(normalized);
        touched = true;
    }

    if let Some(duration_secs) = payload.duration_secs {
        active.duration_secs = Set(duration_secs.max(0));
        touched = true;
    }

    if let Some(images) = payload.images {
        active.images = Set(serialize_images(&Some(images)));
        touched = true;
    }

    if let Some(lyrics) = payload.lyrics {
        active.lyrics_json = Set(serialize_lyrics(&Some(lyrics)));
        touched = true;
    }

    let existing_asset = TrackAsset::find()
        .filter(crate::entities::track_asset::Column::TrackId.eq(track_id))
        .one(&state.db)
        .await?;

    let updated_asset = if let Some(raw_path) = payload.file_path {
        let clean_path = raw_path.trim();
        if clean_path.is_empty() {
            return Err(AppError::BadRequest(
                "file_path no puede estar vacío".to_string(),
            ));
        }

        let meta = tokio::fs::metadata(clean_path).await.map_err(|_| {
            AppError::BadRequest(format!("No se encontró el archivo en {}", clean_path))
        })?;
        let file_size = meta.len() as i64;
        let chunk_size = payload
            .chunk_size
            .unwrap_or_else(|| {
                existing_asset
                    .as_ref()
                    .map(|a| a.chunk_size)
                    .unwrap_or(DEFAULT_CHUNK_SIZE)
            })
            .max(1024);
        let total_chunks = calculate_total_chunks(file_size, chunk_size);
        let mime_type = payload.mime_type.unwrap_or_else(|| {
            if target_media_kind == "VIDEO" {
                "video/mp4".to_string()
            } else {
                "audio/mpeg".to_string()
            }
        });

        touched = true;

        match existing_asset {
            Some(prev) => {
                if prev.file_path != clean_path {
                    let _ = tokio::fs::remove_file(&prev.file_path).await;
                }
                let mut asset_active: crate::entities::track_asset::ActiveModel = prev.into();
                asset_active.file_path = Set(clean_path.to_string());
                asset_active.mime_type = Set(mime_type);
                asset_active.file_size = Set(file_size);
                asset_active.chunk_size = Set(chunk_size);
                asset_active.total_chunks = Set(total_chunks);
                Some(asset_active.update(&state.db).await?)
            }
            None => {
                let new_asset = AssetActiveModel {
                    track_id: Set(track_id),
                    file_path: Set(clean_path.to_string()),
                    mime_type: Set(mime_type),
                    file_size: Set(file_size),
                    chunk_size: Set(chunk_size),
                    total_chunks: Set(total_chunks),
                    ..Default::default()
                };
                Some(new_asset.insert(&state.db).await?)
            }
        }
    } else if let Some(prev) = existing_asset {
        let prev_file_size = prev.file_size;
        let mut asset_active: crate::entities::track_asset::ActiveModel = prev.into();
        let mut asset_changed = false;

        if let Some(mime) = payload.mime_type {
            let trimmed = mime.trim();
            if !trimmed.is_empty() {
                asset_active.mime_type = Set(trimmed.to_string());
                asset_changed = true;
            }
        }

        if let Some(new_chunk) = payload.chunk_size {
            let valid_chunk = new_chunk.max(1024);
            asset_active.chunk_size = Set(valid_chunk);
            asset_active.total_chunks = Set(calculate_total_chunks(prev_file_size, valid_chunk));
            asset_changed = true;
        }

        if asset_changed {
            touched = true;
            Some(asset_active.update(&state.db).await?)
        } else {
            Some(asset_active.try_into_model()?)
        }
    } else {
        None
    };

    let updated_track = if touched {
        active.update(&state.db).await?
    } else {
        Track::find_by_id(track_id)
            .one(&state.db)
            .await?
            .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", track_id)))?
    };

    Ok(Json(EnhanceTrackResponse {
        enhanced: touched,
        enhancement_note: payload.enhancement_note,
        track: to_response(updated_track, updated_asset),
    }))
}

use crate::features::tracks::dto::{ModerateTrackDto, ModerateTrackResponse};

fn normalize_moderation_action(raw: &str) -> Result<(&'static str, bool), AppError> {
    match raw.trim().to_uppercase().as_str() {
        "APPROVE" | "APPROVED" | "PUBLISH" | "PUBLISHED" => Ok(("PUBLISHED", false)),
        "REJECT" | "REJECTED" => Ok(("REJECTED", false)),
        "REVIEW" | "UNDER_REVIEW" | "OBSERVATION" => Ok(("UNDER_REVIEW", false)),
        "BAN" | "BANNED" | "BLOCK" | "BLOCKED" => Ok(("BANNED", false)),
        "DELETE" | "DELETED" | "REMOVE" => Ok(("DELETED", true)),
        other => Err(AppError::BadRequest(format!(
            "Acción de moderación no válida: {}",
            other
        ))),
    }
}

// POST /api/tracks/{id}/moderate
pub async fn moderate(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<ModerateTrackDto>,
) -> Result<Json<ModerateTrackResponse>, AppError> {
    ensure_admin(&current_user)?;
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;

    let (target_status, should_delete) = normalize_moderation_action(&payload.action)?;
    let previous_status = track.status.clone();
    let track_owner_id = track.owner_id;
    let track_title = track.title.clone();

    let asset = TrackAsset::find()
        .filter(crate::entities::track_asset::Column::TrackId.eq(id))
        .one(&state.db)
        .await?;

    if should_delete {
        if let Some(a) = asset {
            let _ = tokio::fs::remove_file(&a.file_path).await;
            let asset_active: AssetActiveModel = a.into();
            asset_active.delete(&state.db).await?;
        }

        let track_active: model::ActiveModel = track.into();
        track_active.delete(&state.db).await?;
        if let Some(owner_id) = track_owner_id {
            crate::features::notifications::service::notify_user(
                &state.db,
                owner_id,
                "APPROVAL_RESULT",
                "Contenido eliminado",
                &format!("La pista {} fue eliminada por moderación.", track_title),
                Some("TRACK"),
                Some(id),
            )
            .await?;
        }

        return Ok(Json(ModerateTrackResponse {
            track_id: id,
            previous_status,
            current_status: "DELETED".to_string(),
            deleted: true,
            reason: payload.reason,
            admin_id: Some(current_user.id),
        }));
    }

    let mut active: model::ActiveModel = track.into();
    active.status = Set(target_status.to_string());
    let updated = active.update(&state.db).await?;
    if let Some(owner_id) = updated.owner_id
        && matches!(target_status, "PUBLISHED" | "REJECTED")
    {
        crate::features::notifications::service::notify_user(
            &state.db,
            owner_id,
            if target_status == "PUBLISHED" {
                "APPROVAL_RESULT"
            } else {
                "APPROVAL_REJECTED"
            },
            if target_status == "PUBLISHED" {
                "Contenido aprobado"
            } else {
                "Contenido rechazado"
            },
            &format!(
                "La revisión de «{}» terminó: {}.",
                updated.title, target_status
            ),
            Some("TRACK"),
            Some(id),
        )
        .await?;
    }

    Ok(Json(ModerateTrackResponse {
        track_id: id,
        previous_status,
        current_status: target_status.to_string(),
        deleted: false,
        reason: payload.reason,
        admin_id: Some(current_user.id),
    }))
}

fn playback_activity(media_kind: &str) -> (&'static str, &'static str) {
    if media_kind.eq_ignore_ascii_case("VIDEO") {
        ("VIEW", "WATCH")
    } else {
        ("PLAY", "LISTEN")
    }
}

// POST /api/tracks/{id}/plays
pub async fn record_play(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: OptionalCurrentUser,
) -> Result<StatusCode, AppError> {
    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .filter(|track| track.status == "PUBLISHED");
    let Some(track) = track else {
        return Err(AppError::NotFound(format!("Pista {} no encontrada", id)));
    };
    let (event_type, action) = playback_activity(&track.media_kind);

    record_activity(
        &state.db,
        event_type,
        None,
        Some(action),
        current_user.0.map(|user| user.id),
        Some(id),
    )
    .await?;

    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::{
        normalize_moderation_action, parse_publish_status, playback_activity, status_to_db,
    };
    use crate::features::catalog::dto::PublishStatus;

    #[test]
    fn under_review_status_round_trips() {
        assert_eq!(status_to_db(&PublishStatus::UnderReview), "UNDER_REVIEW");
        assert_eq!(
            parse_publish_status("UNDER_REVIEW"),
            PublishStatus::UnderReview
        );
    }

    #[test]
    fn moderation_can_publish_or_reject_pending_content() {
        assert_eq!(
            normalize_moderation_action("approve").unwrap(),
            ("PUBLISHED", false)
        );
        assert_eq!(
            normalize_moderation_action("reject").unwrap(),
            ("REJECTED", false)
        );
    }

    #[test]
    fn playback_activity_separates_video_views_from_audio_plays() {
        assert_eq!(playback_activity("VIDEO"), ("VIEW", "WATCH"));
        assert_eq!(playback_activity("AUDIO"), ("PLAY", "LISTEN"));
        assert_eq!(playback_activity("PODCAST"), ("PLAY", "LISTEN"));
    }
}
