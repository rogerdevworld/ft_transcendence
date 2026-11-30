use redis::aio::ConnectionManager;
use std::env;

#[derive(Clone)]
pub struct AppState {
    pub http: reqwest::Client,
    pub redis: ConnectionManager,
    pub ollama_base_url: String,
    pub chat_model: String,
    pub embed_model: String,
    pub whisper_bin: String,
    pub whisper_model_path: String,
}

impl AppState {
    pub async fn from_env() -> Result<Self, Box<dyn std::error::Error>> {
        let ollama_base_url =
            env::var("OLLAMA_BASE_URL").unwrap_or_else(|_| "http://ollama:11434".to_string());
        let chat_model = env::var("CHAT_MODEL").unwrap_or_else(|_| "qwen3.5:4b".to_string());
        let embed_model =
            env::var("EMBED_MODEL").unwrap_or_else(|_| "nomic-embed-text".to_string());
        let redis_url =
            env::var("REDIS_URL").unwrap_or_else(|_| "redis://redis:6379/0".to_string());
        let whisper_bin =
            env::var("WHISPER_BIN").unwrap_or_else(|_| "/usr/local/bin/whisper-cli".to_string());
        let whisper_model_path = env::var("WHISPER_MODEL_PATH")
            .unwrap_or_else(|_| "/models/ggml-small.bin".to_string());

        let redis_client = redis::Client::open(redis_url)?;
        let redis_conn = ConnectionManager::new(redis_client).await?;

        Ok(Self {
            http: reqwest::Client::new(),
            redis: redis_conn,
            ollama_base_url,
            chat_model,
            embed_model,
            whisper_bin,
            whisper_model_path,
        })
    }
}