use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use sea_orm::{ActiveModelTrait, ColumnTrait, EntityTrait, PaginatorTrait, QueryFilter, Set};

use crate::{
    entities::artist_follow,
    error::AppError,
    features::{
        catalog::authz::{CurrentUser, ensure_owner_or_admin, user_role_from_db, user_role_to_db},
        catalog::dto::{UserRole, parse_images, serialize_images},
        users::{
            dto::{ArtistApplicationDto, CreateUserDto, UpdateUserDto, UserPublicProfileResponse, UserResponse},
            model::{self, Entity as User},
        },
    },
    state::AppState,
};

fn role_to_db(role: &UserRole) -> String {
    user_role_to_db(role).to_string()
}

fn validate_public_registration(
    role: Option<UserRole>,
    subscription_plan: Option<&str>,
) -> Result<(), AppError> {
    if role.is_some_and(|role| role != UserRole::Listener) {
        return Err(AppError::Forbidden(
            "El registro público solo permite el rol LISTENER".to_string(),
        ));
    }
    if subscription_plan.is_some_and(|plan| !plan.trim().eq_ignore_ascii_case("FREE")) {
        return Err(AppError::Forbidden(
            "El registro público solo permite el plan FREE".to_string(),
        ));
    }

    Ok(())
}

fn authorize_profile_update(
    current_user: &CurrentUser,
    user_id: i32,
    updates_subscription_plan: bool,
) -> Result<(), AppError> {
    ensure_owner_or_admin(current_user, Some(user_id))?;
    if updates_subscription_plan && current_user.role != UserRole::Admin {
        return Err(AppError::Forbidden(
            "Solo un administrador puede cambiar el plan de suscripción".to_string(),
        ));
    }
    Ok(())
}

fn to_response(user: model::Model) -> UserResponse {
    let role = user_role_from_db(&user.role);
    let images = parse_images(&user.images);
    let public_slug = user.public_slug.clone();
    let artist_slug = crate::features::artists::service::artist_slug_for(&user);

    UserResponse {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role,
        subscription_plan: user.subscription_plan,
        country: user.country,
        images,
        artist_bio: user.artist_bio,
        banner_image: user.banner_image,
        artist_application_status: user.artist_application_status,
        creator_type: user.creator_type,
        allow_direct_messages: user.allow_direct_messages,
        public_slug,
        artist_slug,
        followers_total: 0,
        uri: format!("app:user:{}", user.id),
    }
}

// POST /api/users
pub async fn create(
    State(state): State<AppState>,
    Json(payload): Json<CreateUserDto>,
) -> Result<(StatusCode, Json<UserResponse>), AppError> {
    let email = payload.email.trim().to_lowercase();
    let display_name = payload.display_name.trim().to_string();
    let password = payload.password.trim().to_string();

    if email.is_empty() || !email.contains('@') {
        return Err(AppError::BadRequest("El email no es válido".to_string()));
    }
    if password.is_empty() {
        return Err(AppError::BadRequest(
            "La contraseña (password) es obligatoria".to_string(),
        ));
    }
    if display_name.is_empty() {
        return Err(AppError::BadRequest(
            "El nombre visible (display_name) es obligatorio".to_string(),
        ));
    }

    validate_public_registration(payload.role, payload.subscription_plan.as_deref())?;
    let role = UserRole::Listener;
    let plan = "FREE".to_string();
    let country = payload
        .country
        .map(|c| c.trim().to_uppercase())
        .filter(|c| !c.is_empty());
    let images_json = serialize_images(&payload.images);

    let new_user = model::ActiveModel {
        email: Set(email),
        password_hash: Set(Some(password)),
        display_name: Set(display_name),
        role: Set(role_to_db(&role)),
        subscription_plan: Set(plan),
        country: Set(country),
        images: Set(images_json),
        ..Default::default()
    };

    let created = new_user.insert(&state.db).await?;
    Ok((StatusCode::CREATED, Json(to_response(created))))
}

// GET /api/users
pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<UserResponse>>, AppError> {
    let users = User::find().all(&state.db).await?;
    let items = users.into_iter().map(to_response).collect();
    Ok(Json(items))
}

