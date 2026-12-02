use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use sea_orm::{ActiveModelTrait, ColumnTrait, Condition, EntityTrait, QueryFilter, Set};

use crate::{
    entities::{
        albums::{self, Entity as Album},
        track::{self, Entity as Track},
        track_asset::{self, Entity as TrackAsset},
    },
    error::AppError,
    features::{
        albums::dto::{AlbumResponse, CreateAlbumDto, ModerateAlbumDto, UpdateAlbumDto},
        catalog::authz::{
            CurrentUser, ensure_admin, ensure_artist_or_admin, ensure_owner_or_admin,
        },
        catalog::dto::{
            ImageObject, MediaAssetDto, MediaKind, PublishStatus, SourceKind, UserRole,
            parse_images, serialize_images,
        },
        tracks::dto::TrackResponse,
    },
    state::AppState,
};

fn status_to_db(status: &PublishStatus) -> String {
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

async fn map_track_with_asset(
    db: &sea_orm::DatabaseConnection,
    t: track::Model,
) -> Result<TrackResponse, AppError> {
    let asset = TrackAsset::find()
        .filter(track_asset::Column::TrackId.eq(t.id))
        .one(db)
        .await?;

    let images: Vec<ImageObject> = parse_images(&t.images);
    let lyrics = crate::features::tracks::handlers::parse_lyrics(&t.lyrics_json);

    Ok(TrackResponse {
        id: t.id,
        title: t.title,
        artist: t.artist,
        album_id: t.album_id,
        media_kind: parse_media_kind(&t.media_kind),
        source_kind: parse_source_kind(&t.source_kind),
        status: parse_publish_status(&t.status),
        owner_id: t.owner_id,
        external_source: t.external_source,
        external_id: t.external_id,
        duration_secs: t.duration_secs,
        is_ad: t.is_ad,
        is_ppv: t.is_ppv,
        price_cents: t.price_cents,
        images,
        lyrics,
        asset: asset.map(|a| MediaAssetDto {
            file_size: a.file_size.max(0) as u64,
            chunk_size: a.chunk_size.max(0) as u64,
            total_chunks: a.total_chunks.max(0) as u64,
            mime_type: a.mime_type,
        }),
    })
}

async fn build_album_response(
    db: &sea_orm::DatabaseConnection,
    a: albums::Model,
    viewer: &CurrentUser,
) -> Result<AlbumResponse, AppError> {
    let tracks_models = if viewer.role == UserRole::Admin || a.owner_id == Some(viewer.id) {
        Track::find()
            .filter(track::Column::AlbumId.eq(a.id))
            .all(db)
            .await?
    } else {
        Track::find()
            .filter(track::Column::AlbumId.eq(a.id))
            .filter(track::Column::Status.eq("PUBLISHED"))
            .all(db)
            .await?
    };

    let mut tracks = Vec::with_capacity(tracks_models.len());
    for t in tracks_models {
        tracks.push(map_track_with_asset(db, t).await?);
    }

    let tracks_count = tracks.len();
    let images = parse_images(&a.images);

    Ok(AlbumResponse {
        id: a.id,
        title: a.title,
        artist: a.artist,
        owner_id: a.owner_id,
        status: parse_publish_status(&a.status),
        moderation_note: a.moderation_note,
        images,
        tracks_count,
        tracks,
    })
}

async fn set_tracks_album(
    db: &sea_orm::DatabaseConnection,
    track_ids: &[i32],
    album_id: Option<i32>,
    current_user: &CurrentUser,
) -> Result<(), AppError> {
    if track_ids.is_empty() {
        return Ok(());
    }

    let tracks = Track::find()
        .filter(track::Column::Id.is_in(track_ids.iter().copied()))
        .all(db)
        .await?;

    for t in tracks {
        ensure_owner_or_admin(current_user, t.owner_id)?;
        let mut active: track::ActiveModel = t.into();
        active.album_id = Set(album_id);
        active.update(db).await?;
    }

    Ok(())
}

// POST /api/albums
pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateAlbumDto>,
) -> Result<(StatusCode, Json<AlbumResponse>), AppError> {
    ensure_artist_or_admin(&current_user)?;
    let title = payload.title.trim().to_string();
    let artist = payload.artist.trim().to_string();

    if title.is_empty() || artist.is_empty() {
        return Err(AppError::BadRequest(
            "title y artist son obligatorios".to_string(),
        ));
    }

    let status = if current_user.role == UserRole::Admin {
        payload.status.unwrap_or(PublishStatus::Published)
    } else {
        PublishStatus::UnderReview
    };
    let images_json = serialize_images(&payload.images);
    let owner_id = if current_user.role == UserRole::Admin {
        payload.owner_id.unwrap_or(current_user.id)
    } else {
        current_user.id
    };

    let new_album = albums::ActiveModel {
        title: Set(title),
        artist: Set(artist),
        owner_id: Set(Some(owner_id)),
        status: Set(status_to_db(&status)),
        moderation_note: Set(None),
        images: Set(images_json),
        ..Default::default()
    };

    let created = new_album.insert(&state.db).await?;

    if let Some(track_ids) = payload.track_ids {
        set_tracks_album(&state.db, &track_ids, Some(created.id), &current_user).await?;
    }

    let resp = build_album_response(&state.db, created, &current_user).await?;
    Ok((StatusCode::CREATED, Json(resp)))
}

