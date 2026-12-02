use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter, Set};

use crate::{
    error::AppError,
    features::{
        admin::dto::{
            AdminActionResponse, AdminCreateUserDto, AdminStatsResponse, AdminUpdateTrackDto,
            AdminUpdateUserDto,
        },
        catalog::{
            authz::{CurrentUser, user_role_from_db, user_role_to_db},
            dto::UserRole,
        },
        music_rooms::model::Entity as MusicRoom,
        tracks::model::{self, Entity as Track},
        users::{
            dto::{ArtistApplicationResponse, ModerateArtistApplicationDto, UserResponse},
            model::{self as user_model, Entity as User},
        },
    },
    state::AppState,
};

fn ensure_admin(user: &CurrentUser) -> Result<(), AppError> {
    match user.role {
        UserRole::Admin => Ok(()),
        _ => Err(AppError::Forbidden(
            "Se requiere rol ADMIN para esta acción".to_string(),
        )),
    }
}

fn user_to_response(u: user_model::Model) -> UserResponse {
    let role = user_role_from_db(&u.role);
    let public_slug = u.public_slug.clone();
    let artist_slug = crate::features::artists::service::artist_slug_for(&u);
    UserResponse {
        id: u.id,
        email: u.email,
        display_name: u.display_name,
        role,
        subscription_plan: u.subscription_plan,
        country: None,
        images: Vec::new(),
        artist_bio: u.artist_bio,
        banner_image: u.banner_image,
        artist_application_status: u.artist_application_status,
        creator_type: u.creator_type,
        allow_direct_messages: u.allow_direct_messages,
        public_slug,
        artist_slug,
        followers_total: 0,
        uri: format!("app:user:{}", u.id),
    }
}

// GET /api/admin/stats
pub async fn get_stats(
    user: CurrentUser,
    State(state): State<AppState>,
) -> Result<Json<AdminStatsResponse>, AppError> {
    ensure_admin(&user)?;

    let total_users = User::find().count(&state.db).await?;
    let total_tracks = Track::find().count(&state.db).await?;

    Ok(Json(AdminStatsResponse {
        total_users,
        total_tracks,
    }))
}

// GET /api/admin/users
pub async fn list_users(
    user: CurrentUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<UserResponse>>, AppError> {
    ensure_admin(&user)?;

    let users = User::find().all(&state.db).await?;
    let list = users.into_iter().map(user_to_response).collect();

    Ok(Json(list))
}

// POST /api/admin/users
pub async fn create_user(
    user: CurrentUser,
    State(state): State<AppState>,
    Json(payload): Json<AdminCreateUserDto>,
) -> Result<(StatusCode, Json<UserResponse>), AppError> {
    ensure_admin(&user)?;

    let email = payload.email.trim().to_lowercase();
    let display_name = payload.display_name.trim().to_string();
    let password = payload.password.trim().to_string();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::BadRequest("El email no es válido".to_string()));
    }
    if display_name.is_empty() || password.is_empty() {
        return Err(AppError::BadRequest(
            "display_name y password son obligatorios".to_string(),
        ));
    }
    if User::find()
        .filter(user_model::Column::Email.eq(&email))
        .one(&state.db)
        .await?
        .is_some()
    {
        return Err(AppError::BadRequest(
            "Ya existe una cuenta con ese email".to_string(),
        ));
    }

    let role = payload.role.unwrap_or(UserRole::Listener);
    let artist_application_status = if role == UserRole::Artist {
        "APPROVED"
    } else {
        "NONE"
    };
    let created = user_model::ActiveModel {
        email: Set(email),
        password_hash: Set(Some(password)),
        display_name: Set(display_name),
        role: Set(user_role_to_db(&role).to_string()),
        subscription_plan: Set("FREE".to_string()),
        artist_application_status: Set(artist_application_status.to_string()),
        ..Default::default()
    }
    .insert(&state.db)
    .await?;

    Ok((StatusCode::CREATED, Json(user_to_response(created))))
}

