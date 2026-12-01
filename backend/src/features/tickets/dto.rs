use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct CreateTicketDto {
    pub user_id: i32,
    pub track_id: Option<i32>,
    pub album_id: Option<i32>,
    pub subject: String,
    pub category: Option<String>,
    pub priority: Option<String>,
    pub initial_message: String,
}

#[derive(Debug, Deserialize)]
pub struct SendTicketMessageDto {
    pub sender_id: Option<i32>,
    pub sender_role: Option<String>, // "USER" | "ADMIN" | "BOT"
    pub body: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTicketStatusDto {
    pub status: String, // "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", etc.
    pub assigned_admin_id: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct TicketMessageResponse {
    pub id: i32,
    pub ticket_id: i32,
    pub sender_id: Option<i32>,
    pub sender_role: String,
    pub body: String,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct TicketResponse {
    pub id: i32,
    pub user_id: i32,
    pub assigned_admin_id: Option<i32>,
    pub track_id: Option<i32>,
    pub album_id: Option<i32>,
    pub subject: String,
    pub category: String,
    pub status: String,
    pub priority: String,
    pub messages: Vec<TicketMessageResponse>,
}
