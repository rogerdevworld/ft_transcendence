use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, DatabaseConnection, EntityTrait, QueryFilter, QueryOrder, Set,
};

use crate::{
    entities::{creator_event, user},
    error::AppError,
    features::{
        catalog::{authz::CurrentUser, dto::UserRole},
        events::dto::{CreateEventDto, EventResponse, ModerateEventDto},
        notifications::service::{notify_admins, notify_user},
    },
};

const EVENT_TYPES: &[&str] = &[
    "CONCERT",
    "COMEDY",
    "THEATER",
    "SCREENING",
    "FESTIVAL",
    "MEET_AND_GREET",
    "OTHER",
];

fn to_response(event: creator_event::Model) -> EventResponse {
    EventResponse {
        id: event.id,
        owner_id: event.owner_id,
        title: event.title,
        description: event.description,
        event_type: event.event_type,
        venue: event.venue,
        starts_at: event.starts_at.to_rfc3339(),
        ends_at: event.ends_at.to_rfc3339(),
        status: event.status,
        moderation_note: event.moderation_note,
        created_at: event.created_at.to_rfc3339(),
        updated_at: event.updated_at.to_rfc3339(),
    }
}

fn ensure_admin(user: &CurrentUser) -> Result<(), AppError> {
    if user.role == UserRole::Admin {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Solo ADMIN puede revisar eventos".to_string(),
        ))
    }
}

async fn load_events(
    db: &DatabaseConnection,
    status: Option<String>,
) -> Result<Vec<EventResponse>, AppError> {
    let mut query = creator_event::Entity::find().order_by_asc(creator_event::Column::StartsAt);
    if let Some(status) = status {
        query = query.filter(creator_event::Column::Status.eq(status));
    }
    Ok(query.all(db).await?.into_iter().map(to_response).collect())
}

pub async fn list_public(db: &DatabaseConnection) -> Result<Vec<EventResponse>, AppError> {
    load_events(db, Some("APPROVED".to_string())).await
}

pub async fn list_artist(
    db: &DatabaseConnection,
    artist_id: i32,
) -> Result<Vec<EventResponse>, AppError> {
    let profile = user::Entity::find_by_id(artist_id)
        .one(db)
        .await?
        .filter(|profile| {
            profile.role.eq_ignore_ascii_case("ARTIST")
                && profile.artist_application_status == "APPROVED"
        })
        .ok_or_else(|| AppError::NotFound("Perfil de artista no encontrado".to_string()))?;
    let items = creator_event::Entity::find()
        .filter(creator_event::Column::OwnerId.eq(profile.id))
        .filter(creator_event::Column::Status.eq("APPROVED"))
        .order_by_asc(creator_event::Column::StartsAt)
        .all(db)
        .await?
        .into_iter()
        .map(to_response)
        .collect();
    Ok(items)
}

pub async fn list_mine(
    db: &DatabaseConnection,
    user_id: i32,
) -> Result<Vec<EventResponse>, AppError> {
    Ok(creator_event::Entity::find()
        .filter(creator_event::Column::OwnerId.eq(user_id))
        .order_by_asc(creator_event::Column::StartsAt)
        .all(db)
        .await?
        .into_iter()
        .map(to_response)
        .collect())
}

pub async fn list_admin(
    db: &DatabaseConnection,
    current_user: &CurrentUser,
    status: Option<String>,
) -> Result<Vec<EventResponse>, AppError> {
    ensure_admin(current_user)?;
    load_events(db, status).await
}

