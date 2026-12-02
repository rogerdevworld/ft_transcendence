use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .add_column(
                        ColumnDef::new(Users::CreatorType)
                            .string()
                            .not_null()
                            .default("MUSICIAN"),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_table(
                Table::create()
                    .table(Notifications::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(Notifications::Id)
                            .integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(Notifications::RecipientId)
                            .integer()
                            .not_null(),
                    )
                    .col(ColumnDef::new(Notifications::Kind).string().not_null())
                    .col(ColumnDef::new(Notifications::Title).string().not_null())
                    .col(ColumnDef::new(Notifications::Body).text().not_null())
                    .col(ColumnDef::new(Notifications::ResourceType).string().null())
                    .col(ColumnDef::new(Notifications::ResourceId).integer().null())
                    .col(
                        ColumnDef::new(Notifications::ReadAt)
                            .timestamp_with_time_zone()
                            .null(),
                    )
                    .col(
                        ColumnDef::new(Notifications::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_notifications_recipient_id")
                            .from(Notifications::Table, Notifications::RecipientId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .index(
                        Index::create()
                            .name("idx_notifications_recipient_unread")
                            .col(Notifications::RecipientId)
                            .col(Notifications::ReadAt)
                            .col(Notifications::CreatedAt),
                    )
                    .to_owned(),
            )
            .await?;

        manager
            .create_table(
                Table::create()
                    .table(CreatorEvents::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(CreatorEvents::Id)
                            .integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(
                        ColumnDef::new(CreatorEvents::OwnerId)
                            .integer()
                            .not_null(),
                    )
                    .col(ColumnDef::new(CreatorEvents::Title).string().not_null())
                    .col(ColumnDef::new(CreatorEvents::Description).text().null())
                    .col(ColumnDef::new(CreatorEvents::EventType).string().not_null())
                    .col(ColumnDef::new(CreatorEvents::Venue).string().not_null())
                    .col(ColumnDef::new(CreatorEvents::StartsAt).timestamp_with_time_zone().not_null())
                    .col(ColumnDef::new(CreatorEvents::EndsAt).timestamp_with_time_zone().not_null())
                    .col(ColumnDef::new(CreatorEvents::Status).string().not_null())
                    .col(ColumnDef::new(CreatorEvents::ModerationNote).text().null())
                    .col(
                        ColumnDef::new(CreatorEvents::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .col(
                        ColumnDef::new(CreatorEvents::UpdatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_creator_events_owner_id")
                            .from(CreatorEvents::Table, CreatorEvents::OwnerId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .index(
                        Index::create()
                            .name("idx_creator_events_status_start")
                            .col(CreatorEvents::Status)
                            .col(CreatorEvents::StartsAt),
                    )
                    .index(
                        Index::create()
                            .name("idx_creator_events_owner_start")
                            .col(CreatorEvents::OwnerId)
                            .col(CreatorEvents::StartsAt),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(CreatorEvents::Table).to_owned())
            .await?;
        manager
            .drop_table(Table::drop().table(Notifications::Table).to_owned())
            .await?;
        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .drop_column(Users::CreatorType)
                    .to_owned(),
            )
            .await
    }
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Id,
    CreatorType,
}

#[derive(DeriveIden)]
enum Notifications {
    Table,
    Id,
    RecipientId,
    Kind,
    Title,
    Body,
    ResourceType,
    ResourceId,
    ReadAt,
    CreatedAt,
}

#[derive(DeriveIden)]
enum CreatorEvents {
    Table,
    Id,
    OwnerId,
    Title,
    Description,
    EventType,
    Venue,
    StartsAt,
    EndsAt,
    Status,
    ModerationNote,
    CreatedAt,
    UpdatedAt,
}
