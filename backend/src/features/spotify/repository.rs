use axum::http::StatusCode;
use sea_orm::{DatabaseConnection, EntityTrait, Set, sea_query::OnConflict};

use crate::entities::{
    ai_rag_documents::{self, Entity as AiRagDocuments},
    external_tracks::{self, Entity as ExternalTracks},
};
use crate::features::spotify::dto::NormalizedSpotifyTrack;

pub async fn upsert_spotify_track(
    db: &DatabaseConnection,
    track: &NormalizedSpotifyTrack,
    local_album_id: Option<i64>,
) -> Result<i64, (StatusCode, String)> {
    let artists_joined = track.artists.join(", ");

    let active_model = external_tracks::ActiveModel {
        provider: Set(track.provider.clone()),
        external_id: Set(track.external_id.clone()),
        title: Set(track.title.clone()),
        artists: Set(artists_joined),
        album_title: Set(track.album_title.clone()),
        cover_url: Set(track.cover_url.clone()),
        external_url: Set(track.external_url.clone()),
        isrc: Set(track.isrc.clone()),
        duration_secs: Set((track.duration_ms / 1000) as i64),
        popularity: Set(track.popularity.map(|p| p as i32)),
        local_album_id: Set(local_album_id),
        ..Default::default()
    };

    ExternalTracks::insert(active_model)
        .on_conflict(
            OnConflict::columns([
                external_tracks::Column::Provider,
                external_tracks::Column::ExternalId,
            ])
            .update_columns([
                external_tracks::Column::Title,
                external_tracks::Column::Artists,
                external_tracks::Column::AlbumTitle,
                external_tracks::Column::CoverUrl,
                external_tracks::Column::ExternalUrl,
                external_tracks::Column::Isrc,
                external_tracks::Column::DurationSecs,
                external_tracks::Column::Popularity,
                external_tracks::Column::LocalAlbumId,
            ])
            .to_owned(),
        )
        .exec(db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error guardando track de Spotify en MariaDB: {e}"),
            )
        })?;

    use sea_orm::{ColumnTrait, QueryFilter};
    let saved = ExternalTracks::find()
        .filter(external_tracks::Column::Provider.eq(&track.provider))
        .filter(external_tracks::Column::ExternalId.eq(&track.external_id))
        .one(db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error consultando track de Spotify guardado: {e}"),
            )
        })?
        .ok_or_else(|| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                "Track de Spotify no encontrado tras upsert".to_string(),
            )
        })?;

    Ok(saved.id)
}

pub async fn upsert_rag_document(
    db: &DatabaseConnection,
    id: &str,
    title: &str,
    category: Option<&str>,
    content: &str,
    embedding: &[f32],
) -> Result<(), (StatusCode, String)> {
    let embedding_json = serde_json::to_string(embedding).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error serializando embedding: {e}"),
        )
    })?;

    let active_model = ai_rag_documents::ActiveModel {
        id: Set(id.to_string()),
        title: Set(title.to_string()),
        category: Set(category.map(str::to_string)),
        content: Set(content.to_string()),
        embedding_json: Set(embedding_json),
    };

    AiRagDocuments::insert(active_model)
        .on_conflict(
            OnConflict::column(ai_rag_documents::Column::Id)
                .update_columns([
                    ai_rag_documents::Column::Title,
                    ai_rag_documents::Column::Category,
                    ai_rag_documents::Column::Content,
                    ai_rag_documents::Column::EmbeddingJson,
                ])
                .to_owned(),
        )
        .exec(db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error guardando documento RAG en MariaDB: {e}"),
            )
        })?;

    Ok(())
}
