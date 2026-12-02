use axum::{Json, extract::State, http::StatusCode};
use serde_json::Value;

// Ajusta esta importación a la ruta real de tu extractor CurrentUser:
// use crate::extractors::CurrentUser;
use crate::features::analytics::handlers::record_activity;
use crate::state::AppState;

use super::dto::{AiRagQueryPayload, AiRecommendationPayload, ClientIngestDoc, ClientRagQuery};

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
    // user: CurrentUser,
) -> Result<Json<Value>, (StatusCode, String)> {
    // Aquí puedes consultar en `state.db` los gustos, seguimientos y pistas candidatas
    // del usuario autenticado antes de llamar a `ai-service`.
    let payload = AiRecommendationPayload {
        liked_tracks: Vec::new(),
        followed_artists: Vec::new(),
        candidate_tracks: Vec::new(),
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
