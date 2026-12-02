use axum::{
    extract::{Multipart, State},
    http::StatusCode,
    Json,
};
use std::collections::HashSet;
use tempfile::tempdir;
use uuid::Uuid;

use crate::{
    audio::{convert_to_wav_16k, maybe_translate_text, run_whisper_cli},
    dto::{
        AssistantRequest, AssistantResponse, AudioTranscribeResponse, EmbedRequest, EmbedResponse,
        IngestDocRequest, IngestDocResponse, KnowledgeDoc, RagContextChunk, RagGenerateRequest,
        RagGenerateResponse, RagQueryRequest, RagQueryResponse, RecommendationRequest,
        RecommendationResponse, ScoredTrack, TrackItem,
    },
    rag::{embed_text, generate_answer, retrieve_top_docs, save_document},
    state::AppState,
};

pub async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok" }))
}

pub async fn assistant(
    State(state): State<AppState>,
    Json(payload): Json<AssistantRequest>,
) -> Result<Json<AssistantResponse>, (StatusCode, String)> {
    let context_text = if payload.context_docs.is_empty() {
        "Sin documentos extra.".to_string()
    } else {
        payload.context_docs.join("\n\n")
    };

    let prompt = format!(
        "Responde de forma clara y útil usando el contexto proporcionado.\n\nContexto:\n{}\n\nPregunta:\n{}",
        context_text, payload.question
    );

    let answer = generate_answer(
        &state.http,
        &state.ollama_base_url,
        &state.chat_model,
        prompt,
    )
    .await?;

    Ok(Json(AssistantResponse {
        answer,
        model: state.chat_model,
    }))
}

pub async fn recommendations(
    State(state): State<AppState>,
    Json(payload): Json<RecommendationRequest>,
) -> Json<RecommendationResponse> {
    let preferred_genres: HashSet<String> = payload
        .liked_tracks
        .iter()
        .filter_map(|t| t.genre.as_ref().map(|g| g.trim().to_lowercase()))
        .collect();

    let preferred_tags: HashSet<String> = payload
        .liked_tracks
        .iter()
        .flat_map(|t| t.tags.iter().map(|tag| tag.trim().to_lowercase()))
        .collect();

    let followed: HashSet<String> = payload
        .followed_artists
        .iter()
        .map(|a| a.trim().to_lowercase())
        .collect();

    let request_text = payload
        .request_text
        .as_deref()
        .unwrap_or_default()
        .to_lowercase();
    let mut scored: Vec<ScoredTrack> = payload
        .candidate_tracks
        .into_iter()
        .map(|track| {
            let mut score = 0;
            if let Some(ref g) = track.genre {
                if preferred_genres.contains(&g.trim().to_lowercase()) {
                    score += 3;
                }
            }
            for tag in &track.tags {
                if preferred_tags.contains(&tag.trim().to_lowercase()) {
                    score += 1;
                }
            }
            if track
                .artist
                .as_ref()
                .is_some_and(|artist| followed.contains(&artist.trim().to_lowercase()))
            {
                score += 2;
            }
            score += prompt_score(&track, &request_text);
            ScoredTrack { score, track }
        })
        .collect();

    scored.sort_by(|a, b| b.score.cmp(&a.score));
    scored.truncate(payload.limit);

    Json(RecommendationResponse {
        recommendations: scored,
        embed_model: state.embed_model,
    })
}

