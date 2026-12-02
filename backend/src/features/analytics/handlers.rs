use axum::Json;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, ConnectionTrait, DatabaseBackend, EntityTrait,
    PaginatorTrait, QueryFilter, Statement,
};
use serde::Serialize;

use crate::{
    entities::{
        activity_event::{self, Entity as ActivityEvent},
        music_room::Entity as MusicRoom,
        track::Entity as Track,
        user::{Column as UserColumn, Entity as User},
    },
    error::AppError,
    features::catalog::{authz::CurrentUser, dto::UserRole},
    state::AppState,
};

#[derive(Debug, Serialize)]
pub struct MonthlyActivity {
    pub month: String,
    pub plays: u64,
    pub external_api_calls: u64,
}

#[derive(Debug, Serialize)]
pub struct TrackPlays {
    pub track_id: i32,
    pub title: String,
    pub artist: String,
    pub plays: u64,
}

#[derive(Debug, Serialize)]
pub struct ArtistPlays {
    pub artist: String,
    pub plays: u64,
}

#[derive(Debug, Serialize)]
pub struct ListenerPlays {
    pub user_id: i32,
    pub display_name: String,
    pub plays: u64,
}

#[derive(Debug, Serialize)]
pub struct ExternalApiUsage {
    pub provider: String,
    pub action: String,
    pub calls: u64,
}

#[derive(Debug, Serialize)]
pub struct AdminAnalyticsResponse {
    pub total_users: u64,
    pub total_artists: u64,
    pub total_tracks: u64,
    pub total_rooms: u64,
    pub total_plays: u64,
    pub external_api_calls: u64,
    pub monthly_activity: Vec<MonthlyActivity>,
    pub top_tracks: Vec<TrackPlays>,
    pub top_artists: Vec<ArtistPlays>,
    pub top_listeners: Vec<ListenerPlays>,
    pub external_api_usage: Vec<ExternalApiUsage>,
}

pub async fn record_activity(
    db: &sea_orm::DatabaseConnection,
    event_type: &str,
    provider: Option<&str>,
    action: Option<&str>,
    user_id: Option<i32>,
    track_id: Option<i32>,
) -> Result<(), sea_orm::DbErr> {
    let event = activity_event::ActiveModel {
        event_type: sea_orm::Set(event_type.to_string()),
        provider: sea_orm::Set(provider.map(str::to_string)),
        action: sea_orm::Set(action.map(str::to_string)),
        user_id: sea_orm::Set(user_id),
        track_id: sea_orm::Set(track_id),
        ..Default::default()
    };
    event.insert(db).await?;
    Ok(())
}

fn admin_only(user: &CurrentUser) -> Result<(), AppError> {
    if user.role == UserRole::Admin {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Se requiere rol ADMIN para consultar analíticas".to_string(),
        ))
    }
}

