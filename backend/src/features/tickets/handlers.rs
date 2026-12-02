use axum::{
    Json,
    extract::{Path, Query, State},
};
use chrono::Utc;
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, QueryFilter, QueryOrder, Set};
use serde::Deserialize;

use crate::{
    entities::{
        albums::Entity as Album,
        ticket::{self, ActiveModel as TicketActiveModel, Entity as Ticket},
        ticket_message::{self, ActiveModel as MessageActiveModel, Entity as TicketMessage},
        track::Entity as Track,
        user::Entity as User,
    },
    error::AppError,
    features::catalog::{
        authz::{CurrentUser, ensure_owner_or_admin, user_role_from_db},
        dto::UserRole,
    },
    features::tickets::dto::{
        CreateTicketDto, SendTicketMessageDto, TicketMessageResponse, TicketResponse,
        UpdateTicketStatusDto,
    },
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct TicketListQuery {
    pub user_id: Option<i32>,
    pub status: Option<String>,
    pub track_id: Option<i32>,
    pub album_id: Option<i32>,
}

fn normalize_category(raw: Option<String>) -> String {
    match raw
        .unwrap_or_else(|| "BUG".to_string())
        .trim()
        .to_uppercase()
        .as_str()
    {
        "MUSIC_ISSUE" | "MUSIC" | "TRACK" | "ALBUM" => "MUSIC_ISSUE".to_string(),
        "COPYRIGHT" | "DMCA" => "COPYRIGHT".to_string(),
        "ACCOUNT" | "AUTH" => "ACCOUNT".to_string(),
        "OTHER" => "OTHER".to_string(),
        _ => "BUG".to_string(),
    }
}

fn normalize_priority(raw: Option<String>) -> String {
    match raw
        .unwrap_or_else(|| "NORMAL".to_string())
        .trim()
        .to_uppercase()
        .as_str()
    {
        "LOW" => "LOW".to_string(),
        "HIGH" | "URGENT" => "HIGH".to_string(),
        _ => "NORMAL".to_string(),
    }
}

fn normalize_status(raw: &str) -> Result<String, AppError> {
    match raw.trim().to_uppercase().as_str() {
        "OPEN" => Ok("OPEN".to_string()),
        "BOT_ANSWERED" => Ok("BOT_ANSWERED".to_string()),
        "NEEDS_ADMIN" => Ok("NEEDS_ADMIN".to_string()),
        "IN_PROGRESS" => Ok("IN_PROGRESS".to_string()),
        "RESOLVED" => Ok("RESOLVED".to_string()),
        "CLOSED" => Ok("CLOSED".to_string()),
        other => Err(AppError::BadRequest(format!(
            "Estado de ticket no válido: {}",
            other
        ))),
    }
}

fn to_message_response(m: ticket_message::Model) -> TicketMessageResponse {
    TicketMessageResponse {
        id: m.id,
        ticket_id: m.ticket_id,
        sender_id: m.sender_id,
        sender_role: m.sender_role,
        body: m.body,
        created_at: m.created_at.to_rfc3339(),
    }
}

// PATCH /api/tickets/{id}
async fn build_ticket_response(
    db: &sea_orm::DatabaseConnection,
    t: ticket::Model,
) -> Result<TicketResponse, AppError> {
    let msgs = TicketMessage::find()
        .filter(ticket_message::Column::TicketId.eq(t.id))
        .order_by_asc(ticket_message::Column::Id)
        .all(db)
        .await?;

    Ok(TicketResponse {
        id: t.id,
        user_id: t.user_id,
        assigned_admin_id: t.assigned_admin_id,
        track_id: t.track_id,
        album_id: t.album_id,
        subject: t.subject,
        category: t.category,
        status: t.status,
        priority: t.priority,
        created_at: t.created_at.to_rfc3339(),
        updated_at: t.updated_at.to_rfc3339(),
        messages: msgs.into_iter().map(to_message_response).collect(),
    })
}

fn ensure_admin(user: &CurrentUser) -> Result<(), AppError> {
    if user.role == UserRole::Admin {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Solo un administrador puede gestionar los tickets".to_string(),
        ))
    }
}