// GET /api/albums
pub async fn list(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<AlbumResponse>>, AppError> {
    let albums = if current_user.role == UserRole::Admin {
        Album::find().all(&state.db).await?
    } else {
        Album::find()
            .filter(
                Condition::any()
                    .add(albums::Column::Status.eq("PUBLISHED"))
                    .add(albums::Column::OwnerId.eq(current_user.id)),
            )
            .all(&state.db)
            .await?
    };
    let mut out = Vec::with_capacity(albums.len());

    for a in albums {
        out.push(build_album_response(&state.db, a, &current_user).await?);
    }

    Ok(Json(out))
}

// GET /api/albums/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<AlbumResponse>, AppError> {
    let found = Album::find_by_id(id)
        .one(&state.db)
        .await?
        .filter(|album| {
            album.status == "PUBLISHED"
                || album.owner_id == Some(current_user.id)
                || current_user.role == UserRole::Admin
        })
        .ok_or_else(|| AppError::NotFound(format!("Álbum {} no encontrado", id)))?;

    let resp = build_album_response(&state.db, found, &current_user).await?;
    Ok(Json(resp))
}

// PATCH /api/albums/{id}
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateAlbumDto>,
) -> Result<Json<AlbumResponse>, AppError> {
    ensure_artist_or_admin(&current_user)?;
    let found = Album::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Álbum {} no encontrado", id)))?;

    ensure_owner_or_admin(&current_user, found.owner_id)?;
    if payload.status.is_some() && current_user.role != UserRole::Admin {
        return Err(AppError::Forbidden(
            "Solo un administrador puede cambiar el estado del álbum".to_string(),
        ));
    }
    let album_id = found.id;
    let mut active: albums::ActiveModel = found.into();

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

    if current_user.role == UserRole::Admin
        && let Some(status) = payload.status
    {
        active.status = Set(status_to_db(&status));
    }
    if current_user.role != UserRole::Admin {
        active.status = Set("UNDER_REVIEW".to_string());
    }

    if let Some(images) = payload.images {
        active.images = Set(serialize_images(&Some(images)));
    }

    let updated = active.update(&state.db).await?;

    if let Some(add_ids) = payload.add_track_ids {
        set_tracks_album(&state.db, &add_ids, Some(album_id), &current_user).await?;
    }

    if let Some(remove_ids) = payload.remove_track_ids {
        // Solo desvinculamos tracks que realmente pertenezcan a este álbum
        let tracks = Track::find()
            .filter(track::Column::Id.is_in(remove_ids))
            .filter(track::Column::AlbumId.eq(album_id))
            .all(&state.db)
            .await?;

        for t in tracks {
            ensure_owner_or_admin(&current_user, t.owner_id)?;
            let mut t_active: track::ActiveModel = t.into();
            t_active.album_id = Set(None);
            t_active.update(&state.db).await?;
        }
    }

    let resp = build_album_response(&state.db, updated, &current_user).await?;
    Ok(Json(resp))
}

// POST /api/albums/{id}/moderate
pub async fn moderate(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<ModerateAlbumDto>,
) -> Result<Json<AlbumResponse>, AppError> {
    ensure_admin(&current_user)?;

    let found = Album::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Álbum {} no encontrado", id)))?;

    let mut active: albums::ActiveModel = found.into();
    active.status = Set(status_to_db(&payload.status));
    active.moderation_note = Set(payload.moderation_note);

    let updated = active.update(&state.db).await?;
    if let Some(owner_id) = updated.owner_id
        && matches!(updated.status.as_str(), "PUBLISHED" | "REJECTED")
    {
        crate::features::notifications::service::notify_user(
            &state.db,
            owner_id,
            if updated.status == "PUBLISHED" {
                "APPROVAL_RESULT"
            } else {
                "APPROVAL_REJECTED"
            },
            if updated.status == "PUBLISHED" {
                "Álbum aprobado"
            } else {
                "Álbum rechazado"
            },
            &format!(
                "La revisión de «{}» terminó: {}.",
                updated.title, updated.status
            ),
            Some("ALBUM"),
            Some(id),
        )
        .await?;
    }
    let resp = build_album_response(&state.db, updated, &current_user).await?;
    Ok(Json(resp))
}

// DELETE /api/albums/{id}
pub async fn delete_album(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    ensure_artist_or_admin(&current_user)?;
    let found = Album::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Álbum {} no encontrado", id)))?;
    ensure_owner_or_admin(&current_user, found.owner_id)?;

    // Por seguridad, dejamos los tracks sin álbum (album_id = NULL) antes de borrar
    let linked_tracks = Track::find()
        .filter(track::Column::AlbumId.eq(found.id))
        .all(&state.db)
        .await?;

    for t in linked_tracks {
        ensure_owner_or_admin(&current_user, t.owner_id)?;
        let mut t_active: track::ActiveModel = t.into();
        t_active.album_id = Set(None);
        t_active.update(&state.db).await?;
    }

    let active: albums::ActiveModel = found.into();
    active.delete(&state.db).await?;

    Ok(StatusCode::NO_CONTENT)
}
