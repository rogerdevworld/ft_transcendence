use axum::http::StatusCode;
use redis::{AsyncCommands, aio::ConnectionManager};
use serde_json::Value;

use crate::dto::{
    KnowledgeDoc, OllamaEmbedRequest, OllamaEmbedResponse, OllamaGenerateRequest,
    OllamaGenerateResponse, RetrievedSource,
};

pub const RAG_DOC_PREFIX: &str = "rag:doc:";

fn ollama_error(status: reqwest::StatusCode, body: &str, action: &str) -> (StatusCode, String) {
    let detail = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|value| value.get("error")?.as_str().map(str::to_string))
        .unwrap_or_else(|| body.trim().to_string());
    let detail = if detail.is_empty() {
        "sin detalle de error".to_string()
    } else {
        detail
    };
    (
        StatusCode::BAD_GATEWAY,
        format!("Ollama respondió HTTP {status} al {action}: {detail}"),
    )
}

pub async fn embed_text(
    http: &reqwest::Client,
    ollama_base_url: &str,
    embed_model: &str,
    text: &str,
) -> Result<Vec<f32>, (StatusCode, String)> {
    let resp = http
        .post(format!("{}/api/embed", ollama_base_url))
        .json(&OllamaEmbedRequest {
            model: embed_model,
            input: text,
        })
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error pidiendo embedding a Ollama: {e}"),
            )
        })?;

    let status = resp.status();
    let body = resp.text().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("No se pudo leer la respuesta de embedding de Ollama: {e}"),
        )
    })?;
    if !status.is_success() {
        return Err(ollama_error(status, &body, "generar embeddings"));
    }
    let parsed: OllamaEmbedResponse = serde_json::from_str(&body).map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!(
                "Respuesta de embedding inválida (HTTP {status}, modelo {embed_model}): {e}. Cuerpo: {}",
                body.chars().take(400).collect::<String>()
            ),
        )
    })?;

    parsed.embeddings.into_iter().next().or_else(|| {
        (!parsed.embedding.is_empty()).then_some(parsed.embedding)
    }).ok_or_else(|| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Ollama no devolvió ningún vector para el modelo {embed_model}. Cuerpo: {}", body.chars().take(400).collect::<String>()),
        )
    })
}

pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.is_empty() || b.is_empty() || a.len() != b.len() {
        return 0.0;
    }

    let mut dot = 0.0_f32;
    let mut norm_a = 0.0_f32;
    let mut norm_b = 0.0_f32;

    for (x, y) in a.iter().zip(b.iter()) {
        dot += x * y;
        norm_a += x * x;
        norm_b += y * y;
    }

    let denom = norm_a.sqrt() * norm_b.sqrt();
    if denom == 0.0 {
        0.0
    } else {
        dot / denom
    }
}

pub async fn save_document(
    conn: &mut ConnectionManager,
    doc: &KnowledgeDoc,
) -> Result<(), (StatusCode, String)> {
    let json_val = serde_json::to_string(doc).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error serializando doc: {e}"),
        )
    })?;

    let key = format!("{}{}", RAG_DOC_PREFIX, doc.id);
    let _: () = conn.set(&key, json_val).await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error guardando doc en Redis: {e}"),
        )
    })?;

    Ok(())
}

pub async fn retrieve_top_docs(
    conn: &mut ConnectionManager,
    question_vec: &[f32],
    top_k: usize,
    category: Option<&str>,
) -> Result<(Vec<RetrievedSource>, String), (StatusCode, String)> {
    let keys: Vec<String> = redis::cmd("KEYS")
        .arg(format!("{}*", RAG_DOC_PREFIX))
        .query_async(conn)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error leyendo claves RAG: {e}"),
            )
        })?;

    let mut scored_docs: Vec<(f32, KnowledgeDoc)> = Vec::new();

    for key in keys {
        let raw: Option<String> = conn.get(&key).await.map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error leyendo doc RAG: {e}"),
            )
        })?;

        if let Some(json_str) = raw {
            if let Ok(doc) = serde_json::from_str::<KnowledgeDoc>(&json_str) {
                if let Some(cat) = category {
                    if doc.category.as_deref() != Some(cat) {
                        continue;
                    }
                }
                let score = cosine_similarity(question_vec, &doc.embedding);
                scored_docs.push((score, doc));
            }
        }
    }

    scored_docs.sort_by(|a, b| b.0.total_cmp(&a.0));
    scored_docs.truncate(top_k);

    let sources: Vec<RetrievedSource> = scored_docs
        .iter()
        .map(|(score, doc)| RetrievedSource {
            id: doc.id.clone(),
            title: doc.title.clone(),
            score: *score,
        })
        .collect();

    let context_block = if scored_docs.is_empty() {
        "No hay documentos relevantes en el almacén.".to_string()
    } else {
        scored_docs
            .iter()
            .map(|(score, doc)| {
                format!(
                    "[Doc: {} | Similitud: {:.2}]\n{}\n{}",
                    doc.title, score, doc.title, doc.content
                )
            })
            .collect::<Vec<_>>()
            .join("\n\n---\n\n")
    };

    Ok((sources, context_block))
}

pub async fn generate_answer(
    http: &reqwest::Client,
    ollama_base_url: &str,
    chat_model: &str,
    prompt: String,
) -> Result<String, (StatusCode, String)> {
    let resp = http
        .post(format!("{}/api/generate", ollama_base_url))
        .json(&OllamaGenerateRequest {
            model: chat_model,
            prompt,
            stream: false,
        })
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::BAD_GATEWAY,
                format!("Error llamando a Ollama: {e}"),
            )
        })?;

    let status = resp.status();
    let body = resp.text().await.map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("No se pudo leer la respuesta de Ollama: {e}"),
        )
    })?;
    if !status.is_success() {
        return Err(ollama_error(status, &body, "generar una respuesta"));
    }
    let parsed: OllamaGenerateResponse = serde_json::from_str(&body).map_err(|e| {
        (
            StatusCode::BAD_GATEWAY,
            format!("Respuesta inválida de Ollama: {e}"),
        )
    })?;

    Ok(parsed.response)
}
