use axum::{
    Json,
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::Redirect,
};
use rand::Rng;
use redis::AsyncCommands;
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    error::AppError,
    features::{
        auth::{
            dto::{
                AuthTokenResponse, LoginChallengeResponse, LoginDto, OAuthCallbackQuery,
                Verify2FaDto,
            },
            oauth::{OAuthProvider, find_or_link_oauth_user},
        },
        catalog::{
            authz::{SessionData, session_redis_key},
            dto::UserRole,
        },
        users::{
            dto::UserResponse,
            model::{self, Entity as User},
        },
    },
    state::AppState,
};

const OTP_TTL_SECS: u64 = 300; // 5 minutos
const SESSION_TTL_SECS: u64 = 86_400; // 24 horas
const MAX_OTP_ATTEMPTS: u8 = 5;

#[derive(Debug, Serialize, Deserialize)]
pub struct TwoFactorChallenge {
    user_id: i32,
    role: UserRole,
    code: String,
    attempts: u8,
}

fn otp_redis_key(challenge_id: &str) -> String {
    format!("auth:2fa:{}", challenge_id)
}

fn generate_6_digit_code() -> String {
    let num: u32 = rand::random::<u32>() % 1_000_000;
    format!("{:06}", num)
}

// POST /api/auth/login -> Paso 1: valida contraseña y emite challenge 2FA
pub async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginDto>,
) -> Result<(StatusCode, Json<LoginChallengeResponse>), AppError> {
    let email = payload.email.trim().to_lowercase();
    let password = payload.password.trim();

    if email.is_empty() || password.is_empty() {
        return Err(AppError::BadRequest(
            "email y password son obligatorios".to_string(),
        ));
    }

    let user = User::find()
        .filter(model::Column::Email.eq(email))
        .one(&state.db)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let valid = user.password_hash.as_deref() == Some(password);
    if !valid {
        return Err(AppError::Unauthorized);
    }

    let role = role_from_db_str(&user.role);
    let challenge_id = Uuid::new_v4().to_string();
    let code = generate_6_digit_code();

    // En desarrollo lo registramos en log; en producción aquí llamas a tu servicio de email/SMS
    tracing::info!(user_id = user.id, challenge_id = %challenge_id, code = %code, "Código 2FA generado");

    let challenge: TwoFactorChallenge = TwoFactorChallenge {
        user_id: user.id,
        role,
        code,
        attempts: 0,
    };

    let serialized = serde_json::to_string(&challenge)
        .map_err(|e| AppError::Internal(format!("Error serializando 2FA: {}", e)))?;

    let mut conn = state.redis.clone();
    let _: () = conn
        .set_ex(otp_redis_key(&challenge_id), serialized, OTP_TTL_SECS)
        .await
        .map_err(|e| AppError::Internal(format!("Error guardando 2FA en Redis: {}", e)))?;

    Ok((
        StatusCode::ACCEPTED,
        Json(LoginChallengeResponse {
            requires_2fa: true,
            challenge_id,
            expires_in: OTP_TTL_SECS,
        }),
    ))
}

