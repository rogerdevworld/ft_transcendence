use axum::{Json, extract::State, http::StatusCode};
use sea_orm::{ColumnTrait, DatabaseConnection, DbErr, EntityTrait, QueryFilter};
use serde_json::Value;

use crate::features::{
    analytics::handlers::record_activity,
    artists::service::list_following,
    catalog::authz::OptionalCurrentUser,
    tracks::model::{Column as TrackColumn, Entity as Track},
};
use crate::state::AppState;

use super::dto::{
    AiRagQueryPayload, AiRecommendationPayload, ClientIngestDoc, ClientRagQuery,
    ClientRecommendationRequest,
};

async fn load_published_candidates(db: &DatabaseConnection) -> Result<Vec<Value>, DbErr> {
    Ok(Track::find()
        .filter(TrackColumn::Status.eq("PUBLISHED"))
        .all(db)
        .await?
        .into_iter()
        .map(|item| {
            serde_json::json!({
                "id": item.id,
                "title": item.title,
                "artist": item.artist,
                "media_kind": item.media_kind,
                "genre": null,
                "tags": [],
                "mood": null,
            })
        })
        .collect())
}

pub async fn ask_assistant(
    State(state): State<AppState>,
    // _user: CurrentUser,
    Json(payload): Json<ClientRagQuery>,
) -> Result<Json<Value>, (StatusCode, String)> {
    let question = payload.question.trim();
    if question.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "La pregunta (question) es obligatoria".to_string(),
        ));
    }

    let body = AiRagQueryPayload {
        question,
        top_k: payload.top_k.unwrap_or(3),
        category: payload.category.as_deref(),
    };

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("AI_SERVICE"),
        Some("RAG_QUERY"),
        None,
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar el uso de AI_SERVICE: {error}"),
        )
    })?;
    let resp = state
        .http
        .post(format!("{}/rag/query", state.ai_service_url))
        .json(&body)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error conectando con ai-service: {e}"),
            )
        })?;

    let status = resp.status();
    let json_val: Value = resp.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta inválida de ai-service: {e}"),
        )
    })?;

    if !status.is_success() {
        return Err((status, json_val.to_string()));
    }

    Ok(Json(json_val))
}

pub async fn index_knowledge_doc(
    State(state): State<AppState>,
    // _user: CurrentUser,
    Json(payload): Json<ClientIngestDoc>,
) -> Result<(StatusCode, Json<Value>), (StatusCode, String)> {
    if payload.id.trim().is_empty()
        || payload.title.trim().is_empty()
        || payload.content.trim().is_empty()
    {
        return Err((
            StatusCode::BAD_REQUEST,
            "id, title y content son obligatorios".to_string(),
        ));
    }

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("AI_SERVICE"),
        Some("DOCUMENT_INGEST"),
        None,
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar el uso de AI_SERVICE: {error}"),
        )
    })?;
    let resp = state
        .http
        .post(format!("{}/rag/documents", state.ai_service_url))
        .json(&payload)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error conectando con ai-service: {e}"),
            )
        })?;

    let status = resp.status();
    let json_val: Value = resp.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta inválida de ai-service: {e}"),
        )
    })?;

    if !status.is_success() {
        return Err((status, json_val.to_string()));
    }

    Ok((StatusCode::CREATED, Json(json_val)))
}

pub async fn get_my_recommendations(
    State(state): State<AppState>,
) -> Result<Json<Value>, (StatusCode, String)> {
    let candidate_tracks = load_published_candidates(&state.db)
        .await
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("No se pudo cargar el catálogo para recomendar: {error}"),
            )
        })?;
    let payload = AiRecommendationPayload {
        request_text: None,
        liked_tracks: Vec::new(),
        followed_artists: Vec::new(),
        candidate_tracks,
        limit: 10,
    };

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("AI_SERVICE"),
        Some("RECOMMENDATIONS"),
        None,
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar el uso de AI_SERVICE: {error}"),
        )
    })?;
    let resp = state
        .http
        .post(format!("{}/recommendations", state.ai_service_url))
        .json(&payload)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error llamando a /recommendations: {e}"),
            )
        })?;

    let status = resp.status();
    let json_val: Value = resp.json().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta inválida de /recommendations: {e}"),
        )
    })?;

    if !status.is_success() {
        return Err((status, json_val.to_string()));
    }

    Ok(Json(json_val))
}

pub async fn recommend_for_prompt(
    State(state): State<AppState>,
    current_user: OptionalCurrentUser,
    Json(request): Json<ClientRecommendationRequest>,
) -> Result<Json<Value>, (StatusCode, String)> {
    let request_text = request.request_text.trim();
    if request_text.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            "Describe qué quieres aprender, escuchar o ver.".to_string(),
        ));
    }

    let followed_artists = if let Some(user) = current_user.0.as_ref() {
        list_following(&state.db, user.id)
            .await
            .map_err(|error| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    format!("No se pudieron cargar los artistas seguidos: {error}"),
                )
            })?
            .into_iter()
            .map(|artist| artist.display_name)
            .collect()
    } else {
        Vec::new()
    };

    let candidate_tracks = load_published_candidates(&state.db)
        .await
        .map_err(|error| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("No se pudo cargar el catálogo para recomendar: {error}"),
            )
        })?;

    let payload = AiRecommendationPayload {
        request_text: Some(request_text.to_string()),
        liked_tracks: Vec::new(),
        followed_artists,
        candidate_tracks,
        limit: request.limit.unwrap_or(8).clamp(1, 20),
    };

    record_activity(
        &state.db,
        "EXTERNAL_API",
        Some("AI_SERVICE"),
        Some("PROMPT_RECOMMENDATION"),
        current_user.0.as_ref().map(|user| user.id),
        None,
    )
    .await
    .map_err(|error| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("No se pudo registrar la recomendación de IA: {error}"),
        )
    })?;
    let resp = state
        .http
        .post(format!("{}/recommendations", state.ai_service_url))
        .json(&payload)
        .send()
        .await
        .map_err(|error| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error llamando a las recomendaciones de IA: {error}"),
            )
        })?;
    let status = resp.status();
    let json_val: Value = resp.json().await.map_err(|error| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta inválida de las recomendaciones de IA: {error}"),
        )
    })?;
    if !status.is_success() {
        return Err((status, json_val.to_string()));
    }
    Ok(Json(json_val))
}
