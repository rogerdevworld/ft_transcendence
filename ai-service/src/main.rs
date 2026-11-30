mod dto;
mod handlers;
mod rag;
mod routers;
mod state;
mod audio;

use routers::create_router;
use state::AppState;
use std::{env, net::SocketAddr};
use tracing::info;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(env::var("RUST_LOG").unwrap_or_else(|_| "info".to_string()))
        .init();

    let state = AppState::from_env().await?;
    let app = create_router(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8000));
    info!("AI service escuchando en http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}