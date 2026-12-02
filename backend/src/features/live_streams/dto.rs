use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CreateLiveStreamDto {
    pub title: String,
    pub description: Option<String>,
    pub playback_url: Option<String>,
    pub scheduled_at: Option<DateTime<Utc>>,
    pub is_ppv: Option<bool>,
    pub price_cents: Option<i32>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateLiveStreamDto {
    pub title: Option<String>,
    pub description: Option<String>,
    pub playback_url: Option<String>,
    pub scheduled_at: Option<DateTime<Utc>>,
    pub is_ppv: Option<bool>,
    pub price_cents: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct LiveStreamResponse {
    pub id: i32,
    pub owner_id: i32,
    pub title: String,
    pub description: Option<String>,
    pub playback_url: Option<String>,
    pub status: String,
    pub scheduled_at: Option<String>,
    pub started_at: Option<String>,
    pub ended_at: Option<String>,
    pub is_ppv: bool,
    pub price_cents: Option<i32>,
}
