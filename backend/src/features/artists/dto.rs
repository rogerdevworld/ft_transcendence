use serde::{Deserialize, Serialize};

use crate::{features::catalog::dto::ImageObject, features::tracks::dto::TrackResponse};

#[derive(Debug, Deserialize, Default)]
pub struct ArtistSearchQuery {
    pub q: Option<String>,
    pub creator_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ArtistListItemResponse {
    pub id: i32,
    pub slug: String,
    pub display_name: String,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub images: Vec<ImageObject>,
    pub country: Option<String>,
    pub creator_type: String,
    pub followers_total: u64,
    pub is_verified: bool,
    pub allow_direct_messages: bool,
}

#[derive(Debug, Serialize)]
pub struct ArtistPublicProfileResponse {
    pub id: i32,
    pub slug: String,
    pub display_name: String,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub images: Vec<ImageObject>,
    pub country: Option<String>,
    pub creator_type: String,
    pub followers_total: u64,
    pub is_verified: bool,
    pub allow_direct_messages: bool,
    pub releases: Vec<TrackResponse>,
}
