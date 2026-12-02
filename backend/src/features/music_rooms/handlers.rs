use axum::{
    Json,
    extract::{
        Path, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::StatusCode,
    response::IntoResponse,
};
use futures_util::{SinkExt, StreamExt};
use sea_orm::{ActiveModelTrait, ColumnTrait, Condition, EntityTrait, QueryFilter, Set};

use crate::{
    error::AppError,
    features::{
        analytics::handlers::record_activity,
        catalog::{
            authz::{CurrentUser, ensure_owner_or_admin},
            dto::UserRole,
        },
        music_rooms::{
            self, RoomWsEvent,
            dto::{
                CreateRoomDto, EnqueueTrackRequest, NowPlaying, QueuedTrack, RoomResponse,
                UpdateRoomDto, VoteResponse,
            },
            model::{self, Entity as MusicRoom, normalize_visibility, normalize_vote_license},
        },
    },
    state::AppState,
};

fn to_response(room: model::Model) -> RoomResponse {
    RoomResponse {
        id: room.id,
        owner_id: room.owner_id,
        title: room.title,
        visibility: room.visibility,
        vote_license: room.vote_license,
    }
}

async fn ensure_room_access(
    db: &sea_orm::DatabaseConnection,
    room_id: i64,
    user: &CurrentUser,
) -> Result<(), AppError> {
    let id = i32::try_from(room_id)
        .map_err(|_| AppError::NotFound(format!("Sala {} no encontrada", room_id)))?;
    let room = MusicRoom::find_by_id(id)
        .one(db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Sala {} no encontrada", room_id)))?;
    if room.visibility != "PUBLIC" {
        ensure_owner_or_admin(user, Some(room.owner_id))?;
    }
    Ok(())
}

// POST /api/rooms
pub async fn create(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<CreateRoomDto>,
) -> Result<(StatusCode, Json<RoomResponse>), AppError> {
    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::BadRequest(
            "The title cannot be empty".to_string(),
        ));
    }

    let new_room = model::ActiveModel {
        owner_id: Set(current_user.id),
        title: Set(title),
        visibility: Set(normalize_visibility(payload.visibility)),
        vote_license: Set(normalize_vote_license(payload.vote_license)),
        ..Default::default()
    };

    let created = new_room.insert(&state.db).await?;
    Ok((StatusCode::CREATED, Json(to_response(created))))
}

// GET /api/rooms
pub async fn list(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Vec<RoomResponse>>, AppError> {
    let rooms = if current_user.role == UserRole::Admin {
        MusicRoom::find().all(&state.db).await?
    } else {
        MusicRoom::find()
            .filter(
                Condition::any()
                    .add(model::Column::Visibility.eq("PUBLIC"))
                    .add(model::Column::OwnerId.eq(current_user.id)),
            )
            .all(&state.db)
            .await?
    };
    Ok(Json(rooms.into_iter().map(to_response).collect()))
}

// GET /api/rooms/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<Json<RoomResponse>, AppError> {
    let found = MusicRoom::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Sala {} no encontrada", id)))?;
    if found.visibility != "PUBLIC" {
        ensure_owner_or_admin(&current_user, Some(found.owner_id))?;
    }

    Ok(Json(to_response(found)))
}

// PATCH /api/rooms/{id}
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateRoomDto>,
) -> Result<Json<RoomResponse>, AppError> {
    let existing = MusicRoom::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Sala {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(existing.owner_id))?;

    let mut active: model::ActiveModel = existing.into();

    if let Some(title) = payload.title {
        let trimmed = title.trim().to_string();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "title no puede estar vacío".to_string(),
            ));
        }
        active.title = Set(trimmed);
    }

    if let Some(visibility) = payload.visibility {
        active.visibility = Set(normalize_visibility(Some(visibility)));
    }

    if let Some(vote_license) = payload.vote_license {
        active.vote_license = Set(normalize_vote_license(Some(vote_license)));
    }

    let updated = active.update(&state.db).await?;
    Ok(Json(to_response(updated)))
}

// DELETE /api/rooms/{id}
pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    let existing = MusicRoom::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Sala {} no encontrada", id)))?;
    ensure_owner_or_admin(&current_user, Some(existing.owner_id))?;
    let res = MusicRoom::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(AppError::NotFound(format!("Sala {} no encontrada", id)));
    }
    Ok(StatusCode::NO_CONTENT)
}

// POST /api/rooms/{id}/queue
pub async fn enqueue_track_handler(
    Path(room_id): Path<i64>,
    State(mut state): State<AppState>,
    current_user: CurrentUser,
    Json(body): Json<EnqueueTrackRequest>,
) -> Result<(StatusCode, Json<QueuedTrack>), AppError> {
    ensure_room_access(&state.db, room_id, &current_user).await?;
    let (was_added, votes) =
        music_rooms::enqueue_track_in_redis(&mut state.redis, room_id, body.track_id)
            .await
            .map_err(|error| AppError::Internal(error.to_string()))?;

    if was_added {
        state.ws_hub.publish(
            room_id,
            RoomWsEvent::TrackQueued {
                room_id,
                track_id: body.track_id,
                votes,
            },
        );
        return Ok((
            StatusCode::CREATED,
            Json(QueuedTrack {
                track_id: body.track_id,
                votes,
            }),
        ));
    }

    Ok((
        StatusCode::OK,
        Json(QueuedTrack {
            track_id: body.track_id,
            votes,
        }),
    ))
}