// POST /api/tickets
pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateTicketDto>,
) -> Result<Json<TicketResponse>, AppError> {
    let subject = payload.subject.trim();
    if subject.is_empty() {
        return Err(AppError::BadRequest(
            "El asunto del ticket no puede estar vacío".to_string(),
        ));
    }

    let initial_body = payload.initial_message.trim();
    if initial_body.is_empty() {
        return Err(AppError::BadRequest(
            "El mensaje inicial no puede estar vacío".to_string(),
        ));
    }

    if let Some(tid) = payload.track_id {
        if Track::find_by_id(tid).one(&state.db).await?.is_none() {
            return Err(AppError::NotFound(format!("Pista {} no encontrada", tid)));
        }
    }

    if let Some(aid) = payload.album_id {
        if Album::find_by_id(aid).one(&state.db).await?.is_none() {
            return Err(AppError::NotFound(format!("Álbum {} no encontrado", aid)));
        }
    }

    let now = Utc::now();
    let new_ticket = TicketActiveModel {
        user_id: Set(current_user.id),
        assigned_admin_id: Set(None),
        track_id: Set(payload.track_id),
        album_id: Set(payload.album_id),
        subject: Set(subject.to_string()),
        category: Set(normalize_category(payload.category)),
        status: Set("OPEN".to_string()),
        priority: Set(normalize_priority(payload.priority)),
        created_at: Set(now),
        updated_at: Set(now),
        ..Default::default()
    };

    let created = new_ticket.insert(&state.db).await?;

    let first_msg = MessageActiveModel {
        ticket_id: Set(created.id),
        sender_id: Set(Some(current_user.id)),
        sender_role: Set("USER".to_string()),
        body: Set(initial_body.to_string()),
        created_at: Set(now),
        ..Default::default()
    };
    first_msg.insert(&state.db).await?;
    crate::features::notifications::service::notify_admins(
        &state.db,
        "MESSAGE",
        "Nuevo ticket de soporte",
        &format!("Se ha creado el ticket «{}».", created.subject),
        Some("TICKET"),
        Some(created.id),
    )
    .await?;

    let resp = build_ticket_response(&state.db, created).await?;
    Ok(Json(resp))
}

// GET /api/tickets
pub async fn list(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Query(query): Query<TicketListQuery>,
) -> Result<Json<Vec<TicketResponse>>, AppError> {
    let mut select = Ticket::find();

    if current_user.role == UserRole::Admin {
        if let Some(uid) = query.user_id {
            select = select.filter(ticket::Column::UserId.eq(uid));
        }
    } else {
        if query
            .user_id
            .is_some_and(|user_id| user_id != current_user.id)
        {
            return Err(AppError::Forbidden(
                "No puedes consultar los tickets de otro usuario".to_string(),
            ));
        }
        select = select.filter(ticket::Column::UserId.eq(current_user.id));
    }
    if let Some(st) = query.status {
        let normalized = normalize_status(&st)?;
        select = select.filter(ticket::Column::Status.eq(normalized));
    }
    if let Some(tid) = query.track_id {
        select = select.filter(ticket::Column::TrackId.eq(tid));
    }
    if let Some(aid) = query.album_id {
        select = select.filter(ticket::Column::AlbumId.eq(aid));
    }

    let tickets = select
        .order_by_desc(ticket::Column::UpdatedAt)
        .all(&state.db)
        .await?;

    let mut out = Vec::with_capacity(tickets.len());
    for t in tickets {
        out.push(build_ticket_response(&state.db, t).await?);
    }

    Ok(Json(out))
}

// GET /api/tickets/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<TicketResponse>, AppError> {
    let t = Ticket::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Ticket {} no encontrado", id)))?;
    ensure_owner_or_admin(&current_user, Some(t.user_id))?;

    Ok(Json(build_ticket_response(&state.db, t).await?))
}

