use axum::{Json, extract::State};
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};

use crate::{
    error::AppError,
    features::{
        albums::handlers::parse_publish_status,
        catalog::{
            authz::{CurrentUser, ensure_artist_or_admin},
            dto::{MediaKind, SourceKind, UserRole, parse_images},
        },
        studio::dto::StudioReleaseDto,
        tracks::model::{Column as TrackColumn, Entity as Track},
    },
    state::AppState,
};

fn parse_media_kind(raw: &str) -> MediaKind {
    match raw.trim().to_ascii_uppercase().as_str() {
        "VIDEO" => MediaKind::Video,
        "PODCAST" => MediaKind::Podcast,
        "AUDIOBOOK" => MediaKind::Audiobook,
        _ => MediaKind::Audio,
    }
}

fn parse_source_kind(raw: &str) -> SourceKind {
    match raw.trim().to_ascii_uppercase().as_str() {
        "EXTERNAL" => SourceKind::External,
        "P2P" => SourceKind::P2p,
        _ => SourceKind::Local,
    }
}

// GET /api/me/studio/releases
pub async fn list_releases(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<StudioReleaseDto>>, AppError> {
    ensure_artist_or_admin(&current_user)?;
    let tracks = if current_user.role == UserRole::Admin {
        Track::find().all(&state.db).await?
    } else {
        Track::find()
            .filter(TrackColumn::OwnerId.eq(current_user.id))
            .all(&state.db)
            .await?
    };
    let releases = tracks
        .into_iter()
        .map(|t| StudioReleaseDto {
            id: t.id,
            title: t.title,
            artist: t.artist,
            album_id: t.album_id,
            owner_id: t.owner_id,
            media_kind: parse_media_kind(&t.media_kind),
            source_kind: parse_source_kind(&t.source_kind),
            status: parse_publish_status(&t.status),
            duration_secs: t.duration_secs,
            is_ad: t.is_ad,
            is_ppv: t.is_ppv,
            price_cents: t.price_cents,
            images: parse_images(&t.images),
        })
        .collect();

    Ok(Json(releases))
}
