use std::collections::BTreeMap;

use axum::Json;
use chrono::{Datelike, Months, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, EntityTrait, FromQueryResult, JoinType, PaginatorTrait,
    QueryFilter, QueryOrder, QuerySelect, RelationTrait,
    sea_query::{Expr, Func, SimpleExpr},
};
use serde::Serialize;

use crate::{
    entities::{
        activity_event::{self, Entity as ActivityEvent},
        music_room::Entity as MusicRoom,
        ticket::{self, Entity as Ticket},
        track::{self, Entity as Track},
        track_comment::{self, Entity as TrackComment},
        track_like::{self, Entity as TrackLike},
        user::{Column as UserColumn, Entity as User},
    },
    error::AppError,
    features::catalog::{authz::CurrentUser, dto::UserRole},
    state::AppState,
};

#[derive(Debug, Default, Serialize)]
pub struct MonthlyActivity {
    pub month: String,
    pub new_users: u64,
    pub new_artists: u64,
    pub music_content: u64,
    pub video_content: u64,
    pub podcast_content: u64,
    pub audiobook_content: u64,
    pub plays: u64,
    pub views: u64,
    pub live_joins: u64,
    pub external_api_calls: u64,
    pub new_tickets: u64,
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
pub struct LiveRoom {
    pub id: i32,
    pub title: String,
    pub users_now: usize,
}

#[derive(Debug, Serialize)]
pub struct AdminAnalyticsResponse {
    pub total_users: u64,
    pub total_artists: u64,
    pub total_tracks: u64,
    pub total_music_tracks: u64,
    pub total_videos: u64,
    pub total_podcasts: u64,
    pub total_audiobooks: u64,
    pub total_rooms: u64,
    pub live_users_now: usize,
    pub live_rooms_now: usize,
    pub live_rooms: Vec<LiveRoom>,
    pub total_plays: u64,
    pub total_views: u64,
    pub external_api_calls: u64,
    pub monthly_activity: Vec<MonthlyActivity>,
    pub top_tracks: Vec<TrackPlays>,
    pub top_artists: Vec<ArtistPlays>,
    pub top_listeners: Vec<ListenerPlays>,
    pub external_api_usage: Vec<ExternalApiUsage>,
}

#[derive(Debug, Default, Serialize)]
pub struct CreatorMonthlyActivity {
    pub month: String,
    pub views: u64,
    pub plays: u64,
    pub likes: u64,
    pub comments: u64,
}

#[derive(Debug, Serialize)]
pub struct CreatorTrackAnalytics {
    pub track_id: i32,
    pub title: String,
    pub media_kind: String,
    pub views: u64,
    pub plays: u64,
    pub likes: u64,
    pub comments: u64,
}

#[derive(Debug, Serialize)]
pub struct CreatorAnalyticsResponse {
    pub total_views: u64,
    pub total_plays: u64,
    pub total_likes: u64,
    pub total_comments: u64,
    pub monthly_activity: Vec<CreatorMonthlyActivity>,
    pub tracks: Vec<CreatorTrackAnalytics>,
}

#[derive(Debug, FromQueryResult)]
struct MonthlyEventCount {
    month: String,
    event_type: String,
    count: i64,
}

#[derive(Debug, FromQueryResult)]
struct MonthlyUserCount {
    month: String,
    role: String,
    count: i64,
}

#[derive(Debug, FromQueryResult)]
struct MonthlyTrackCount {
    month: String,
    media_kind: String,
    count: i64,
}

#[derive(Debug, FromQueryResult)]
struct MonthlyTicketCount {
    month: String,
    count: i64,
}

#[derive(Debug, FromQueryResult)]
struct TrackPlayRow {
    track_id: i32,
    title: String,
    artist: String,
    plays: i64,
}

#[derive(Debug, FromQueryResult)]
struct ArtistPlayRow {
    artist: String,
    plays: i64,
}

#[derive(Debug, FromQueryResult)]
struct ListenerPlayRow {
    user_id: i32,
    display_name: String,
    plays: i64,
}

#[derive(Debug, FromQueryResult)]
struct ExternalApiUsageRow {
    provider: Option<String>,
    action: Option<String>,
    calls: i64,
}

fn month_expression(column: SimpleExpr) -> sea_orm::sea_query::FunctionCall {
    Func::cust("DATE_FORMAT")
        .arg(column)
        .arg(Expr::val("%Y-%m"))
}

fn monthly_entry(
    monthly: &mut BTreeMap<String, MonthlyActivity>,
    month: String,
) -> &mut MonthlyActivity {
    monthly
        .entry(month.clone())
        .or_insert_with(|| MonthlyActivity {
            month,
            ..Default::default()
        })
}

fn count_to_u64(count: i64) -> Result<u64, AppError> {
    u64::try_from(count).map_err(|error| {
        AppError::Internal(format!(
            "La base de datos devolvió un contador negativo: {error}"
        ))
    })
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
            sea_orm::Condition::any()
                .add(UserColumn::Role.eq("ARTIST"))
                .add(UserColumn::Role.eq("artist")),
        )
        .count(&state.db)
        .await?;
    let total_tracks = Track::find().count(&state.db).await?;
    let total_music_tracks = Track::find()
        .filter(track::Column::MediaKind.eq("AUDIO"))
        .count(&state.db)
        .await?;
    let total_videos = Track::find()
        .filter(track::Column::MediaKind.eq("VIDEO"))
        .count(&state.db)
        .await?;
    let total_podcasts = Track::find()
        .filter(track::Column::MediaKind.eq("PODCAST"))
        .count(&state.db)
        .await?;
    let total_audiobooks = Track::find()
        .filter(track::Column::MediaKind.eq("AUDIOBOOK"))
        .count(&state.db)
        .await?;
    let rooms = MusicRoom::find().all(&state.db).await?;
    let live_rooms = rooms
        .into_iter()
        .map(|room| LiveRoom {
            id: room.id,
            title: room.title,
            users_now: state.ws_hub.room_user_count(room.id as i64),
        })
        .filter(|room| room.users_now > 0)
        .collect::<Vec<_>>();
    let total_rooms = MusicRoom::find().count(&state.db).await?;
    let live_users_now = state.ws_hub.active_user_count();
    let live_rooms_now = live_rooms.len();
    let total_plays = ActivityEvent::find()
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .count(&state.db)
        .await?;
    let total_views = ActivityEvent::find()
        .filter(activity_event::Column::EventType.eq("VIEW"))
        .count(&state.db)
        .await?;
    let external_api_calls = ActivityEvent::find()
        .filter(activity_event::Column::EventType.eq("EXTERNAL_API"))
        .count(&state.db)
        .await?;