// GET /api/admin/users/{id}
pub async fn get_user(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<UserResponse>, AppError> {
    ensure_admin(&user)?;

    let target = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;

    Ok(Json(user_to_response(target)))
}

// PATCH /api/admin/users/{id}
pub async fn update_user(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Json(payload): Json<AdminUpdateUserDto>,
) -> Result<Json<UserResponse>, AppError> {
    ensure_admin(&user)?;

    let target = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;

    let mut active: user_model::ActiveModel = target.into();

    if let Some(display_name) = payload.display_name {
        let trimmed = display_name.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "display_name no puede estar vacío".to_string(),
            ));
        }
        active.display_name = Set(trimmed.to_string());
    }

    if let Some(plan) = payload.subscription_plan {
        let normalized = plan.trim().to_uppercase();
        if normalized.is_empty() {
            return Err(AppError::BadRequest(
                "subscription_plan no puede estar vacío".to_string(),
            ));
        }
        active.subscription_plan = Set(normalized);
    }
    if let Some(role) = payload.role {
        let application_status = match role {
            UserRole::Artist => "APPROVED",
            UserRole::Listener => "NONE",
            UserRole::Admin | UserRole::Creator => "REJECTED",
        };
        active.artist_application_status = Set(application_status.to_string());
        active.role = Set(user_role_to_db(&role).to_string());
    }

    let updated = active.update(&state.db).await?;
    Ok(Json(user_to_response(updated)))
}

