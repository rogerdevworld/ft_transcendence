use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct SpotifyTokenResponse {
    pub access_token: String,
    pub token_type: String,
    pub expires_in: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NormalizedSpotifyTrack {
    pub provider: String,
    pub external_id: String,
    pub title: String,
    pub artists: Vec<String>,
    pub album_title: Option<String>,
    pub cover_url: Option<String>,
    pub external_url: Option<String>,
    pub isrc: Option<String>,
    pub duration_ms: u64,
    pub popularity: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub struct ImportSpotifyTrackRequest {
    pub external_id: String,
    pub album_id: Option<i64>,
    #[serde(default)]
    pub index_in_rag: bool,
}

#[derive(Debug, Serialize)]
pub struct ImportSpotifyTrackResponse {
    pub id: i64,
    pub provider: String,
    pub external_id: String,
    pub imported: bool,
}