// POST /api/rooms/{id}/queue/{track_id}/vote
pub async fn vote_track_handler(
    Path((room_id, track_id)): Path<(i64, i64)>,
    State(mut state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<VoteResponse>, AppError> {
    ensure_room_access(&state.db, room_id, &current_user).await?;
    let (voted, votes) = music_rooms::toggle_vote_in_redis(
        &mut state.redis,
        room_id,
        track_id,
        current_user.id as i64,
    )
    .await
    .map_err(|error| AppError::Internal(error.to_string()))?;

    state.ws_hub.publish(
        room_id,
        RoomWsEvent::VoteUpdated {
            room_id,
            track_id,
            user_id: current_user.id as i64,
            voted,
            votes,
        },
    );

    Ok(Json(VoteResponse {
        track_id,
        voted,
        votes,
    }))
}

// GET /api/rooms/{id}/ws
pub async fn room_ws_handler(
    Path(room_id): Path<i64>,
    State(state): State<AppState>,
    ws: WebSocketUpgrade,
    current_user: CurrentUser,
) -> Result<impl IntoResponse, AppError> {
    ensure_room_access(&state.db, room_id, &current_user).await?;
    let user_id = current_user.id;
    Ok(ws.on_upgrade(move |socket| handle_socket(socket, room_id, user_id, state)))
}

async fn handle_socket(socket: WebSocket, room_id: i64, user_id: i32, mut state: AppState) {
    let mut rx = state.ws_hub.subscribe(room_id);
    let (mut ws_sender, mut ws_receiver) = socket.split();

    let current_queue = music_rooms::get_queue(&mut state.redis, room_id)
        .await
        .unwrap_or_default();

    let current_now_playing = music_rooms::get_now_playing(&mut state.redis, room_id)
        .await
        .unwrap_or(None);
    let snapshot = RoomWsEvent::RoomSnapshot {
        room_id,
        now_playing: current_now_playing,
        queue: current_queue,
    };

    if let Ok(json) = serde_json::to_string(&snapshot) {
        if ws_sender.send(Message::Text(json.into())).await.is_err() {
            return;
        }
    }

    state.ws_hub.member_joined(room_id, user_id);
    if let Err(error) = record_activity(
        &state.db,
        "LIVE_JOIN",
        None,
        Some("JOIN"),
        Some(user_id),
        None,
    )
    .await
    {
        tracing::warn!(room_id, user_id, %error, "No se pudo registrar la entrada a la sala live");
    }
    state
        .ws_hub
        .publish(room_id, RoomWsEvent::MemberJoined { room_id });

    let mut send_task = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            if ws_sender.send(Message::Text(msg.into())).await.is_err() {
                break;
            }
        }
    });

    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = ws_receiver.next().await {
            match msg {
                Message::Text(text) => {
                    tracing::debug!(room_id, %text, "Message received from client");
                }
                Message::Close(_) => break,
                _ => {}
            }
        }
    });

    tokio::select! {
        _ = (&mut send_task) => recv_task.abort(),
        _ = (&mut recv_task) => send_task.abort(),
    }

    state.ws_hub.member_left(room_id, user_id);
    if let Err(error) = record_activity(
        &state.db,
        "LIVE_LEAVE",
        None,
        Some("LEAVE"),
        Some(user_id),
        None,
    )
    .await
    {
        tracing::warn!(room_id, user_id, %error, "No se pudo registrar la salida de la sala live");
    }
    state
        .ws_hub
        .publish(room_id, RoomWsEvent::MemberLeft { room_id });
}

// POST /api/rooms/{id}/next
pub async fn next_track_handler(
    Path(room_id): Path<i64>,
    State(mut state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<Option<NowPlaying>>, AppError> {
    let room_id_i32 = i32::try_from(room_id)
        .map_err(|_| AppError::NotFound(format!("Sala {} no encontrada", room_id)))?;
    let room = MusicRoom::find_by_id(room_id_i32)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Sala {} no encontrada", room_id)))?;
    ensure_owner_or_admin(&current_user, Some(room.owner_id))?;
    let now_playing = music_rooms::advance_to_top_voted_track(&mut state.redis, room_id)
        .await
        .map_err(|error| AppError::Internal(error.to_string()))?;

    let queue = music_rooms::get_queue(&mut state.redis, room_id)
        .await
        .map_err(|error| AppError::Internal(error.to_string()))?;

    state.ws_hub.publish(
        room_id,
        RoomWsEvent::NowPlayingChanged {
            room_id,
            now_playing: now_playing.clone(),
            queue,
        },
    );

    Ok(Json(now_playing))
}
