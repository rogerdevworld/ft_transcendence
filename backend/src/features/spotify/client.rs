use axum::http::StatusCode;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use redis::{AsyncCommands, aio::ConnectionManager};
use serde::Deserialize;

use crate::features::spotify::dto::{NormalizedSpotifyTrack, SpotifyTokenResponse};

const SPOTIFY_TOKEN_KEY: &str = "spotify:app_token";

#[derive(Deserialize)]
struct RawSpotifyArtist {
    name: String,
}

#[derive(Deserialize)]
struct RawSpotifyImage {
    url: String,
}

#[derive(Deserialize)]
struct RawSpotifyAlbum {
    name: String,
    #[serde(default)]
    images: Vec<RawSpotifyImage>,
}

#[derive(Deserialize)]
struct RawSpotifyExternalIds {
    isrc: Option<String>,
}

#[derive(Deserialize)]
struct RawSpotifyExternalUrls {
    spotify: Option<String>,
}

#[derive(Deserialize)]
struct RawSpotifyTrack {
    id: String,
    name: String,
    duration_ms: u64,
    popularity: Option<u32>,
    #[serde(default)]
    artists: Vec<RawSpotifyArtist>,
    album: Option<RawSpotifyAlbum>,
    external_ids: Option<RawSpotifyExternalIds>,
    external_urls: Option<RawSpotifyExternalUrls>,
}

pub async fn get_spotify_token(
    http: &reqwest::Client,
    redis: &mut ConnectionManager,
    client_id: &str,
    client_secret: &str,
) -> Result<String, (StatusCode, String)> {
    if let Ok(Some(cached)) = redis.get::<_, Option<String>>(SPOTIFY_TOKEN_KEY).await {
        if !cached.trim().is_empty() {
            return Ok(cached);
        }
    }

    let basic = STANDARD.encode(format!("{}:{}", client_id, client_secret));
    let resp = http
        .post("https://accounts.spotify.com/api/token")
        .header("Authorization", format!("Basic {}", basic));
        let resp = http
            .post("https://accounts.spotify.com/api/token")
            .header("Authorization", format!("Basic {}", basic))
            .header("Content-Type", "application/x-www-form-urlencoded")
            .body("grant_type=client_credentials")
            .send()
            .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error solicitando token a Spotify: {e}"),
            )
        })?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::BAD_GATEWAY,
            format!("Spotify token error ({status}): {body}"),
        ));
    }

    let token_data: SpotifyTokenResponse = resp.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta de token inválida de Spotify: {e}"),
        )
    })?;

    let ttl = token_data.expires_in.saturating_sub(60).max(10);
    let _: () = redis
        .set_ex(SPOTIFY_TOKEN_KEY, &token_data.access_token, ttl)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error guardando token de Spotify en Redis: {e}"),
            )
        })?;

    Ok(token_data.access_token)
}

pub async fn fetch_spotify_track(
    http: &reqwest::Client,
    token: &str,
    external_id: &str,
) -> Result<NormalizedSpotifyTrack, (StatusCode, String)> {
    let url = format!("https://api.spotify.com/v1/tracks/{}", external_id);
    let resp = http
        .get(&url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error consultando pista en Spotify: {e}"),
            )
        })?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err((
            StatusCode::BAD_GATEWAY,
            format!("Spotify track error ({status}): {body}"),
        ));
    }

    let raw: RawSpotifyTrack = resp.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("JSON de pista de Spotify inválido: {e}"),
        )
    })?;

    let artists: Vec<String> = raw.artists.into_iter().map(|a| a.name).collect();
    let (album_title, cover_url) = match raw.album {
        Some(alb) => {
            let cover = alb.images.into_iter().next().map(|img| img.url);
            (Some(alb.name), cover)
        }
        None => (None, None),
    };

    Ok(NormalizedSpotifyTrack {
        provider: "spotify".to_string(),
        external_id: raw.id,
        title: raw.name,
        artists,
        album_title,
        cover_url,
        external_url: raw.external_urls.and_then(|u| u.spotify),
        isrc: raw.external_ids.and_then(|i| i.isrc),
        duration_ms: raw.duration_ms,
        popularity: raw.popularity,
    })
}