    let current_month = Utc::now().with_day(1).expect("día 1 siempre válido");
    let since = current_month - Months::new(11);
    let since_with_timezone = since.fixed_offset();
    let event_month_expression = month_expression(Expr::col(activity_event::Column::CreatedAt));
    let user_month_expression = month_expression(Expr::col(UserColumn::CreatedAt));
    let track_month_expression = month_expression(Expr::col(track::Column::CreatedAt));
    let ticket_month_expression = month_expression(Expr::col(ticket::Column::CreatedAt));

    let event_months = ActivityEvent::find()
        .select_only()
        .expr_as(event_month_expression.clone(), "month")
        .column(activity_event::Column::EventType)
        .expr_as(Func::count(Expr::col(activity_event::Column::Id)), "count")
        .filter(activity_event::Column::CreatedAt.gte(since))
        .group_by(event_month_expression.clone())
        .group_by(activity_event::Column::EventType)
        .into_model::<MonthlyEventCount>()
        .all(&state.db)
        .await?;
    let user_months = User::find()
        .select_only()
        .expr_as(user_month_expression.clone(), "month")
        .column(UserColumn::Role)
        .expr_as(Func::count(Expr::col(UserColumn::Id)), "count")
        .filter(UserColumn::CreatedAt.gte(since_with_timezone))
        .group_by(user_month_expression)
        .group_by(UserColumn::Role)
        .into_model::<MonthlyUserCount>()
        .all(&state.db)
        .await?;
    let track_months = Track::find()
        .select_only()
        .expr_as(track_month_expression.clone(), "month")
        .column(track::Column::MediaKind)
        .expr_as(Func::count(Expr::col(track::Column::Id)), "count")
        .filter(track::Column::CreatedAt.gte(since))
        .group_by(track_month_expression)
        .group_by(track::Column::MediaKind)
        .into_model::<MonthlyTrackCount>()
        .all(&state.db)
        .await?;
    let ticket_months = Ticket::find()
        .select_only()
        .expr_as(ticket_month_expression.clone(), "month")
        .expr_as(Func::count(Expr::col(ticket::Column::Id)), "count")
        .filter(ticket::Column::CreatedAt.gte(since))
        .group_by(ticket_month_expression)
        .into_model::<MonthlyTicketCount>()
        .all(&state.db)
        .await?;

    let mut monthly = BTreeMap::<String, MonthlyActivity>::new();
    for months_ago in (0..12).rev() {
        let month = (current_month - Months::new(months_ago))
            .format("%Y-%m")
            .to_string();
        monthly_entry(&mut monthly, month);
    }

