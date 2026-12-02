use serde::{Deserialize, Serialize};

use crate::features::{
    catalog::dto::{ImageObject, UserRole},
    tracks::dto::TrackResponse,
};

#[derive(Debug, Deserialize)]
pub struct CreateUserDto {
    pub email: String,
    pub password: String,
    pub display_name: String,
    pub role: Option<UserRole>,
    pub subscription_plan: Option<String>,
    pub country: Option<String>,
    pub images: Option<Vec<ImageObject>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateUserDto {
    pub display_name: Option<String>,
    pub subscription_plan: Option<String>,
    pub country: Option<String>,
    pub images: Option<Vec<ImageObject>>,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ArtistApplicationDto {
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct ModerateArtistApplicationDto {
    pub decision: String,
}

#[derive(Debug, Serialize)]
pub struct ArtistPublicProfileResponse {
    pub id: i32,
    pub display_name: String,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub images: Vec<ImageObject>,
    pub country: Option<String>,
    pub releases: Vec<TrackResponse>,
}

#[derive(Debug, Serialize)]
pub struct ArtistListItemResponse {
    pub id: i32,
    pub display_name: String,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub images: Vec<ImageObject>,
    pub country: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct UserResponse {
    pub id: i32,
    pub email: String,
    pub display_name: String,
    pub role: UserRole,
    pub subscription_plan: String,
    pub country: Option<String>,
    pub images: Vec<ImageObject>,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub artist_application_status: String,
    pub followers_total: u64,
    pub uri: String,
}

#[derive(Debug, Serialize)]
pub struct ArtistApplicationResponse {
    pub id: i32,
    pub display_name: String,
    pub email: String,
    pub message: Option<String>,
    pub created_at: String,
}