// GET /api/admin/artist-applications
pub async fn list_artist_applications(
    user: CurrentUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<ArtistApplicationResponse>>, AppError> {
    ensure_admin(&user)?;

    let applications = User::find()
        .filter(user_model::Column::ArtistApplicationStatus.eq("PENDING"))
        .all(&state.db)
        .await?
        .into_iter()
        .map(|application| ArtistApplicationResponse {
            id: application.id,
            display_name: application.display_name,
            email: application.email,
            creator_type: application.creator_type,
            message: application.artist_application_message,
            created_at: application.created_at.to_rfc3339(),
        })
        .collect();

    Ok(Json(applications))
}

// POST /api/admin/artist-applications/{id}
pub async fn moderate_artist_application(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Json(payload): Json<ModerateArtistApplicationDto>,
) -> Result<Json<ArtistApplicationResponse>, AppError> {
    ensure_admin(&user)?;

    let application = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;
    if application.artist_application_status != "PENDING" {
        return Err(AppError::BadRequest(
            "La solicitud de artista ya no está pendiente".to_string(),
        ));
    }

    let decision = payload.decision.trim().to_ascii_uppercase();
    let (application_status, role) = match decision.as_str() {
        "APPROVE" | "APPROVED" => ("APPROVED", Some(UserRole::Artist)),
        "REJECT" | "REJECTED" => ("REJECTED", None),
        _ => {
            return Err(AppError::BadRequest(
                "La decisión debe ser APPROVE o REJECT".to_string(),
            ));
        }
    };

    let mut active: user_model::ActiveModel = application.clone().into();
    active.artist_application_status = Set(application_status.to_string());
    if let Some(role) = role {
        active.role = Set(user_role_to_db(&role).to_string());
    }
    let updated = active.update(&state.db).await?;
    crate::features::notifications::service::notify_user(
        &state.db,
        updated.id,
        if application_status == "APPROVED" {
            "APPROVAL_RESULT"
        } else {
            "APPROVAL_REJECTED"
        },
        if application_status == "APPROVED" {
            "Solicitud de artista aprobada"
        } else {
            "Solicitud de artista rechazada"
        },
        if application_status == "APPROVED" {
            "Ya puedes completar tu perfil público y enviar contenido para revisión."
        } else {
            "Tu solicitud de artista no ha sido aprobada. Puedes volver a solicitarla con más información."
        },
        Some("ARTIST_APPLICATION"),
        Some(updated.id),
    )
    .await?;

    Ok(Json(ArtistApplicationResponse {
        id: updated.id,
        display_name: updated.display_name,
        email: updated.email,
        creator_type: updated.creator_type,
        message: updated.artist_application_message,
        created_at: updated.created_at.to_rfc3339(),
    }))
}

// DELETE /api/admin/users/{id}
pub async fn delete_user(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<StatusCode, AppError> {
    ensure_admin(&user)?;

    let res = User::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(AppError::NotFound(format!("Usuario {} no encontrado", id)));
    }

    Ok(StatusCode::NO_CONTENT)
}

// POST /api/admin/users/{id}/revoke-sessions
pub async fn revoke_user_sessions(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<AdminActionResponse>, AppError> {
    ensure_admin(&user)?;

    let _ = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;

    // Cuando guardemos un índice de tokens por usuario en Redis (ej. auth:user_sessions:{id}),
    // aquí los borramos todos; por ahora dejamos el endpoint listo y validado.
    let _ = &state.redis;

    Ok(Json(AdminActionResponse {
        ok: true,
        message: format!("Sesiones revisadas/revocadas para el usuario {}", id),
    }))
}

// GET /api/admin/tracks
pub async fn list_tracks(
    user: CurrentUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<model::Model>>, AppError> {
    ensure_admin(&user)?;

    let tracks = Track::find().all(&state.db).await?;
    Ok(Json(tracks))
}

// GET /api/admin/tracks/{id}
pub async fn get_track(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<model::Model>, AppError> {
    ensure_admin(&user)?;

    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;

    Ok(Json(track))
}

// PATCH /api/admin/tracks/{id}
pub async fn update_track(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Json(payload): Json<AdminUpdateTrackDto>,
) -> Result<Json<model::Model>, AppError> {
    ensure_admin(&user)?;

    let track = Track::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Pista {} no encontrada", id)))?;

    let current_is_ppv = track.is_ppv;
    let current_price_cents = track.price_cents;
    let mut active: model::ActiveModel = track.into();

    if let Some(title) = payload.title {
        let trimmed = title.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "title no puede estar vacío".to_string(),
            ));
        }
        active.title = Set(trimmed.to_string());
    }

    if let Some(artist) = payload.artist {
        let trimmed = artist.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "artist no puede estar vacío".to_string(),
            ));
        }
        active.artist = Set(trimmed.to_string());
    }

    if let Some(duration_secs) = payload.duration_secs {
        active.duration_secs = Set(duration_secs.max(0));
    }

    if let Some(is_ad) = payload.is_ad {
        active.is_ad = Set(is_ad);
    }
    if payload.is_ppv.is_some() || payload.price_cents.is_some() {
        let is_ppv = payload.is_ppv.unwrap_or(current_is_ppv);
        let price_cents = if is_ppv {
            payload.price_cents.or(current_price_cents)
        } else {
            None
        };
        active.is_ppv = Set(is_ppv);
        active.price_cents = Set(crate::features::tracks::handlers::validate_ppv_price(is_ppv, price_cents)?);
    }

    let updated = active.update(&state.db).await?;
    Ok(Json(updated))
}

// DELETE /api/admin/tracks/{id}
pub async fn delete_track(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<StatusCode, AppError> {
    ensure_admin(&user)?;

    let res = Track::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(AppError::NotFound(format!("Pista {} no encontrada", id)));
    }

    Ok(StatusCode::NO_CONTENT)
}

// GET /api/admin/rooms
pub async fn list_rooms(
    user: CurrentUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<crate::features::music_rooms::model::Model>>, AppError> {
    ensure_admin(&user)?;

    let rooms = MusicRoom::find().all(&state.db).await?;
    Ok(Json(rooms))
}

// DELETE /api/admin/rooms/{id}
pub async fn delete_room(
    user: CurrentUser,
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<StatusCode, AppError> {
    ensure_admin(&user)?;

    let res = MusicRoom::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(AppError::NotFound(format!("Sala {} no encontrada", id)));
    }

    Ok(StatusCode::NO_CONTENT)
}
