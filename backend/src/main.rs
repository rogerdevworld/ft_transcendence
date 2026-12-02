// backend/src/main.rs
mod config;
mod entities;
mod error;
mod features;
mod routes;
mod state;

use crate::features::auth;
use axum::Router;
use migration::Migrator;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Database, DatabaseConnection, EntityTrait, QueryFilter, Set,
};
use sea_orm_migration::prelude::MigratorTrait;
use tokio::net::TcpListener;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{config::Config, state::AppState};

#[tokio::main]
async fn main() {
    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::new(
            std::env::var("RUST_LOG").unwrap_or_else(|_| String::from("info")),
        ))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = match Config::from_env() {
        Ok(cfg) => cfg,
        Err(err) => {
            tracing::error!("Error cargando configuración: {}", err);
            std::process::exit(1);
        }
    };

    // Conectar pool de SeaORM a mariadb
    let db = match Database::connect(&config.database_url).await {
        Ok(conn) => conn,
        Err(err) => {
            tracing::error!("Error conectando a mariadb: {}", err);
            std::process::exit(1);
        }
    };

    // Aplicar migraciones pendientes al arrancar
    if let Err(err) = Migrator::up(&db, None).await {
        tracing::error!("Error aplicando migraciones: {}", err);
        std::process::exit(1);
    }

    if std::env::args().any(|arg| arg == "--seed-demo-data") {
        let password = match std::env::var("DEMO_SEED_PASSWORD") {
            Ok(value) if value.trim().len() >= 12 => value,
            _ => {
                tracing::error!(
                    "Define DEMO_SEED_PASSWORD con al menos 12 caracteres para crear las cuentas demo"
                );
                std::process::exit(1);
            }
        };
        if let Err(err) = seed_demo_data(&db, &password).await {
            tracing::error!("No se pudieron crear los datos demo: {}", err);
            std::process::exit(1);
        }
        tracing::info!("Usuarios y canciones demo creados o ya existentes");
        return;
    }

    let addr = config.bind_addr();
    // let config = Config::from_env().expect("Error cargando configuración");

    let db = Database::connect(&config.database_url)
        .await
        .expect("Error conectando a MariaDB");

    Migrator::up(&db, None)
        .await
        .expect("Error ejecutando migraciones");

    let redis_client =
        redis::Client::open(config.redis_url.as_str()).expect("URL de Redis inválida");

    let redis_conn = redis::aio::ConnectionManager::new(redis_client)
        .await
        .expect("Error conectando a Redis");

    let ws_hub = crate::features::music_rooms::RoomHub::new();

    let state = AppState::new(config, db, redis_conn, ws_hub);

    let api_routes = Router::new()
        .merge(routes::health::router())
        .merge(crate::features::analytics::routes::routes())
        .merge(crate::features::dm::routes::routes())
        .merge(crate::features::users::routes::routes())
        .merge(crate::features::music_rooms::routes::routes())
        .merge(crate::features::media_delivery::routes::routes())
        .merge(crate::features::tracks::routes::routes())
        .merge(crate::features::playlist::routers::routes())
        .merge(crate::features::albums::routes::routes())
        .merge(crate::features::uploads::routes::routes())
        .merge(crate::features::studio::routes::routes())
        .merge(crate::features::admin::routes::routes())
        .merge(crate::features::spotify::routers::routes())
        .merge(crate::features::webrtc_signaling::routes::routes())
        .nest("/ai", crate::features::ia::ai_routes())
        .merge(auth::routes::routes());

    let app = Router::new().nest("/api", api_routes).with_state(state);

    let listener = match TcpListener::bind(&addr).await {
        Ok(l) => l,
        Err(err) => {
            tracing::error!("No se pudo enlazar a {}: {}", addr, err);
            std::process::exit(1);
        }
    };

    tracing::info!("Servidor Music Room escuchando en http://{}", addr);

    if let Err(err) = axum::serve(listener, app).await {
        tracing::error!("Fallo crítico en el servidor: {}", err);
        std::process::exit(1);
    }
}

async fn seed_demo_data(db: &DatabaseConnection, password: &str) -> Result<(), sea_orm::DbErr> {
    use crate::entities::{track, user};

    let demo_users = [
        (
            "demo.listener1@example.com",
            "Demo Listener One",
            "listener",
            "NONE",
        ),
        (
            "demo.listener2@example.com",
            "Demo Listener Two",
            "listener",
            "NONE",
        ),
        (
            "demo.artist@example.com",
            "Demo Artist",
            "artist",
            "APPROVED",
        ),
    ];
    let mut artist_id = None;
    for (email, display_name, role, application_status) in demo_users {
        let existing = user::Entity::find()
            .filter(user::Column::Email.eq(email))
            .one(db)
            .await?;
        let model = if let Some(existing) = existing {
            existing
        } else {
            user::ActiveModel {
                email: Set(email.to_string()),
                password_hash: Set(Some(password.trim().to_string())),
                display_name: Set(display_name.to_string()),
                role: Set(role.to_string()),
                subscription_plan: Set("FREE".to_string()),
                artist_application_status: Set(application_status.to_string()),
                ..Default::default()
            }
            .insert(db)
            .await?
        };
        if role == "artist" {
            artist_id = Some(model.id);
        }
    }

    let artist_id = artist_id
        .ok_or_else(|| sea_orm::DbErr::Custom("No se creó el usuario artista demo".to_string()))?;
    let demo_tracks = [
        ("Afterglow Station", "AUDIO", 214),
        ("Paper Moons", "AUDIO", 189),
        ("Night Bus Stories", "PODCAST", 1320),
        ("Red Horizon Session", "VIDEO", 305),
    ];
    for (title, media_kind, duration_secs) in demo_tracks {
        let existing = track::Entity::find()
            .filter(track::Column::OwnerId.eq(artist_id))
            .filter(track::Column::Title.eq(title))
            .one(db)
            .await?;
        if existing.is_some() {
            continue;
        }
        track::ActiveModel {
            title: Set(title.to_string()),
            artist: Set("Demo Artist".to_string()),
            album_id: Set(None),
            media_kind: Set(media_kind.to_string()),
            source_kind: Set("LOCAL".to_string()),
            status: Set("PUBLISHED".to_string()),
            owner_id: Set(Some(artist_id)),
            external_source: Set(None),
            external_id: Set(None),
            duration_secs: Set(duration_secs),
            is_ad: Set(false),
            images: Set(None),
            lyrics_json: Set(None),
            ..Default::default()
        }
        .insert(db)
        .await?;
    }

    Ok(())
}
