use sea_orm::sea_query::OnConflict;
use crate::entities::ai_rag_documents::{self, Entity as AiRagDocuments};

pub async fn upsert_rag_document(
    db: &DatabaseConnection,
    id: &str,
    title: &str,
    category: Option<&str>,
    content: &str,
    embedding: &[f32],
) -> Result<(), (StatusCode, String)> {
    let embedding_json = serde_json::to_string(embedding).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            format!("Error serializing embedding vector: {e}"),
        )
    })?;

    let active_model = ai_rag_documents::ActiveModel {
        id: Set(id.to_string()),
        title: Set(title.to_string()),
        category: Set(category.map(str::to_string)),
        content: Set(content.to_string()),
        embedding_json: Set(embedding_json),
    };

    AiRagDocuments::insert(active_model)
        .on_conflict(
            OnConflict::column(ai_rag_documents::Column::Id)
                .update_columns([
                    ai_rag_documents::Column::Title,
                    ai_rag_documents::Column::Category,
                    ai_rag_documents::Column::Content,
                    ai_rag_documents::Column::EmbeddingJson,
                ])
                .to_owned(),
        )
        .exec(db)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Error saving RAG document to MariaDB: {e}"),
            )
        })?;

    Ok(())
}