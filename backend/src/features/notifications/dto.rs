use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct NotificationResponse {
    pub id: i32,
    pub kind: String,
    pub title: String,
    pub body: String,
    pub resource_type: Option<String>,
    pub resource_id: Option<i32>,
    pub read_at: Option<String>,
    pub created_at: String,
}