    for row in event_months {
        let values = monthly_entry(&mut monthly, row.month);
        let count = count_to_u64(row.count)?;
        match row.event_type.as_str() {
            "PLAY" => values.plays = count,
            "VIEW" => values.views = count,
            "LIVE_JOIN" => values.live_joins = count,
            "EXTERNAL_API" => values.external_api_calls = count,
            _ => {}
        }
    }
    for row in user_months {
        let values = monthly_entry(&mut monthly, row.month);
        let count = count_to_u64(row.count)?;
        values.new_users = values.new_users.saturating_add(count);
        if row.role.eq_ignore_ascii_case("ARTIST") {
            values.new_artists = values.new_artists.saturating_add(count);
        }
    }
    for row in track_months {
        let values = monthly_entry(&mut monthly, row.month);
        let count = count_to_u64(row.count)?;
        match row.media_kind.to_ascii_uppercase().as_str() {
            "AUDIO" => values.music_content = count,
            "VIDEO" => values.video_content = count,
            "PODCAST" => values.podcast_content = count,
            "AUDIOBOOK" => values.audiobook_content = count,
            _ => {}
        }
    }
    for row in ticket_months {
        monthly_entry(&mut monthly, row.month).new_tickets = count_to_u64(row.count)?;
    }

    let top_tracks = ActivityEvent::find()
        .select_only()
        .column_as(track::Column::Id, "track_id")
        .column_as(track::Column::Title, "title")
        .column_as(track::Column::Artist, "artist")
        .expr_as(
            Func::count(Expr::col((ActivityEvent, activity_event::Column::Id))),
            "plays",
        )
        .join(JoinType::InnerJoin, activity_event::Relation::Track.def())
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .group_by(track::Column::Id)
        .group_by(track::Column::Title)
        .group_by(track::Column::Artist)
        .order_by_desc(Expr::cust("plays"))
        .limit(10)
        .into_model::<TrackPlayRow>()
        .all(&state.db)
        .await?
        .into_iter()
        .map(|row| {
            Ok(TrackPlays {
                track_id: row.track_id,
                title: row.title,
                artist: row.artist,
                plays: count_to_u64(row.plays)?,
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    let top_artists = ActivityEvent::find()
        .select_only()
        .column_as(track::Column::Artist, "artist")
        .expr_as(
            Func::count(Expr::col((ActivityEvent, activity_event::Column::Id))),
            "plays",
        )
        .join(JoinType::InnerJoin, activity_event::Relation::Track.def())
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .group_by(track::Column::Artist)
        .order_by_desc(Expr::cust("plays"))
        .limit(10)
        .into_model::<ArtistPlayRow>()
        .all(&state.db)
        .await?
        .into_iter()
        .map(|row| {
            Ok(ArtistPlays {
                artist: row.artist,
                plays: count_to_u64(row.plays)?,
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    let top_listeners = ActivityEvent::find()
        .select_only()
        .column_as(UserColumn::Id, "user_id")
        .column_as(UserColumn::DisplayName, "display_name")
        .expr_as(
            Func::count(Expr::col((ActivityEvent, activity_event::Column::Id))),
            "plays",
        )
        .join(JoinType::InnerJoin, activity_event::Relation::User.def())
        .filter(activity_event::Column::EventType.eq("PLAY"))
        .group_by(UserColumn::Id)
        .group_by(UserColumn::DisplayName)
        .order_by_desc(Expr::cust("plays"))
        .limit(10)
        .into_model::<ListenerPlayRow>()
        .all(&state.db)
        .await?
        .into_iter()
        .map(|row| {
            Ok(ListenerPlays {
                user_id: row.user_id,
                display_name: row.display_name,
                plays: count_to_u64(row.plays)?,
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    let external_api_usage = ActivityEvent::find()
        .select_only()
        .column_as(activity_event::Column::Provider, "provider")
        .column_as(activity_event::Column::Action, "action")
        .expr_as(Func::count(Expr::col(activity_event::Column::Id)), "calls")
        .filter(activity_event::Column::EventType.eq("EXTERNAL_API"))
        .group_by(activity_event::Column::Provider)
        .group_by(activity_event::Column::Action)
        .order_by_desc(Expr::cust("calls"))
        .into_model::<ExternalApiUsageRow>()
        .all(&state.db)
        .await?
        .into_iter()
        .map(|row| {
            Ok(ExternalApiUsage {
                provider: row.provider.unwrap_or_else(|| "UNKNOWN".to_string()),
                action: row.action.unwrap_or_else(|| "UNKNOWN".to_string()),
                calls: count_to_u64(row.calls)?,
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    Ok(Json(AdminAnalyticsResponse {
        total_users,
        total_artists,
        total_tracks,
        total_music_tracks,
        total_videos,
        total_podcasts,
        total_audiobooks,
        total_rooms,
        live_users_now,
        live_rooms_now,
        live_rooms,
        total_plays,
        total_views,
        external_api_calls,
        monthly_activity: monthly.into_values().collect(),
        top_tracks,
        top_artists,
        top_listeners,
        external_api_usage,
    }))
}

#[derive(Default)]
struct EngagementTotals {
    views: u64,
    plays: u64,
    likes: u64,
    comments: u64,
}

fn month_key(date: chrono::DateTime<Utc>) -> String {
    date.format("%Y-%m").to_string()
}

pub async fn creator_analytics(
    user: CurrentUser,
    axum::extract::State(state): axum::extract::State<AppState>,
) -> Result<Json<CreatorAnalyticsResponse>, AppError> {
    let tracks = Track::find()
        .filter(track::Column::OwnerId.eq(user.id))
        .filter(track::Column::Status.eq("PUBLISHED"))
        .order_by_desc(track::Column::CreatedAt)
        .all(&state.db)
        .await?;
    let track_ids = tracks.iter().map(|item| item.id).collect::<Vec<_>>();
    let mut totals = BTreeMap::<i32, EngagementTotals>::new();
    let mut monthly = BTreeMap::<String, CreatorMonthlyActivity>::new();
    let current_month = Utc::now().with_day(1).expect("día 1 siempre válido");
    for offset in (0..12).rev() {
        let date = current_month.checked_sub_months(Months::new(offset)).unwrap_or(current_month);
        let month = date.format("%Y-%m").to_string();
        monthly.insert(month.clone(), CreatorMonthlyActivity { month, ..Default::default() });
    }
    if !track_ids.is_empty() {
        let events = ActivityEvent::find()
            .filter(activity_event::Column::TrackId.is_in(track_ids.iter().copied()))
            .all(&state.db)
            .await?;
        for event in events {
            let Some(track_id) = event.track_id else { continue };
            let track_totals = totals.entry(track_id).or_default();
            let month = month_key(event.created_at);
            if let Some(bucket) = monthly.get_mut(&month) {
                match event.event_type.as_str() {
                    "VIEW" => { track_totals.views += 1; bucket.views += 1; }
                    "PLAY" => { track_totals.plays += 1; bucket.plays += 1; }
                    _ => {}
                }
            } else {
                match event.event_type.as_str() {
                    "VIEW" => track_totals.views += 1,
                    "PLAY" => track_totals.plays += 1,
                    _ => {}
                }
            }
        }

        let likes = TrackLike::find()
            .filter(track_like::Column::TrackId.is_in(track_ids.iter().copied()))
            .all(&state.db)
            .await?;
        for like in likes {
            totals.entry(like.track_id).or_default().likes += 1;
            if let Some(bucket) = monthly.get_mut(&month_key(like.created_at)) { bucket.likes += 1; }
        }

        let comments = TrackComment::find()
            .filter(track_comment::Column::TrackId.is_in(track_ids.iter().copied()))
            .all(&state.db)
            .await?;
        for comment in comments {
            totals.entry(comment.track_id).or_default().comments += 1;
            if let Some(bucket) = monthly.get_mut(&month_key(comment.created_at)) { bucket.comments += 1; }
        }
    }

    let mut response_tracks = tracks.into_iter().map(|item| {
        let counts = totals.remove(&item.id).unwrap_or_default();
        CreatorTrackAnalytics {
            track_id: item.id,
            title: item.title,
            media_kind: item.media_kind,
            views: counts.views,
            plays: counts.plays,
            likes: counts.likes,
            comments: counts.comments,
        }
    }).collect::<Vec<_>>();
    response_tracks.sort_by(|left, right| (right.views + right.plays + right.likes + right.comments).cmp(&(left.views + left.plays + left.likes + left.comments)));
    let total_views = response_tracks.iter().map(|item| item.views).sum();
    let total_plays = response_tracks.iter().map(|item| item.plays).sum();
    let total_likes = response_tracks.iter().map(|item| item.likes).sum();
    let total_comments = response_tracks.iter().map(|item| item.comments).sum();

    Ok(Json(CreatorAnalyticsResponse {
        total_views,
        total_plays,
        total_likes,
        total_comments,
        monthly_activity: monthly.into_values().collect(),
        tracks: response_tracks,
    }))
}

#[cfg(test)]
mod tests {
    use super::count_to_u64;

    #[test]
    fn aggregate_counts_are_converted_from_database_signed_bigints() {
        assert_eq!(count_to_u64(42).expect("positive count"), 42);
        assert!(count_to_u64(-1).is_err());
    }
}