fn prompt_score(track: &TrackItem, request_text: &str) -> i32 {
    let request_terms = request_text
        .split(|character: char| !character.is_alphanumeric())
        .filter(|term| term.chars().count() > 2)
        .collect::<Vec<_>>();
    let searchable_text = format!(
        "{} {} {} {} {}",
        track.title,
        track.artist.as_deref().unwrap_or_default(),
        track.genre.as_deref().unwrap_or_default(),
        track.tags.join(" "),
        track.mood.as_deref().unwrap_or_default(),
    )
    .to_lowercase();
    let mut score = request_terms
        .iter()
        .filter(|term| searchable_text.contains(**term))
        .count() as i32
        * 2;
    let wants_to_learn = has_any_term(
        request_text,
        &[
            "learn", "learning", "study", "aprender", "estudiar", "curso",
        ],
    );
    let wants_to_listen = has_any_term(
        request_text,
        &[
            "listen",
            "listening",
            "hear",
            "music",
            "escuchar",
            "oir",
            "oír",
            "musica",
            "música",
        ],
    );
    let wants_to_watch = has_any_term(
        request_text,
        &[
            "watch",
            "watching",
            "see",
            "video",
            "film",
            "ver",
            "mirar",
            "pelicula",
            "película",
        ],
    );

    match track
        .media_kind
        .as_deref()
        .unwrap_or_default()
        .to_ascii_uppercase()
        .as_str()
    {
        "PODCAST" | "AUDIOBOOK" if wants_to_learn => score += 5,
        "AUDIO" | "PODCAST" | "AUDIOBOOK" if wants_to_listen => score += 4,
        "VIDEO" if wants_to_watch => score += 5,
        _ => {}
    }

    score
}

fn has_any_term(text: &str, terms: &[&str]) -> bool {
    text.split(|character: char| !character.is_alphanumeric())
        .any(|token| terms.contains(&token))
}

pub async fn ingest_document(
    State(state): State<AppState>,
    Json(payload): Json<IngestDocRequest>,
) -> Result<(StatusCode, Json<IngestDocResponse>), (StatusCode, String)> {
    let text_to_embed = format!("{}\n\n{}", payload.title.trim(), payload.content.trim());
    let embedding = embed_text(
        &state.http,
        &state.ollama_base_url,
        &state.embed_model,
        &text_to_embed,
    )
    .await?;

    let dimensions = embedding.len();
    let doc = KnowledgeDoc {
        id: payload.id.clone(),
        title: payload.title,
        content: payload.content,
        category: payload.category,
        embedding,
    };

    let mut conn = state.redis.clone();
    save_document(&mut conn, &doc).await?;

    Ok((
        StatusCode::CREATED,
        Json(IngestDocResponse {
            id: doc.id,
            dimensions,
            stored: true,
        }),
    ))
}

pub async fn query_rag(
    State(state): State<AppState>,
    Json(payload): Json<RagQueryRequest>,
) -> Result<Json<RagQueryResponse>, (StatusCode, String)> {
    let question_vec = embed_text(
        &state.http,
        &state.ollama_base_url,
        &state.embed_model,
        payload.question.trim(),
    )
    .await?;

    let mut conn = state.redis.clone();
    let (sources, retrieved_context) = retrieve_top_docs(
        &mut conn,
        &question_vec,
        payload.top_k,
        payload.category.as_deref(),
    )
    .await?;
    let context_block = if payload.context_docs.is_empty() {
        retrieved_context
    } else {
        format!("{retrieved_context}\n\nContexto operativo adicional:\n{}", payload.context_docs.join("\n\n"))
    };

    let prompt = format!(
        "Eres el asistente de soporte y conocimiento de Music Room. Responde de forma clara, breve y útil basándote en el contexto recuperado. Si el contexto no contiene la respuesta exacta, indícalo sin inventar datos.\n\nContexto:\n{}\n\nPregunta del usuario:\n{}",
        context_block, payload.question
    );

    let answer = generate_answer(
        &state.http,
        &state.ollama_base_url,
        &state.chat_model,
        prompt,
    )
    .await?;

    Ok(Json(RagQueryResponse {
        answer,
        sources,
        chat_model: state.chat_model,
        embed_model: state.embed_model,
    }))
}

