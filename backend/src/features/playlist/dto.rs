use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CreatePlaylistDto {
    pub title: String,
    pub description: Option<String>,
    pub is_public: Option<bool>,
    pub track_ids: Option<Vec<i32>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdatePlaylistDto {
    pub title: Option<String>,
    pub description: Option<String>,
    pub is_public: Option<bool>,
    pub add_track_ids: Option<Vec<i32>>,
    pub remove_track_ids: Option<Vec<i32>>,
}

#[derive(Debug, Serialize)]
pub struct PlaylistTrackItem {
    pub track_id: i32,
    pub position: i32,
}

#[derive(Debug, Serialize)]
pub struct PlaylistResponse {
    pub id: i32,
    pub user_id: i32,
    pub title: String,
    pub description: Option<String>,
    pub is_public: bool,
    pub tracks: Vec<PlaylistTrackItem>,
}
