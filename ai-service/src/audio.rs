use axum::http::StatusCode;
use std::path::Path;
use tokio::process::Command;

use crate::rag::generate_answer;

pub async fn convert_to_wav_16k(input_path: &Path, wav_path: &Path) -> Result<(), (StatusCode, String)> {
    let status = Command::new("ffmpeg")
        .args([
            "-y",
            "-i",
            input_path.to_str().unwrap_or_default(),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            wav_path.to_str().unwrap_or_default(),
        ])
        .output()
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("No se pudo ejecutar ffmpeg: {e}"),
            )
        })?;

    if !status.status.success() {
        let stderr = String::from_utf8_lossy(&status.stderr);
        return Err((
            StatusCode::BAD_REQUEST,
            format!("Error convirtiendo audio con ffmpeg: {stderr}"),
        ));
    }

    Ok(())
}

pub async fn run_whisper_cli(
    whisper_bin: &str,
    model_path: &str,
    wav_path: &Path,
    language: Option<&str>,
) -> Result<(String, String), (StatusCode, String)> {
    let mut cmd = Command::new(whisper_bin);
    cmd.args(["-m", model_path, "-f", wav_path.to_str().unwrap_or_default(), "-nt"]);

    if let Some(lang) = language.map(str::trim).filter(|l| !l.is_empty()) {
        cmd.args(["-l", lang]);
    }

    let output = cmd.output().await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error ejecutando whisper-cli: {e}"),
        )
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err((
            StatusCode::BAD_GATEWAY,
            format!("whisper-cli falló: {stderr}"),
        ));
    }

    let raw_output = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let text = raw_output
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join(" ");

    Ok((text, raw_output))
}

pub async fn maybe_translate_text(
    http: &reqwest::Client,
    ollama_base_url: &str,
    chat_model: &str,
    text: &str,
    translate_to: Option<&str>,
) -> Result<Option<String>, (StatusCode, String)> {
    let Some(target_lang) = translate_to.map(str::trim).filter(|l| !l.is_empty()) else {
        return Ok(None);
    };

    if text.trim().is_empty() {
        return Ok(Some(String::new()));
    }

    let prompt = format!(
        "Traduce el siguiente texto al idioma '{}' de forma natural y fiel al significado original. Devuelve solo la traducción:\n\n{}",
        target_lang, text
    );

    let translated = generate_answer(http, ollama_base_url, chat_model, prompt).await?;
    Ok(Some(translated.trim().to_string()))
}