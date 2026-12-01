use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(Albums::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(Albums::Id)
                            .integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(Albums::Title).string().not_null())
                    .col(ColumnDef::new(Albums::Artist).string().not_null())
                    .col(ColumnDef::new(Albums::OwnerId).integer().null())
                    .col(
                        ColumnDef::new(Albums::Status)
                            .string()
                            .not_null()
                            .default("PUBLISHED"),
                    )
                    .col(ColumnDef::new(Albums::ModerationNote).text().null())
                    .col(ColumnDef::new(Albums::Images).text().null())
                    .col(
                        ColumnDef::new(Albums::CreatedAt)
                            .timestamp()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_albums_owner_id")
                            .from(Albums::Table, Albums::OwnerId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::SetNull)
                            .on_update(ForeignKeyAction::NoAction),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(Albums::Table).to_owned())
            .await
    }
}

#[derive(Iden)]
enum Albums {
    Table,
    Id,
    Title,
    Artist,
    OwnerId,
    Status,
    ModerationNote,
    Images,
    CreatedAt,
}

#[derive(Iden)]
enum Users {
    Table,
    Id,
}