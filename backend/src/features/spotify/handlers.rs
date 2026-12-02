use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde::{Deserialize, Serialize};

use crate::{
    features::spotify::{
        client::{fetch_spotify_track, get_spotify_token},
        dto::{ImportSpotifyTrackRequest, ImportSpotifyTrackResponse, NormalizedSpotifyTrack},
        repository::{upsert_rag_document, upsert_spotify_track},
    },
    features::{
        analytics::handlers::record_activity,
        catalog::{authz::CurrentUser, dto::UserRole},
    },
    state::AppState,
};

fn require_admin(user: &CurrentUser) -> Result<(), (StatusCode, String)> {
    if user.role == UserRole::Admin {
        Ok(())
    } else {
        Err((
            StatusCode::FORBIDDEN,
            "Se requiere rol ADMIN para usar la integración externa".to_string(),
        ))
    }
}

#[derive(Serialize)]
struct AiEmbedPayload {
    text: String,
}

#[derive(Deserialize)]
struct AiEmbedResponse {
    embedding: Vec<f32>,
}

pub async fn get_spotify_track_handler(
    State(state): State<AppState>,
    Path(external_id): Path<String>,
    current_user: CurrentUser,
) -> Result<Json<NormalizedSpotifyTrack>, (StatusCode, String)> {
    require_admin(&current_user)?;
    let http = reqwest::Client::new();
    let mut redis_conn = state.redis.clone();
    let token = get_spotify_token(
        &http,
        &mut redis_conn,
        &state.config.spotify_client_id,
        &state.config.spotify_client_secret,
    )
    .await?;

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("SPOTIFY"),
        Some("TRACK_LOOKUP"),
        Some(current_user.id),
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar el uso de Spotify: {error}"),
        )
    })?;
    let track = fetch_spotify_track(&http, &token, &external_id).await?;
    Ok(Json(track))
}

pub async fn import_spotify_track_handler(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<ImportSpotifyTrackRequest>,
) -> Result<(StatusCode, Json<ImportSpotifyTrackResponse>), (StatusCode, String)> {
    require_admin(&current_user)?;
    let http = reqwest::Client::new();
    let mut redis_conn = state.redis.clone();
    let token = get_spotify_token(
        &http,
        &mut redis_conn,
        &state.config.spotify_client_id,
        &state.config.spotify_client_secret,
    )
    .await?;

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("SPOTIFY"),
        Some("TRACK_IMPORT"),
        Some(current_user.id),
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar el uso de Spotify: {error}"),
        )
    })?;
    let track = fetch_spotify_track(&http, &token, &payload.external_id).await?;
    let id = upsert_spotify_track(&state.db, &track, payload.album_id).await?;

    if payload.index_in_rag {
        let summary = format!(
            "Spotify Track: {} | Artists: {} | Album: {}",
            track.title,
            track.artists.join(", "),
            track.album_title.as_deref().unwrap_or("Unknown")
        );

        let embed_resp = http
            .post(format!("{}/embed", state.config.ai_service_url))
            .json(&AiEmbedPayload {
                text: summary.clone(),
            })
            .send()
            .await
            .map_err(|e| {
                (
                    StatusCode::BAD_GATEWAY,
                    format!("Error generando embedding en ai-service: {e}"),
                )
            })?;

        if !embed_resp.status().is_success() {
            let status = embed_resp.status();
            let body = embed_resp.text().await.unwrap_or_default();
            return Err((
                StatusCode::BAD_GATEWAY,
                format!("ai-service /embed falló ({status}): {body}"),
            ));
        }

        let embed_data: AiEmbedResponse = embed_resp.json().await.map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("JSON inválido desde ai-service /embed: {e}"),
            )
        })?;

        let doc_id = format!("spotify:track:{}", track.external_id);
        upsert_rag_document(
            &state.db,
            &doc_id,
            &track.title,
            Some("spotify"),
            &summary,
            &embed_data.embedding,
        )
        .await?;
    }

    Ok((
        StatusCode::CREATED,
        Json(ImportSpotifyTrackResponse {
            id,
            provider: track.provider,
            external_id: track.external_id,
            imported: true,
        }),
    ))
}