// POST /api/auth/verify-2fa -> Paso 2: verifica OTP y entrega Bearer token
pub async fn verify_2fa(
    State(state): State<AppState>,
    Json(payload): Json<Verify2FaDto>,
) -> Result<Json<AuthTokenResponse>, AppError> {
    let challenge_id = payload.challenge_id.trim();
    let code = payload.code.trim();

    if challenge_id.is_empty() || code.is_empty() {
        return Err(AppError::BadRequest(
            "challenge_id y code son obligatorios".to_string(),
        ));
    }

    let key = otp_redis_key(challenge_id);
    let mut conn = state.redis.clone();

    let raw: Option<String> = conn
        .get(&key)
        .await
        .map_err(|e| AppError::Internal(format!("Error leyendo 2FA en Redis: {}", e)))?;

    let raw_str = raw.ok_or(AppError::Unauthorized)?;
    let mut challenge: TwoFactorChallenge = serde_json::from_str(&raw_str)
        .map_err(|e| AppError::Internal(format!("Challenge 2FA corrupto: {}", e)))?;

    if challenge.attempts >= MAX_OTP_ATTEMPTS {
        let _: () = conn.del(&key).await.unwrap_or(());
        return Err(AppError::Unauthorized);
    }

    if challenge.code != code {
        challenge.attempts += 1;
        let updated = serde_json::to_string(&challenge)
            .map_err(|e| AppError::Internal(format!("Error serializando 2FA: {}", e)))?;
        let _: () = conn.set_ex(&key, updated, OTP_TTL_SECS).await.unwrap_or(());
        return Err(AppError::Unauthorized);
    }

    // Código válido: consumimos el challenge de un solo uso
    let _: () = conn.del(&key).await.unwrap_or(());

    let user = User::find_by_id(challenge.user_id)
        .one(&state.db)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let token = Uuid::new_v4().to_string();
    let session = SessionData {
        user_id: user.id,
        role: challenge.role.clone(),
    };

    let session_json = serde_json::to_string(&session)
        .map_err(|e| AppError::Internal(format!("Error serializando sesión: {}", e)))?;

    let _: () = conn
        .set_ex(session_redis_key(&token), session_json, SESSION_TTL_SECS)
        .await
        .map_err(|e| AppError::Internal(format!("Error guardando sesión en Redis: {}", e)))?;

    let public_slug = user.public_slug.clone();
    let artist_slug = crate::features::artists::service::artist_slug_for(&user);
    Ok(Json(AuthTokenResponse {
        access_token: token,
        token_type: "Bearer".to_string(),
        expires_in: SESSION_TTL_SECS,
        user: UserResponse {
            id: user.id,
            email: user.email,
            display_name: user.display_name,
            role: challenge.role,
            subscription_plan: user.subscription_plan,
            country: user.country,
            images: crate::features::catalog::dto::parse_images(&user.images),
            artist_bio: user.artist_bio,
            banner_image: user.banner_image,
            artist_application_status: user.artist_application_status,
            creator_type: user.creator_type,
            allow_direct_messages: user.allow_direct_messages,
            public_slug,
            artist_slug,
            followers_total: 0,
            uri: format!("app:user:{}", user.id),
        },
    }))
}

const OAUTH_STATE_TTL_SECS: u64 = 300;

#[derive(Debug, Deserialize)]
struct GoogleTokenResponse {
    access_token: String,
}

#[derive(Debug, Deserialize)]
struct GoogleUserInfo {
    sub: String,
    email: Option<String>,
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FtTokenResponse {
    access_token: String,
}

#[derive(Debug, Deserialize)]
struct FtUserInfo {
    id: i32,
    email: Option<String>,
    login: Option<String>,
}

fn percent_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 3);
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            _ => {
                out.push('%');
                out.push_str(&format!("{:02X}", b));
            }
        }
    }
    out
}

fn oauth_state_key(provider: &str, state_token: &str) -> String {
    format!("auth:oauth:state:{}:{}", provider, state_token)
}

fn role_from_db_str(raw: &str) -> UserRole {
    match raw.trim().to_lowercase().as_str() {
        "admin" => UserRole::Admin,
        "artist" => UserRole::Artist,
        "creator" => UserRole::Creator,
        _ => UserRole::Listener,
    }
}