// GET /api/users/me
pub async fn get_me(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<UserResponse>, AppError> {
    let found = User::find_by_id(current_user.id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Usuario autenticado no encontrado".to_string()))?;

    Ok(Json(to_response(found)))
}

// GET /api/users/{id}
pub async fn get_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<UserResponse>, AppError> {
    let found = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;

    Ok(Json(to_response(found)))
}

// GET /api/users/slug/{slug} (public fields only)
pub async fn get_public_by_slug(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<UserPublicProfileResponse>, AppError> {
    let found = User::find()
        .filter(model::Column::PublicSlug.eq(slug.trim().to_ascii_lowercase()))
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Perfil de usuario no encontrado".to_string()))?;

    Ok(Json(to_public_profile(&state, found).await?))
}

// GET /api/users/{id}/public (public fields only)
pub async fn get_public_by_id(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> Result<Json<UserPublicProfileResponse>, AppError> {
    let found = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Perfil de usuario no encontrado".to_string()))?;
    Ok(Json(to_public_profile(&state, found).await?))
}

async fn to_public_profile(
    state: &AppState,
    found: model::Model,
) -> Result<UserPublicProfileResponse, AppError> {
    let artist_slug = crate::features::artists::service::artist_slug_for(&found);
    let followers_total = artist_follow::Entity::find()
        .filter(artist_follow::Column::ArtistId.eq(found.id))
        .count(&state.db)
        .await?;
    Ok(UserPublicProfileResponse {
        id: found.id,
        display_name: found.display_name,
        role: user_role_from_db(&found.role),
        country: found.country,
        images: parse_images(&found.images),
        public_slug: found.public_slug,
        artist_slug,
        allow_direct_messages: found.allow_direct_messages,
        followers_total,
    })
}

// PATCH /api/users/{id}
pub async fn update(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
    Json(payload): Json<UpdateUserDto>,
) -> Result<Json<UserResponse>, AppError> {
    authorize_profile_update(&current_user, id, payload.subscription_plan.is_some())?;

    let existing = User::find_by_id(id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound(format!("Usuario {} no encontrado", id)))?;

    let is_verified_artist = user_role_from_db(&existing.role) == UserRole::Artist
        && existing.artist_application_status == "APPROVED";
    if (payload.artist_bio.is_some() || payload.banner_image.is_some())
        && current_user.role != UserRole::Admin
        && !is_verified_artist
    {
        return Err(AppError::Forbidden(
            "Solo artistas aprobados pueden editar su perfil público".to_string(),
        ));
    }
    if payload.creator_type.is_some() && current_user.role != UserRole::Admin && !is_verified_artist
    {
        return Err(AppError::Forbidden(
            "Solo artistas aprobados pueden cambiar su tipo de creador".to_string(),
        ));
    }
    if payload.allow_direct_messages.is_some() && current_user.role != UserRole::Admin && !is_verified_artist {
        return Err(AppError::Forbidden("Solo artistas aprobados pueden cambiar quién les escribe".to_string()));
    }
    let mut active: model::ActiveModel = existing.into();

    if let Some(display_name) = payload.display_name {
        let trimmed = display_name.trim().to_string();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest(
                "display_name no puede estar vacío".to_string(),
            ));
        }
        active.display_name = Set(trimmed);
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

    if let Some(country) = payload.country {
        let normalized = country.trim().to_uppercase();
        active.country = Set(if normalized.is_empty() {
            None
        } else {
            Some(normalized)
        });
    }

    if let Some(images) = payload.images {
        active.images = Set(serialize_images(&Some(images)));
    }
    if let Some(artist_bio) = payload.artist_bio {
        let normalized = artist_bio.trim();
        if normalized.chars().count() > 2000 {
            return Err(AppError::BadRequest(
                "La biografía no puede superar los 2000 caracteres".to_string(),
            ));
        }
        active.artist_bio = Set(if normalized.is_empty() {
            None
        } else {
            Some(normalized.to_string())
        });
    }
    if let Some(banner_image) = payload.banner_image {
        let normalized = banner_image.trim();
        active.banner_image = Set(if normalized.is_empty() {
            None
        } else {
            Some(normalized.to_string())
        });
    }
    if let Some(creator_type) = payload.creator_type {
        active.creator_type = Set(normalize_creator_type(&creator_type)?.to_string());
    }
    if let Some(allow_direct_messages) = payload.allow_direct_messages {
        active.allow_direct_messages = Set(allow_direct_messages);
    }
    if let Some(public_slug) = payload.public_slug {
        let normalized = public_slug.trim().to_ascii_lowercase();
        if !normalized.is_empty() {
            if !crate::features::artists::service::is_valid_public_slug(&normalized) {
                return Err(AppError::BadRequest("El enlace debe tener entre 3 y 40 caracteres: letras minúsculas, números o guiones; no puede comenzar ni terminar en guion".to_string()));
            }
            if !crate::features::artists::service::is_public_slug_available(&state.db, &normalized, Some(id)).await? {
                return Err(AppError::BadRequest("Ese enlace ya está en uso o no está disponible".to_string()));
            }
            active.public_slug = Set(Some(normalized));
        } else {
            active.public_slug = Set(None);
        }
    }

    let updated = active.update(&state.db).await?;
    Ok(Json(to_response(updated)))
}

// POST /api/users/me/artist-application
pub async fn apply_for_artist(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(payload): Json<ArtistApplicationDto>,
) -> Result<Json<UserResponse>, AppError> {
    if current_user.role != UserRole::Listener {
        return Err(AppError::BadRequest(
            "Solo las cuentas personales pueden solicitar el perfil de artista".to_string(),
        ));
    }
    let message = payload.message.trim();
    let creator_type =
        normalize_creator_type(payload.creator_type.as_deref().unwrap_or("MUSICIAN"))?;
    if message.chars().count() < 20 || message.chars().count() > 2000 {
        return Err(AppError::BadRequest(
            "La solicitud debe tener entre 20 y 2000 caracteres".to_string(),
        ));
    }

    let found = User::find_by_id(current_user.id)
        .one(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Usuario autenticado no encontrado".to_string()))?;
    if found.artist_application_status == "PENDING" {
        return Err(AppError::BadRequest(
            "Ya tienes una solicitud de artista pendiente".to_string(),
        ));
    }

    let mut active: model::ActiveModel = found.into();
    active.artist_application_status = Set("PENDING".to_string());
    active.artist_application_message = Set(Some(message.to_string()));
    active.creator_type = Set(creator_type.to_string());
    let updated = active.update(&state.db).await?;
    crate::features::notifications::service::notify_admins(
        &state.db,
        "APPROVAL_REQUIRED",
        "Nueva solicitud de artista",
        &format!(
            "{} solicita aprobación como {}.",
            updated.display_name, creator_type
        ),
        Some("ARTIST_APPLICATION"),
        Some(updated.id),
    )
    .await?;
    Ok(Json(to_response(updated)))
}

fn normalize_creator_type(raw: &str) -> Result<&'static str, AppError> {
    match raw.trim().to_ascii_uppercase().as_str() {
        "SINGER" | "CANTANTE" => Ok("SINGER"),
        "MUSICIAN" | "MÚSICO" | "MUSICO" => Ok("MUSICIAN"),
        "COMEDIAN" | "COMEDIANTE" => Ok("COMEDIAN"),
        "ACTOR" | "ACTRIZ" | "ACTOR/ACTRESS" => Ok("ACTOR"),
        "FILMMAKER" | "CINEASTA" => Ok("FILMMAKER"),
        "DANCER" | "BAILARÍN" | "BAILARIN" => Ok("DANCER"),
        "PODCASTER" => Ok("PODCASTER"),
        "CREATOR" | "CREADOR" => Ok("CREATOR"),
        "OTHER" | "OTRO" => Ok("OTHER"),
        _ => Err(AppError::BadRequest(
            "Tipo de creador no válido".to_string(),
        )),
    }
}

// DELETE /api/users/{id}
pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    current_user: CurrentUser,
) -> Result<StatusCode, AppError> {
    ensure_owner_or_admin(&current_user, Some(id))?;
    let res = User::delete_by_id(id).exec(&state.db).await?;
    if res.rows_affected == 0 {
        return Err(AppError::NotFound(format!("Usuario {} no encontrado", id)));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::{authorize_profile_update, validate_public_registration};
    use crate::features::catalog::{authz::CurrentUser, dto::UserRole};

    #[test]
    fn public_registration_rejects_privileged_roles() {
        assert!(validate_public_registration(Some(UserRole::Admin), None).is_err());
        assert!(validate_public_registration(Some(UserRole::Creator), None).is_err());
        assert!(validate_public_registration(Some(UserRole::Artist), None).is_err());
    }

    #[test]
    fn public_registration_rejects_paid_plans() {
        assert!(validate_public_registration(None, Some("PRO")).is_err());
    }

    #[test]
    fn public_registration_allows_listener_on_free_plan() {
        assert!(validate_public_registration(Some(UserRole::Listener), Some("FREE")).is_ok());
        assert!(validate_public_registration(None, None).is_ok());
    }

    #[test]
    fn profile_updates_are_limited_to_owner_and_admin() {
        let listener = CurrentUser {
            id: 7,
            role: UserRole::Listener,
        };
        let admin = CurrentUser {
            id: 9,
            role: UserRole::Admin,
        };

        assert!(authorize_profile_update(&listener, 7, false).is_ok());
        assert!(authorize_profile_update(&listener, 8, false).is_err());
        assert!(authorize_profile_update(&listener, 7, true).is_err());
        assert!(authorize_profile_update(&admin, 8, true).is_ok());
    }
}
