use std::env;

#[derive(Debug, Clone)]
pub struct Config {
    pub host: String,
    pub port: u16,
    pub app_env: String,
    pub database_url: String,
    pub redis_url: String,
    pub ai_service_url: String,
    pub spotify_client_id: String,
    pub spotify_client_secret: String,
    pub google_client_id: String,
    pub google_client_secret: String,
    pub google_redirect_uri: String,
    pub ft_client_id: String,
    pub ft_client_secret: String,
    pub ft_redirect_uri: String,
}

impl Config {
    pub fn from_env() -> Result<Self, String> {
        let _ = dotenvy::from_filename("../.env.example").or_else(|_| dotenvy::dotenv());

        let host = env::var("SERVER_HOST").unwrap_or_else(|_| String::from("0.0.0.0"));
        let port_raw = env::var("SERVER_PORT").unwrap_or_else(|_| String::from("3000"));
        let port = port_raw
            .parse::<u16>()
            .map_err(|_| format!("SERVER_PORT inválido: '{}'", port_raw))?;

        let app_env = env::var("APP_ENV").unwrap_or_else(|_| String::from("development"));
        let database_url = env::var("DATABASE_URL")
            .map_err(|_| String::from("Not found environment variable: DATABASE_URL"))?;

        let redis_url = env::var("REDIS_URL")
            .map_err(|_| String::from("Not found environment variable: REDIS_URL"))?;

        let ai_service_url = env::var("AI_SERVICE_URL")
            .unwrap_or_else(|_| String::from("http://ai-service:8000"));

        let spotify_client_id = env::var("SPOTIFY_CLIENT_ID")
            .map_err(|_| String::from("Not found environment variable: SPOTIFY_CLIENT_ID"))?;

        let spotify_client_secret = env::var("SPOTIFY_CLIENT_SECRET")
            .map_err(|_| String::from("Not found environment variable: SPOTIFY_CLIENT_SECRET"))?;

        let google_client_id = env::var("GOOGLE_CLIENT_ID").unwrap_or_default();
        let google_client_secret = env::var("GOOGLE_CLIENT_SECRET").unwrap_or_default();
        let google_redirect_uri = env::var("GOOGLE_REDIRECT_URI")
            .unwrap_or_else(|_| String::from("http://localhost:3000/api/auth/google/callback"));

        let ft_client_id = env::var("FT_CLIENT_ID").unwrap_or_default();
        let ft_client_secret = env::var("FT_CLIENT_SECRET").unwrap_or_default();
        let ft_redirect_uri = env::var("FT_REDIRECT_URI")
            .unwrap_or_else(|_| String::from("http://localhost:3000/api/auth/42/callback"));

        tracing::debug!("DATABASE_URL cargada correctamente");

        Ok(Self {
            host,
            port,
            app_env,
            database_url,
            redis_url,
            ai_service_url,
            spotify_client_id,
            spotify_client_secret,
            google_client_id,
            google_client_secret,
            google_redirect_uri,
            ft_client_id,
            ft_client_secret,
            ft_redirect_uri,
        })
    }

    pub fn bind_addr(&self) -> String {
        format!("{}:{}", self.host, self.port)
    }
}