async fn create_oauth_session_response(
    state: &AppState,
    user: model::Model,
) -> Result<Json<AuthTokenResponse>, AppError> {
    let role = role_from_db_str(&user.role);

    let token = Uuid::new_v4().to_string();
    let session = SessionData {
        user_id: user.id,
        role: role.clone(),
    };

    let session_json = serde_json::to_string(&session)
        .map_err(|e| AppError::Internal(format!("Error serializando sesión: {}", e)))?;

    let mut conn = state.redis.clone();
    let _: () = conn
        .set_ex(session_redis_key(&token), session_json, SESSION_TTL_SECS)
        .await
        .map_err(|e| AppError::Internal(format!("Error guardando sesión en Redis: {}", e)))?;

    let public_slug = user.public_slug.clone();
    let artist_slug = crate::features::artists::service::artist_slug_for(&user);
    Ok(Json(AuthTokenResponse {
        access_token: token,
        token_type: "Bearer".to_string(),
        expires_in: SESSION_TTL_SECS,
        user: UserResponse {
            id: user.id,
            email: user.email,
            display_name: user.display_name,
            role,
            subscription_plan: user.subscription_plan,
            country: user.country,
            images: crate::features::catalog::dto::parse_images(&user.images),
            artist_bio: user.artist_bio,
            banner_image: user.banner_image,
            artist_application_status: user.artist_application_status,
            creator_type: user.creator_type,
            allow_direct_messages: user.allow_direct_messages,
            public_slug,
            artist_slug,
            followers_total: 0,
            uri: format!("app:user:{}", user.id),
        },
    }))
}

// GET /api/auth/google -> Redirige a Google OAuth
pub async fn google_login(State(state): State<AppState>) -> Result<Redirect, AppError> {
    let oauth_state = Uuid::new_v4().to_string();
    let mut conn = state.redis.clone();
    let _: () = conn
        .set_ex(
            oauth_state_key("google", &oauth_state),
            "1",
            OAUTH_STATE_TTL_SECS,
        )
        .await
        .map_err(|e| AppError::Internal(format!("Error guardando state OAuth: {}", e)))?;

    let url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope=openid%20email%20profile&state={}",
        percent_encode(&state.config.google_client_id),
        percent_encode(&state.config.google_redirect_uri),
        percent_encode(&oauth_state),
    );

    Ok(Redirect::temporary(&url))
}

// GET /api/auth/google/callback -> Intercambia code, vincula/crea usuario y abre sesión Redis
pub async fn google_callback(
    State(state): State<AppState>,
    Query(query): Query<crate::features::auth::dto::OAuthCallbackQuery>,
) -> Result<Json<AuthTokenResponse>, AppError> {
    if query.error.is_some() {
        return Err(AppError::Unauthorized);
    }

    let code = query
        .code
        .filter(|c| !c.trim().is_empty())
        .ok_or(AppError::Unauthorized)?;
    let state_token = query
        .state
        .filter(|s| !s.trim().is_empty())
        .ok_or(AppError::Unauthorized)?;

    let mut conn = state.redis.clone();
    let key = oauth_state_key("google", &state_token);
    let exists: Option<String> = conn
        .get(&key)
        .await
        .map_err(|e| AppError::Internal(format!("Error leyendo state OAuth: {}", e)))?;
    if exists.is_none() {
        return Err(AppError::Unauthorized);
    }
    let _: () = conn.del(&key).await.unwrap_or(());

    let http = reqwest::Client::new();
    let form_body = format!(
        "code={}&client_id={}&client_secret={}&redirect_uri={}&grant_type=authorization_code",
        percent_encode(&code),
        percent_encode(&state.config.google_client_id),
        percent_encode(&state.config.google_client_secret),
        percent_encode(&state.config.google_redirect_uri),
    );

    let token_resp = http
        .post("https://oauth2.googleapis.com/token")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(form_body)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Error intercambiando token de Google: {}", e)))?;

    if !token_resp.status().is_success() {
        return Err(AppError::Unauthorized);
    }

    let token_data: GoogleTokenResponse = token_resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("JSON inválido de token de Google: {}", e)))?;

    let profile: GoogleUserInfo = http
        .get("https://openidconnect.googleapis.com/v1/userinfo")
        .bearer_auth(&token_data.access_token)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Error obteniendo perfil de Google: {}", e)))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("JSON inválido de perfil de Google: {}", e)))?;

    let user = crate::features::auth::oauth::find_or_link_oauth_user(
        &state.db,
        crate::features::auth::oauth::OAuthProvider::Google {
            sub: profile.sub,
            email: profile.email,
            display_name: profile.name,
        },
    )
    .await?;

    create_oauth_session_response(&state, user).await
}