// POST /api/tickets/{id}/messages
pub async fn send_message(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<SendTicketMessageDto>,
) -> Result<Json<TicketMessageResponse>, AppError> {
    let body = payload.body.trim();
    if body.is_empty() {
        return Err(AppError::BadRequest(
            "El mensaje no puede estar vacío".to_string(),
        ));
    }

    let t = Ticket::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Ticket {} no encontrado", id)))?;
    ensure_owner_or_admin(&current_user, Some(t.user_id))?;

    let ticket_owner_id = t.user_id;
    let ticket_subject = t.subject.clone();
    let ticket_category = t.category.clone();
    let ticket_track_id = t.track_id;
    let ticket_album_id = t.album_id;
    let current_status = t.status.clone();
    let current_admin = t.assigned_admin_id;

    let role = if current_user.role == UserRole::Admin {
        "ADMIN".to_string()
    } else {
        "USER".to_string()
    };
    let now = Utc::now();

    let msg = MessageActiveModel {
        ticket_id: Set(id),
        sender_id: Set(Some(current_user.id)),
        sender_role: Set(role.clone()),
        body: Set(body.to_string()),
        created_at: Set(now),
        ..Default::default()
    };
    let saved_msg = msg.insert(&state.db).await?;
    let msg_resp = to_message_response(saved_msg);

    let mut active: TicketActiveModel = t.into();
    active.updated_at = Set(now);

    if role == "ADMIN" {
        if current_admin.is_none() {
            active.assigned_admin_id = Set(Some(current_user.id));
        }
        if current_status == "OPEN"
            || current_status == "NEEDS_ADMIN"
            || current_status == "BOT_ANSWERED"
        {
            active.status = Set("IN_PROGRESS".to_string());
        }
    } else if role == "USER" && (current_status == "OPEN" || current_status == "BOT_ANSWERED") {
        let bot_reply = crate::features::tickets::bot::resolve_first_line(
            &state.db,
            &ticket_subject,
            &ticket_category,
            body,
            ticket_track_id,
            ticket_album_id,
        )
        .await;

        let bot_now = Utc::now();
        let bot_msg = MessageActiveModel {
            ticket_id: Set(id),
            sender_id: Set(None),
            sender_role: Set("BOT".to_string()),
            body: Set(bot_reply.body),
            created_at: Set(bot_now),
            ..Default::default()
        };
        let saved_bot = bot_msg.insert(&state.db).await?;
        let bot_resp = to_message_response(saved_bot);

        active.status = Set(bot_reply.next_status.to_string());
        active.updated_at = Set(bot_now);

        if let Ok(encoded) = serde_json::to_string(&serde_json::json!({
            "type": "ticket:message",
            "ticket_id": id,
            "message": bot_resp
        })) {
            state.dm_hub.emit_to_user(ticket_owner_id, encoded).await;
        }
    }

    active.update(&state.db).await?;

    if role == "USER" {
        crate::features::notifications::service::notify_admins(
            &state.db,
            "MESSAGE",
            "Nueva respuesta de usuario",
            &format!("Hay una nueva respuesta en «{}».", ticket_subject),
            Some("TICKET"),
            Some(id),
        )
        .await?;
    }

    if role != "USER" {
        crate::features::notifications::service::notify_user(
            &state.db,
            ticket_owner_id,
            "MESSAGE",
            "Nueva respuesta de soporte",
            &format!("Hay una nueva respuesta en «{}».", ticket_subject),
            Some("TICKET"),
            Some(id),
        )
        .await?;
        if let Ok(encoded) = serde_json::to_string(&serde_json::json!({
            "type": "ticket:message",
            "ticket_id": id,
            "message": msg_resp
        })) {
            state.dm_hub.emit_to_user(ticket_owner_id, encoded).await;
        }
    }

    Ok(Json(msg_resp))
}

// PATCH /api/tickets/{id}
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateTicketStatusDto>,
) -> Result<Json<TicketResponse>, AppError> {
    ensure_admin(&current_user)?;

    let t = Ticket::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Ticket {} no encontrado", id)))?;

    let mut active: TicketActiveModel = t.into();
    active.status = Set(normalize_status(&payload.status)?);

    if let Some(admin_id) = payload.assigned_admin_id {
        let is_admin = User::find_by_id(admin_id)
            .one(&state.db)
            .await?
            .is_some_and(|admin| user_role_from_db(&admin.role) == UserRole::Admin);
        if !is_admin {
            return Err(AppError::BadRequest(
                "El usuario asignado no es administrador".to_string(),
            ));
        }
        active.assigned_admin_id = Set(Some(admin_id));
    }

    active.updated_at = Set(Utc::now());
    let updated = active.update(&state.db).await?;

    Ok(Json(build_ticket_response(&state.db, updated).await?))
}
