use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(AiRagDocuments::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(AiRagDocuments::Id)
                            .string_len(128)
                            .not_null()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(AiRagDocuments::Title).string_len(255).not_null())
                    .col(ColumnDef::new(AiRagDocuments::Category).string_len(100).not_null())
                    .col(ColumnDef::new(AiRagDocuments::Content).text().not_null())
                    .col(
                        ColumnDef::new(AiRagDocuments::EmbeddingJson)
                            .custom(Alias::new("LONGTEXT"))
                            .not_null(),
                    )
                    .col(
                        ColumnDef::new(AiRagDocuments::UpdatedAt)
                            .timestamp()
                            .default(Expr::current_timestamp())
                            .not_null(),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(AiRagDocuments::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum AiRagDocuments {
    Table,
    Id,
    Title,
    Category,
    Content,
    EmbeddingJson,
    UpdatedAt,
}