pub async fn create(
    db: &DatabaseConnection,
    current_user: &CurrentUser,
    payload: CreateEventDto,
) -> Result<EventResponse, AppError> {
    let owner = user::Entity::find_by_id(current_user.id)
        .one(db)
        .await?
        .ok_or_else(|| AppError::NotFound("Usuario autenticado no encontrado".to_string()))?;
    let is_admin = current_user.role == UserRole::Admin;
    let is_verified_artist =
        owner.role.eq_ignore_ascii_case("ARTIST") && owner.artist_application_status == "APPROVED";
    if !is_admin && !is_verified_artist {
        return Err(AppError::Forbidden(
            "Solo artistas aprobados pueden crear eventos".to_string(),
        ));
    }

    let title = payload.title.trim();
    let venue = payload.venue.trim();
    let event_type = payload.event_type.trim().to_ascii_uppercase();
    let description = payload
        .description
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    if title.is_empty() || title.chars().count() > 120 {
        return Err(AppError::BadRequest(
            "El título es obligatorio y no puede superar 120 caracteres".to_string(),
        ));
    }
    if venue.is_empty() || venue.chars().count() > 200 {
        return Err(AppError::BadRequest(
            "El lugar es obligatorio y no puede superar 200 caracteres".to_string(),
        ));
    }
    if description
        .as_ref()
        .is_some_and(|value| value.chars().count() > 4000)
    {
        return Err(AppError::BadRequest(
            "La descripción no puede superar 4000 caracteres".to_string(),
        ));
    }
    if !EVENT_TYPES.contains(&event_type.as_str()) {
        return Err(AppError::BadRequest(
            "El tipo de evento no es válido".to_string(),
        ));
    }
    if payload.ends_at <= payload.starts_at || payload.starts_at <= Utc::now() {
        return Err(AppError::BadRequest(
            "El evento debe finalizar después de comenzar y ser futuro".to_string(),
        ));
    }

    let status = if is_admin { "APPROVED" } else { "PENDING" };
    let now = Utc::now();
    let event = creator_event::ActiveModel {
        owner_id: Set(current_user.id),
        title: Set(title.to_string()),
        description: Set(description),
        event_type: Set(event_type),
        venue: Set(venue.to_string()),
        starts_at: Set(payload.starts_at),
        ends_at: Set(payload.ends_at),
        status: Set(status.to_string()),
        moderation_note: Set(None),
        created_at: Set(now),
        updated_at: Set(now),
        ..Default::default()
    }
    .insert(db)
    .await?;

    if !is_admin {
        notify_admins(
            db,
            "APPROVAL_REQUIRED",
            "Nuevo evento pendiente",
            &format!(
                "{} requiere aprobación antes de aparecer en el calendario.",
                event.title
            ),
            Some("EVENT"),
            Some(event.id),
        )
        .await?;
    }
    Ok(to_response(event))
}

pub async fn moderate(
    db: &DatabaseConnection,
    current_user: &CurrentUser,
    id: i32,
    payload: ModerateEventDto,
) -> Result<EventResponse, AppError> {
    ensure_admin(current_user)?;
    let event = creator_event::Entity::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Evento {} no encontrado", id)))?;
    let decision = payload.decision.trim().to_ascii_uppercase();
    let status = match decision.as_str() {
        "APPROVE" | "APPROVED" => "APPROVED",
        "REJECT" | "REJECTED" => "REJECTED",
        _ => {
            return Err(AppError::BadRequest(
                "La decisión debe ser APPROVE o REJECT".to_string(),
            ));
        }
    };
    let mut active: creator_event::ActiveModel = event.clone().into();
    active.status = Set(status.to_string());
    active.moderation_note = Set(payload
        .moderation_note
        .map(|note| note.trim().to_string())
        .filter(|note| !note.is_empty()));
    active.updated_at = Set(Utc::now());
    let updated = active.update(db).await?;
    notify_user(
        db,
        event.owner_id,
        "APPROVAL_RESULT",
        if status == "APPROVED" {
            "Evento aprobado"
        } else {
            "Evento no aprobado"
        },
        &format!(
            "La revisión de «{}» terminó: {}.",
            event.title,
            status.to_ascii_lowercase()
        ),
        Some("EVENT"),
        Some(event.id),
    )
    .await?;
    Ok(to_response(updated))
}
