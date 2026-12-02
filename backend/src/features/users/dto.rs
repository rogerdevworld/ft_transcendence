use serde::{Deserialize, Serialize};

use crate::features::catalog::dto::{ImageObject, UserRole};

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
    pub creator_type: Option<String>,
    pub allow_direct_messages: Option<bool>,
    pub public_slug: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ArtistApplicationDto {
    pub message: String,
    pub creator_type: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ModerateArtistApplicationDto {
    pub decision: String,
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
    pub creator_type: String,
    pub allow_direct_messages: bool,
    pub public_slug: Option<String>,
    pub artist_slug: Option<String>,
    pub followers_total: u64,
    pub uri: String,
}

#[derive(Debug, Serialize)]
pub struct UserPublicProfileResponse {
    pub id: i32,
    pub display_name: String,
    pub role: UserRole,
    pub country: Option<String>,
    pub images: Vec<ImageObject>,
    pub public_slug: Option<String>,
    pub artist_slug: Option<String>,
    pub allow_direct_messages: bool,
    pub followers_total: u64,
}

#[derive(Debug, Serialize)]
pub struct ArtistApplicationResponse {
    pub id: i32,
    pub display_name: String,
    pub email: String,
    pub creator_type: String,
    pub message: Option<String>,
    pub created_at: String,
}
