use axum::{
    Json,
    extract::{
        Path, Query, State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    response::IntoResponse,
};
use chrono::Utc;
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, EntityTrait, QueryFilter, QueryOrder, Set,
};
use serde::Deserialize;

use crate::{
    entities::{
        direct_message::{self, ActiveModel as DmActiveModel, Entity as DirectMessage},
        user::Entity as User,
    },
    error::AppError,
    features::catalog::authz::CurrentUser,
    features::dm::dto::{DirectMessageResponse, SendDmDto, WsClientEvent},
    state::AppState,
};

#[derive(Debug, Deserialize)]
pub struct HistoryQuery {
    pub with_user_id: i32,
}

fn to_dm_response(m: direct_message::Model) -> DirectMessageResponse {
    DirectMessageResponse {
        id: m.id,
        sender_id: m.sender_id,
        receiver_id: m.receiver_id,
        body: m.body,
        read_at: m.read_at.map(|dt| dt.to_rfc3339()),
        created_at: m.created_at.to_rfc3339(),
    }
}

// GET /api/dm/{user_id}?with_user_id={other_id}
pub async fn conversation(
    State(state): State<AppState>,
    Path(user_id): Path<i32>,
    Query(query): Query<HistoryQuery>,
    current_user: CurrentUser,
) -> Result<Json<Vec<DirectMessageResponse>>, AppError> {
    if user_id != current_user.id {
        return Err(AppError::Forbidden(
            "Solo puedes consultar tus propias conversaciones".to_string(),
        ));
    }
    let other_id = query.with_user_id;

    let messages = DirectMessage::find()
        .filter(
            Condition::any()
                .add(
                    Condition::all()
                        .add(direct_message::Column::SenderId.eq(user_id))
                        .add(direct_message::Column::ReceiverId.eq(other_id)),
                )
                .add(
                    Condition::all()
                        .add(direct_message::Column::SenderId.eq(other_id))
                        .add(direct_message::Column::ReceiverId.eq(user_id)),
                ),
        )
        .order_by_asc(direct_message::Column::Id)
        .all(&state.db)
        .await?;

    Ok(Json(messages.into_iter().map(to_dm_response).collect()))
}

// POST /api/dm/{receiver_id}
pub async fn send_message(
    State(state): State<AppState>,
    Path(receiver_id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<SendDmDto>,
) -> Result<Json<DirectMessageResponse>, AppError> {
    let body = payload.body.trim();
    if body.is_empty() {
        return Err(AppError::BadRequest(
            "El mensaje no puede estar vacío".to_string(),
        ));
    }
    if payload.sender_id != current_user.id {
        return Err(AppError::Forbidden(
            "El remitente debe coincidir con la sesión autenticada".to_string(),
        ));
    }
    if current_user.id == receiver_id {
        return Err(AppError::BadRequest(
            "No puedes enviarte un mensaje directo a ti mismo".to_string(),
        ));
    }

    let receiver = User::find_by_id(receiver_id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("No se encontró el destinatario".to_string()))?;
    if !receiver.allow_direct_messages {
        return Err(AppError::Forbidden("Este usuario ha cerrado sus mensajes directos".to_string()));
    }

    let now = Utc::now();
    let new_msg = DmActiveModel {
        sender_id: Set(payload.sender_id),
        receiver_id: Set(receiver_id),
        body: Set(body.to_string()),
        read_at: Set(None),
        created_at: Set(now),
        ..Default::default()
    };

    let inserted = new_msg.insert(&state.db).await?;
    let resp = to_dm_response(inserted);
    crate::features::notifications::service::notify_user(
        &state.db,
        receiver_id,
        "MESSAGE",
        "Nuevo mensaje",
        &format!(
            "Tienes un nuevo mensaje: {}",
            body.chars().take(120).collect::<String>()
        ),
        Some("MESSAGE"),
        Some(resp.id),
    )
    .await?;

    if let Ok(encoded) = serde_json::to_string(&resp) {
        state
            .dm_hub
            .emit_to_user(receiver_id, encoded.clone())
            .await;
        state.dm_hub.emit_to_user(payload.sender_id, encoded).await;
    }

    Ok(Json(resp))
}

// GET /api/dm/ws/{user_id}
pub async fn ws_connect(
    State(state): State<AppState>,
    Path(user_id): Path<i32>,
    ws: WebSocketUpgrade,
    current_user: CurrentUser,
) -> Result<impl IntoResponse, AppError> {
    if user_id != current_user.id {
        return Err(AppError::Forbidden(
            "El usuario debe coincidir con la sesión autenticada".to_string(),
        ));
    }
    Ok(ws.on_upgrade(move |socket| handle_socket(socket, state, user_id)))
}

async fn handle_socket(mut socket: WebSocket, state: AppState, user_id: i32) {
    let mut rx = state.dm_hub.subscribe(user_id).await;

    loop {
        tokio::select! {
            incoming = rx.recv() => {
                match incoming {
                    Ok(json_msg) => {
                        if socket.send(Message::Text(json_msg.into())).await.is_err() {
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(_) => break,
                }
            }
            ws_msg = socket.recv() => {
                match ws_msg {
                    Some(Ok(Message::Text(text))) => {
                        if let Ok(ev) = serde_json::from_str::<WsClientEvent>(&text) {
                            if ev.event_type == "dm:send" {
                                if let (Some(receiver_id), Some(raw_body)) = (ev.receiver_id, ev.body) {
                                    let trimmed = raw_body.trim();
                                    let can_receive = User::find_by_id(receiver_id)
                                        .one(&state.db)
                                        .await
                                        .ok()
                                        .flatten()
                                        .is_some_and(|receiver| receiver.allow_direct_messages);
                                    if !trimmed.is_empty() && receiver_id != user_id && can_receive {
                                        let now = Utc::now();
                                        let record = DmActiveModel {
                                            sender_id: Set(user_id),
                                            receiver_id: Set(receiver_id),
                                            body: Set(trimmed.to_string()),
                                            read_at: Set(None),
                                            created_at: Set(now),
                                            ..Default::default()
                                        };
                                        if let Ok(saved) = record.insert(&state.db).await {
                                            let resp = to_dm_response(saved);
                                            if let Ok(encoded) = serde_json::to_string(&resp) {
                                                state.dm_hub.emit_to_user(receiver_id, encoded.clone()).await;
                                                state.dm_hub.emit_to_user(user_id, encoded).await;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    Some(Ok(Message::Close(_))) | None => break,
                    _ => {}
                }
            }
        }
    }
}