pub async fn admin_analytics(
    user: CurrentUser,
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<Json<AdminAnalyticsResponse>, AppError> {
    admin_only(&user)?;

    let total_users = User::find().count(&state.db).await?;
    let total_artists = User::find()
        .filter(
            Condition::any()
                .add(UserColumn::Role.eq("ARTIST"))
                .add(UserColumn::Role.eq("artist")),
        )
        .count(&state.db)
        .await?;
    let total_tracks = Track::find().count(&state.db).await?;
    let total_rooms = MusicRoom::find().count(&state.db).await?;
    let total_plays = ActivityEvent::find()
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .count(&state.db)
        .await?;
    let external_api_calls = ActivityEvent::find()
        .filter(activity_event::Column::EventType.eq("EXTERNAL_API"))
        .count(&state.db)
        .await?;

    let monthly_rows = state
        .db
        .query_all_raw(Statement::from_string(
            DatabaseBackend::MySql,
            "SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, \
             SUM(CASE WHEN event_type = 'PLAY' THEN 1 ELSE 0 END) AS plays, \
             SUM(CASE WHEN event_type = 'EXTERNAL_API' THEN 1 ELSE 0 END) AS external_api_calls \
             FROM activity_events \
             WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 11 MONTH) \
             GROUP BY DATE_FORMAT(created_at, '%Y-%m') ORDER BY month",
        ))
        .await?;
    let monthly_activity = monthly_rows
        .into_iter()
        .map(|row| {
            Ok(MonthlyActivity {
                month: row.try_get("", "month")?,
                plays: row.try_get("", "plays")?,
                external_api_calls: row.try_get("", "external_api_calls")?,
            })
        })
        .collect::<Result<Vec<_>, sea_orm::DbErr>>()?;

    let track_rows = state
        .db
        .query_all_raw(Statement::from_string(
            DatabaseBackend::MySql,
            "SELECT t.id AS track_id, t.title, t.artist, COUNT(*) AS plays \
             FROM activity_events e JOIN tracks t ON t.id = e.track_id \
             WHERE e.event_type = 'PLAY' GROUP BY t.id, t.title, t.artist \
             ORDER BY plays DESC LIMIT 10",
        ))
        .await?;
    let top_tracks = track_rows
        .into_iter()
        .map(|row| {
            Ok(TrackPlays {
                track_id: row.try_get("", "track_id")?,
                title: row.try_get("", "title")?,
                artist: row.try_get("", "artist")?,
                plays: row.try_get("", "plays")?,
            })
        })
        .collect::<Result<Vec<_>, sea_orm::DbErr>>()?;

    let artist_rows = state
        .db
        .query_all_raw(Statement::from_string(
            DatabaseBackend::MySql,
            "SELECT t.artist, COUNT(*) AS plays \
             FROM activity_events e JOIN tracks t ON t.id = e.track_id \
             WHERE e.event_type = 'PLAY' GROUP BY t.artist \
             ORDER BY plays DESC LIMIT 10",
        ))
        .await?;
    let top_artists = artist_rows
        .into_iter()
        .map(|row| {
            Ok(ArtistPlays {
                artist: row.try_get("", "artist")?,
                plays: row.try_get("", "plays")?,
            })
        })
        .collect::<Result<Vec<_>, sea_orm::DbErr>>()?;

    let listener_rows = state
        .db
        .query_all_raw(Statement::from_string(
            DatabaseBackend::MySql,
            "SELECT u.id AS user_id, u.display_name, COUNT(*) AS plays \
             FROM activity_events e JOIN users u ON u.id = e.user_id \
             WHERE e.event_type = 'PLAY' GROUP BY u.id, u.display_name \
             ORDER BY plays DESC LIMIT 10",
        ))
        .await?;
    let top_listeners = listener_rows
        .into_iter()
        .map(|row| {
            Ok(ListenerPlays {
                user_id: row.try_get("", "user_id")?,
                display_name: row.try_get("", "display_name")?,
                plays: row.try_get("", "plays")?,
            })
        })
        .collect::<Result<Vec<_>, sea_orm::DbErr>>()?;

    let provider_rows = state
        .db
        .query_all_raw(Statement::from_string(
            DatabaseBackend::MySql,
            "SELECT provider, action, COUNT(*) AS calls FROM activity_events \
             WHERE event_type = 'EXTERNAL_API' \
             GROUP BY provider, action ORDER BY calls DESC",
        ))
        .await?;
    let external_api_usage = provider_rows
        .into_iter()
        .map(|row| {
            Ok(ExternalApiUsage {
                provider: row.try_get("", "provider")?,
                action: row.try_get("", "action")?,
                calls: row.try_get("", "calls")?,
            })
        })
        .collect::<Result<Vec<_>, sea_orm::DbErr>>()?;

    Ok(Json(AdminAnalyticsResponse {
        total_users,
        total_artists,
        total_tracks,
        total_rooms,
        total_plays,
        external_api_calls,
        monthly_activity,
        top_tracks,
        top_artists,
        top_listeners,
        external_api_usage,
    }))
}
