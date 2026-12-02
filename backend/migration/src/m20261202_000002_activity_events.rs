use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ActivityEvents::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(ActivityEvents::Id)
                            .big_integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(ActivityEvents::EventType).string().not_null())
                    .col(ColumnDef::new(ActivityEvents::Provider).string().null())
                    .col(ColumnDef::new(ActivityEvents::Action).string().null())
                    .col(ColumnDef::new(ActivityEvents::UserId).integer().null())
                    .col(ColumnDef::new(ActivityEvents::TrackId).integer().null())
                    .col(
                        ColumnDef::new(ActivityEvents::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .index(
                        Index::create()
                            .name("idx_activity_events_type_created")
                            .col(ActivityEvents::EventType)
                            .col(ActivityEvents::CreatedAt),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(ActivityEvents::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum ActivityEvents {
    Table,
    Id,
    EventType,
    Provider,
    Action,
    UserId,
    TrackId,
    CreatedAt,
}