// GET /api/auth/42 -> Redirige a Intra 42 OAuth
pub async fn ft_login(State(state): State<AppState>) -> Result<Redirect, AppError> {
    let oauth_state = Uuid::new_v4().to_string();
    let mut conn = state.redis.clone();
    let _: () = conn
        .set_ex(
            oauth_state_key("42", &oauth_state),
            "1",
            OAUTH_STATE_TTL_SECS,
        )
        .await
        .map_err(|e| AppError::Internal(format!("Error guardando state OAuth 42: {}", e)))?;

    let url = format!(
        "https://api.intra.42.fr/oauth/authorize?client_id={}&redirect_uri={}&response_type=code&state={}",
        percent_encode(&state.config.ft_client_id),
        percent_encode(&state.config.ft_redirect_uri),
        percent_encode(&oauth_state),
    );

    Ok(Redirect::temporary(&url))
}

// GET /api/auth/42/callback -> Intercambia code, vincula/crea usuario y abre sesión Redis
pub async fn ft_callback(
    State(state): State<AppState>,
    Query(query): Query<crate::features::auth::dto::OAuthCallbackQuery>,
) -> Result<Json<AuthTokenResponse>, AppError> {
    if query.error.is_some() {
        return Err(AppError::Unauthorized);
    }

    let code = query
        .code
        .filter(|c| !c.trim().is_empty())
        .ok_or(AppError::Unauthorized)?;
    let state_token = query
        .state
        .filter(|s| !s.trim().is_empty())
        .ok_or(AppError::Unauthorized)?;

    let mut conn = state.redis.clone();
    let key = oauth_state_key("42", &state_token);
    let exists: Option<String> = conn
        .get(&key)
        .await
        .map_err(|e| AppError::Internal(format!("Error leyendo state OAuth 42: {}", e)))?;
    if exists.is_none() {
        return Err(AppError::Unauthorized);
    }
    let _: () = conn.del(&key).await.unwrap_or(());

    let http = reqwest::Client::new();
    let form_body = format!(
        "grant_type=authorization_code&client_id={}&client_secret={}&code={}&redirect_uri={}",
        percent_encode(&state.config.ft_client_id),
        percent_encode(&state.config.ft_client_secret),
        percent_encode(&code),
        percent_encode(&state.config.ft_redirect_uri),
    );

    let token_resp = http
        .post("https://api.intra.42.fr/oauth/token")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(form_body)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Error intercambiando token de 42: {}", e)))?;

    if !token_resp.status().is_success() {
        return Err(AppError::Unauthorized);
    }

    let token_data: FtTokenResponse = token_resp
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("JSON inválido de token de 42: {}", e)))?;

    let profile: FtUserInfo = http
        .get("https://api.intra.42.fr/v2/me")
        .bearer_auth(&token_data.access_token)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Error obteniendo perfil de 42: {}", e)))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("JSON inválido de perfil de 42: {}", e)))?;

    let user = crate::features::auth::oauth::find_or_link_oauth_user(
        &state.db,
        crate::features::auth::oauth::OAuthProvider::Intra42 {
            id: profile.id,
            email: profile.email,
            login: profile.login,
        },
    )
    .await?;

    create_oauth_session_response(&state, user).await
}

#[derive(Debug, Serialize)]
pub struct LogoutResponse {
    pub logged_out: bool,
}

fn extract_bearer_token(headers: &HeaderMap) -> Option<&str> {
    let raw = headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?;
    let token = raw.strip_prefix("Bearer ")?.trim();
    if token.is_empty() { None } else { Some(token) }
}

// POST /api/auth/logout -> Invalida la sesión actual en Redis
pub async fn logout(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<LogoutResponse>, AppError> {
    let token = extract_bearer_token(&headers).ok_or(AppError::Unauthorized)?;

    let mut conn = state.redis.clone();
    let _: () = conn
        .del(session_redis_key(token))
        .await
        .map_err(|e| AppError::Internal(format!("Error eliminando sesión en Redis: {}", e)))?;

    Ok(Json(LogoutResponse { logged_out: true }))
}
