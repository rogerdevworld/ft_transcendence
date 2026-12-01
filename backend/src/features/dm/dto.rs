use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
pub struct SendDmDto {
    pub sender_id: i32,
    pub body: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct DirectMessageResponse {
    pub id: i32,
    pub sender_id: i32,
    pub receiver_id: i32,
    pub body: String,
    pub read_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct WsClientEvent {
    #[serde(rename = "type")]
    pub event_type: String, // "dm:send"
    pub receiver_id: Option<i32>,
    pub body: Option<String>,
}
