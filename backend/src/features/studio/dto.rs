use serde::Serialize;

use crate::features::catalog::dto::{ImageObject, MediaKind, PublishStatus, SourceKind};

#[derive(Debug, Serialize)]
pub struct StudioReleaseDto {
    pub id: i32,
    pub title: String,
    pub artist: String,
    pub album_id: Option<i32>,
    pub owner_id: Option<i32>,
    pub media_kind: MediaKind,
    pub source_kind: SourceKind,
    pub status: PublishStatus,
    pub duration_secs: i32,
    pub is_ad: bool,
    pub is_ppv: bool,
    pub price_cents: Option<i32>,
    pub images: Vec<ImageObject>,
}
