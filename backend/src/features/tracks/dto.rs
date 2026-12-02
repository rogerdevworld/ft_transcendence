use serde::{Deserialize, Serialize};

use crate::features::catalog::dto::{
    ImageObject, MediaAssetDto, MediaKind, PublishStatus, SourceKind,
};

#[derive(Debug, Deserialize)]
pub struct CreateTrackDto {
    pub title: String,
    pub artist: String,
    pub album_id: Option<i32>,
    pub media_kind: Option<String>,
    pub source_kind: Option<String>,
    pub status: Option<PublishStatus>,
    pub owner_id: Option<i32>,
    pub external_source: Option<String>,
    pub external_id: Option<String>,
    pub duration_secs: Option<i32>,
    pub is_ad: Option<bool>,
    pub is_ppv: Option<bool>,
    pub price_cents: Option<i32>,
    pub images: Option<Vec<ImageObject>>,
    pub lyrics: Option<Vec<LyricLine>>,
    pub file_path: Option<String>,
    pub mime_type: Option<String>,
    pub chunk_size: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct TrackResponse {
    pub id: i32,
    pub title: String,
    pub artist: String,
    pub album_id: Option<i32>,
    pub media_kind: MediaKind,
    pub source_kind: SourceKind,
    pub status: PublishStatus,
    pub owner_id: Option<i32>,
    pub external_source: Option<String>,
    pub external_id: Option<String>,
    pub duration_secs: i32,
    pub is_ad: bool,
    pub is_ppv: bool,
    pub price_cents: Option<i32>,
    pub images: Vec<ImageObject>,
    pub lyrics: Vec<LyricLine>,
    pub asset: Option<MediaAssetDto>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTrackDto {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album_id: Option<i32>,
    pub media_kind: Option<MediaKind>,
    pub status: Option<PublishStatus>,
    pub duration_secs: Option<i32>,
    pub is_ad: Option<bool>,
    pub is_ppv: Option<bool>,
    pub price_cents: Option<i32>,
    pub images: Option<Vec<ImageObject>>,
    pub lyrics: Option<Vec<LyricLine>>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct LyricLine {
    pub time_ms: u64,
    pub end_ms: Option<u64>,
    pub text: String,
}

#[derive(Debug, Deserialize)]
pub struct EnhanceTrackDto {
    pub media_kind: Option<MediaKind>,
    pub duration_secs: Option<i32>,
    pub images: Option<Vec<ImageObject>>,
    pub lyrics: Option<Vec<LyricLine>>,
    pub file_path: Option<String>,
    pub mime_type: Option<String>,
    pub chunk_size: Option<i32>,
    pub enhancement_note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct EnhanceTrackResponse {
    pub enhanced: bool,
    pub enhancement_note: Option<String>,
    pub track: TrackResponse,
}

#[derive(Debug, Deserialize)]
pub struct ModerateTrackDto {
    /// "APPROVE" | "REJECT" | "UNDER_REVIEW" | "BAN" | "DELETE"
    pub action: String,
    pub reason: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ModerateTrackResponse {
    pub track_id: i32,
    pub previous_status: String,
    pub current_status: String,
    pub deleted: bool,
    pub reason: Option<String>,
    pub admin_id: Option<i32>,
}
