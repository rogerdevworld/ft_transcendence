use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize, Default)]
pub struct EventFilter {
    pub status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateEventDto {
    pub title: String,
    pub description: Option<String>,
    pub event_type: String,
    pub venue: String,
    pub starts_at: DateTime<Utc>,
    pub ends_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct ModerateEventDto {
    pub decision: String,
    pub moderation_note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct EventResponse {
    pub id: i32,
    pub owner_id: i32,
    pub title: String,
    pub description: Option<String>,
    pub event_type: String,
    pub venue: String,
    pub starts_at: String,
    pub ends_at: String,
    pub status: String,
    pub moderation_note: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}
