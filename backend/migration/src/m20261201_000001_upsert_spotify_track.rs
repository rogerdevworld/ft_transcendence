use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ExternalTracks::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(ExternalTracks::Id)
                            .big_integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(ExternalTracks::Provider).string_len(32).not_null())
                    .col(ColumnDef::new(ExternalTracks::ExternalId).string_len(128).not_null())
                    .col(ColumnDef::new(ExternalTracks::Title).string_len(255).not_null())
                    .col(ColumnDef::new(ExternalTracks::Artists).string_len(512).not_null())
                    .col(ColumnDef::new(ExternalTracks::AlbumTitle).string_len(255).null())
                    .col(ColumnDef::new(ExternalTracks::CoverUrl).string_len(512).null())
                    .col(ColumnDef::new(ExternalTracks::ExternalUrl).string_len(512).null())
                    .col(ColumnDef::new(ExternalTracks::Isrc).string_len(32).null())
                    .col(ColumnDef::new(ExternalTracks::DurationSecs).big_integer().not_null())
                    .col(ColumnDef::new(ExternalTracks::Popularity).integer().null())
                    .col(ColumnDef::new(ExternalTracks::LocalAlbumId).big_integer().null())
                    .to_owned(),
            )
            .await?;

        manager
            .create_index(
                Index::create()
                    .name("idx_external_tracks_provider_external_id")
                    .table(ExternalTracks::Table)
                    .col(ExternalTracks::Provider)
                    .col(ExternalTracks::ExternalId)
                    .unique()
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(ExternalTracks::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum ExternalTracks {
    Table,
    Id,
    Provider,
    ExternalId,
    Title,
    Artists,
    AlbumTitle,
    CoverUrl,
    ExternalUrl,
    Isrc,
    DurationSecs,
    Popularity,
    LocalAlbumId,
}