use serde::{Deserialize, Serialize};

use crate::features::{
    catalog::dto::{ImageObject, PublishStatus},
    tracks::dto::TrackResponse,
};

#[derive(Debug, Deserialize)]
pub struct CreateAlbumDto {
    pub title: String,
    pub artist: String,
    pub owner_id: Option<i32>,
    pub status: Option<PublishStatus>,
    pub images: Option<Vec<ImageObject>>,
    pub track_ids: Option<Vec<i32>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateAlbumDto {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub status: Option<PublishStatus>,
    pub images: Option<Vec<ImageObject>>,
    pub add_track_ids: Option<Vec<i32>>,
    pub remove_track_ids: Option<Vec<i32>>,
}

#[derive(Debug, Deserialize)]
pub struct ModerateAlbumDto {
    pub status: PublishStatus,
    pub moderation_note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AlbumResponse {
    pub id: i32,
    pub title: String,
    pub artist: String,
    pub owner_id: Option<i32>,
    pub status: PublishStatus,
    pub moderation_note: Option<String>,
    pub images: Vec<ImageObject>,
    pub tracks_count: usize,
    pub tracks: Vec<TrackResponse>,
}
