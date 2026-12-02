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
                    .add_column(
                        ColumnDef::new(Tracks::IsPpv)
                            .boolean()
                            .not_null()
                            .default(false),
                    )
                    .add_column(ColumnDef::new(Tracks::PriceCents).integer().null())
                    .to_owned(),
            )
            .await?;

        manager
            .create_table(
                Table::create()
                    .table(LiveStreams::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(LiveStreams::Id)
                            .integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(LiveStreams::OwnerId).integer().not_null())
                    .col(ColumnDef::new(LiveStreams::Title).string().not_null())
                    .col(ColumnDef::new(LiveStreams::Description).text().null())
                    .col(ColumnDef::new(LiveStreams::PlaybackUrl).text().null())
                    .col(
                        ColumnDef::new(LiveStreams::Status)
                            .string()
                            .not_null()
                            .default("SCHEDULED"),
                    )
                    .col(ColumnDef::new(LiveStreams::ScheduledAt).timestamp().null())
                    .col(ColumnDef::new(LiveStreams::StartedAt).timestamp().null())
                    .col(ColumnDef::new(LiveStreams::EndedAt).timestamp().null())
                    .col(
                        ColumnDef::new(LiveStreams::IsPpv)
                            .boolean()
                            .not_null()
                            .default(false),
                    )
                    .col(ColumnDef::new(LiveStreams::PriceCents).integer().null())
                    .col(
                        ColumnDef::new(LiveStreams::CreatedAt)
                            .timestamp()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(LiveStreams::UpdatedAt)
                            .timestamp()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_live_streams_owner_id")
                            .from(LiveStreams::Table, LiveStreams::OwnerId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .index(
                        Index::create()
                            .name("idx_live_streams_status_schedule")
                            .col(LiveStreams::Status)
                            .col(LiveStreams::ScheduledAt),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(LiveStreams::Table).to_owned())
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(Tracks::Table)
                    .drop_column(Tracks::PriceCents)
                    .drop_column(Tracks::IsPpv)
                    .to_owned(),
            )
            .await
    }
}

#[derive(DeriveIden)]
enum Tracks {
    Table,
    IsPpv,
    PriceCents,
}

#[derive(DeriveIden)]
enum LiveStreams {
    Table,
    Id,
    OwnerId,
    Title,
    Description,
    PlaybackUrl,
    Status,
    ScheduledAt,
    StartedAt,
    EndedAt,
    IsPpv,
    PriceCents,
    CreatedAt,
    UpdatedAt,
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Id,
}
