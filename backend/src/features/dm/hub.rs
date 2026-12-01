use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::{RwLock, broadcast};

#[derive(Clone, Default)]
pub struct DmHub {
    channels: Arc<RwLock<HashMap<i32, broadcast::Sender<String>>>>,
}

impl DmHub {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn subscribe(&self, user_id: i32) -> broadcast::Receiver<String> {
        let mut guard = self.channels.write().await;
        let sender = guard.entry(user_id).or_insert_with(|| {
            let (tx, _rx) = broadcast::channel(128);
            tx
        });
        sender.subscribe()
    }

    pub async fn emit_to_user(&self, user_id: i32, payload_json: String) {
        let guard = self.channels.read().await;
        if let Some(tx) = guard.get(&user_id) {
            let _ = tx.send(payload_json);
        }
    }
}