pub async fn transcribe_audio(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<AudioTranscribeResponse>, (StatusCode, String)> {
    let mut audio_bytes: Option<Vec<u8>> = None;
    let mut filename = format!("{}.audio", Uuid::new_v4());
    let mut language: Option<String> = None;
    let mut translate_to: Option<String> = None;

    while let Some(field) = multipart.next_field().await.map_err(|e| {
        (
            StatusCode::BAD_REQUEST,
            format!("Error leyendo multipart: {e}"),
        )
    })? {
        let name = field.name().unwrap_or_default().to_string();
        match name.as_str() {
            "file" => {
                if let Some(fname) = field.file_name() {
                    if !fname.trim().is_empty() {
                        filename = fname.to_string();
                    }
                }
                let data = field.bytes().await.map_err(|e| {
                    (
                        StatusCode::BAD_REQUEST,
                        format!("Error leyendo archivo de audio: {e}"),
                    )
                })?;
                audio_bytes = Some(data.to_vec());
            }
            "language" => {
                let val = field.text().await.unwrap_or_default();
                if !val.trim().is_empty() {
                    language = Some(val);
                }
            }
            "translate_to" => {
                let val = field.text().await.unwrap_or_default();
                if !val.trim().is_empty() {
                    translate_to = Some(val);
                }
            }
            _ => {}
        }
    }

    let bytes = audio_bytes.ok_or_else(|| {
        (
            StatusCode::BAD_REQUEST,
            "Falta el campo multipart 'file'".to_string(),
        )
    })?;

    let dir = tempdir().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error creando directorio temporal: {e}"),
        )
    })?;

    let input_path = dir.path().join(&filename);
    let wav_path = dir.path().join("normalized_16k.wav");

    tokio::fs::write(&input_path, &bytes).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error guardando audio temporal: {e}"),
        )
    })?;

    convert_to_wav_16k(&input_path, &wav_path).await?;

    let (text, raw_output) = run_whisper_cli(
        &state.whisper_bin,
        &state.whisper_model_path,
        &wav_path,
        language.as_deref(),
    )
    .await?;

    let translation = maybe_translate_text(
        &state.http,
        &state.ollama_base_url,
        &state.chat_model,
        &text,
        translate_to.as_deref(),
    )
    .await?;

    Ok(Json(AudioTranscribeResponse {
        text,
        translation,
        raw_output,
    }))
}

pub async fn embed(
    State(state): State<AppState>,
    Json(req): Json<EmbedRequest>,
) -> Result<Json<EmbedResponse>, (StatusCode, String)> {
    let embedding = embed_text(
        &state.http,
        &state.ollama_base_url,
        &state.embed_model,
        &req.text,
    )
    .await?;

    Ok(Json(EmbedResponse { embedding }))
}

pub async fn rag_generate(
    State(state): State<AppState>,
    Json(req): Json<RagGenerateRequest>,
) -> Result<Json<RagGenerateResponse>, (StatusCode, String)> {
    let context_block = if req.contexts.is_empty() {
        "No hay documentos relevantes en la base de conocimiento.".to_string()
    } else {
        req.contexts
            .iter()
            .map(|c| {
                format!(
                    "[id: {} | título: {} | categoría: {}]\n{}",
                    c.id, c.title, c.category, c.content
                )
            })
            .collect::<Vec<_>>()
            .join("\n\n---\n\n")
    };

    let prompt = format!(
        "Responde a la pregunta del usuario usando ÚNICAMENTE el contexto proporcionado. Si la información no está en el contexto, dilo claramente sin inventar.\n\nContexto:\n{}\n\nPregunta:\n{}",
        context_block, req.question
    );

    let answer = generate_answer(
        &state.http,
        &state.ollama_base_url,
        &state.chat_model,
        prompt,
    )
    .await?;

    Ok(Json(RagGenerateResponse { answer }))
}

#[cfg(test)]
mod tests {
    use super::prompt_score;
    use crate::dto::TrackItem;
    use serde_json::json;

    fn track(title: &str, media_kind: &str) -> TrackItem {
        TrackItem {
            id: json!(1),
            title: title.to_string(),
            genre: None,
            artist: None,
            media_kind: Some(media_kind.to_string()),
            tags: Vec::new(),
            mood: None,
        }
    }

    #[test]
    fn learning_prompt_prioritizes_podcasts_and_matching_titles() {
        let podcast = track("Aprender fotografía", "PODCAST");
        let video = track("Paisajes", "VIDEO");
        let request = "Quiero aprender fotografía";

        assert_eq!(prompt_score(&podcast, request), 9);
        assert_eq!(prompt_score(&video, request), 0);
    }

    #[test]
    fn viewing_prompt_prioritizes_video() {
        let video = track("Cine documental", "VIDEO");
        let podcast = track("Cine documental", "PODCAST");

        assert!(
            prompt_score(&video, "Quiero ver cine documental")
                > prompt_score(&podcast, "Quiero ver cine documental")
        );
    }
}
