use axum::{
    extract::FromRequestParts,
    http::{header, request::Parts},
};
use redis::AsyncCommands;
use sea_orm::EntityTrait;
use serde::{Deserialize, Serialize};

use crate::{
    error::AppError,
    features::{catalog::dto::UserRole, users::model::Entity as User},
    state::AppState,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionData {
    pub user_id: i32,
    pub role: UserRole,
}

#[derive(Debug, Clone)]
pub struct CurrentUser {
    pub id: i32,
    pub role: UserRole,
}

#[derive(Debug, Clone)]
pub struct OptionalCurrentUser(pub Option<CurrentUser>);

pub fn session_redis_key(token: &str) -> String {
    format!("auth:session:{}", token)
}

pub fn user_role_from_db(raw: &str) -> UserRole {
    match raw.trim().to_ascii_lowercase().as_str() {
        "admin" => UserRole::Admin,
        "artist" => UserRole::Artist,
        "creator" => UserRole::Creator,
        _ => UserRole::Listener,
    }
}

pub fn user_role_to_db(role: &UserRole) -> &'static str {
    match role {
        UserRole::Listener => "listener",
        UserRole::Artist => "artist",
        UserRole::Creator => "creator",
        UserRole::Admin => "admin",
    }
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or(AppError::Unauthorized)?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .map(str::trim)
            .filter(|t| !t.is_empty())
            .ok_or(AppError::Unauthorized)?;

        let mut conn = state.redis.clone();
        let raw_json: Option<String> = conn
            .get(session_redis_key(token))
            .await
            .map_err(|e| AppError::Internal(format!("Error leyendo sesión en Redis: {}", e)))?;

        let json_str = raw_json.ok_or(AppError::Unauthorized)?;
        let session: SessionData = serde_json::from_str(&json_str)
            .map_err(|e| AppError::Internal(format!("Sesión corrupta en Redis: {}", e)))?;
        let user = User::find_by_id(session.user_id)
            .one(&state.db)
            .await?
            .ok_or(AppError::Unauthorized)?;

        Ok(CurrentUser {
            id: user.id,
            role: user_role_from_db(&user.role),
        })
    }
}

impl FromRequestParts<AppState> for OptionalCurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        if !parts.headers.contains_key(header::AUTHORIZATION) {
            return Ok(Self(None));
        }
        CurrentUser::from_request_parts(parts, state)
            .await
            .map(Some)
            .map(Self)
    }
}

pub fn ensure_artist_or_admin(user: &CurrentUser) -> Result<(), AppError> {
    match user.role {
        UserRole::Artist | UserRole::Admin => Ok(()),
        _ => Err(AppError::Forbidden(
            "Se requiere un perfil de ARTIST aprobado para esta acción".to_string(),
        )),
    }
}

pub fn ensure_admin(user: &CurrentUser) -> Result<(), AppError> {
    if user.role == UserRole::Admin {
        Ok(())
    } else {
        Err(AppError::Forbidden(
            "Se requiere rol ADMIN para esta acción".to_string(),
        ))
    }
}

pub fn ensure_owner_or_admin(user: &CurrentUser, owner_id: Option<i32>) -> Result<(), AppError> {
    if matches!(user.role, UserRole::Admin) {
        return Ok(());
    }

    match owner_id {
        Some(oid) if oid == user.id => Ok(()),
        _ => Err(AppError::Forbidden(
            "No tienes permisos sobre este recurso".to_string(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        CurrentUser, ensure_artist_or_admin, ensure_owner_or_admin, user_role_from_db,
        user_role_to_db,
    };
    use crate::features::catalog::dto::UserRole;

    #[test]
    fn database_role_names_round_trip() {
        for role in [
            UserRole::Listener,
            UserRole::Artist,
            UserRole::Creator,
            UserRole::Admin,
        ] {
            assert_eq!(user_role_from_db(user_role_to_db(&role)), role);
        }
        assert_eq!(user_role_from_db("user"), UserRole::Listener);
    }

    #[test]
    fn only_approved_artist_roles_can_publish_content() {
        for role in [UserRole::Listener, UserRole::Creator] {
            assert!(ensure_artist_or_admin(&CurrentUser { id: 1, role }).is_err());
        }
        for role in [UserRole::Artist, UserRole::Admin] {
            assert!(ensure_artist_or_admin(&CurrentUser { id: 1, role }).is_ok());
        }
    }

    #[test]
    fn resource_writes_require_the_owner_or_an_admin() {
        for role in [UserRole::Listener, UserRole::Artist, UserRole::Creator] {
            let user = CurrentUser { id: 7, role };
            assert!(ensure_owner_or_admin(&user, Some(7)).is_ok());
            assert!(ensure_owner_or_admin(&user, Some(8)).is_err());
            assert!(ensure_owner_or_admin(&user, None).is_err());
        }

        let admin = CurrentUser {
            id: 1,
            role: UserRole::Admin,
        };
        assert!(ensure_owner_or_admin(&admin, None).is_ok());
    }
}
