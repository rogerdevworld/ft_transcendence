use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Tracks::Table)
                    .add_column(ColumnDef::new(Tracks::AlbumId).integer().null())
                    .add_column(
                        ColumnDef::new(Tracks::Status)
                            .string()
                            .not_null()
                            .default("PUBLISHED"),
                    )
                    .add_column(ColumnDef::new(Tracks::OwnerId).integer().null())
                    .add_column(ColumnDef::new(Tracks::Images).text().null())
                    .add_column(ColumnDef::new(Tracks::LyricsJson).text().null())
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Tracks::Table)
                    .drop_column(Tracks::AlbumId)
                    .drop_column(Tracks::Status)
                    .drop_column(Tracks::OwnerId)
                    .drop_column(Tracks::Images)
                    .drop_column(Tracks::LyricsJson)
                    .to_owned(),
            )
            .await
    }
}

#[derive(Iden)]
enum Tracks {
    Table,
    AlbumId,
    Status,
    OwnerId,
    Images,
    LyricsJson,
}