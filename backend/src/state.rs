use crate::config::Config;
use crate::features::dm::hub::DmHub;
use crate::features::music_rooms::RoomHub;
use redis::aio::ConnectionManager;
use sea_orm::DatabaseConnection;
use std::sync::Arc;

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<Config>,
    pub db: DatabaseConnection,
    pub redis: ConnectionManager,
    pub ws_hub: RoomHub,
    pub dm_hub: DmHub,
    pub http: reqwest::Client,
    pub ai_service_url: String,
}

impl AppState {
    pub fn new(
        config: Config,
        db: DatabaseConnection,
        redis: ConnectionManager,
        ws_hub: RoomHub,
    ) -> Self {
        let ai_service_url = config.ai_service_url.clone();

        Self {
            config: Arc::new(config),
            db,
            redis,
            ws_hub,
            dm_hub: DmHub::new(),
            http: reqwest::Client::new(),
            ai_service_url,
        }
    }
}
