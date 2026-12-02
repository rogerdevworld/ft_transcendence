use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(ArtistFollows::Table)
                    .if_not_exists()
                    .col(
                        ColumnDef::new(ArtistFollows::Id)
                            .integer()
                            .not_null()
                            .auto_increment()
                            .primary_key(),
                    )
                    .col(ColumnDef::new(ArtistFollows::FollowerId).integer().not_null())
                    .col(ColumnDef::new(ArtistFollows::ArtistId).integer().not_null())
                    .col(
                        ColumnDef::new(ArtistFollows::CreatedAt)
                            .timestamp_with_time_zone()
                            .not_null()
                            .default(Expr::current_timestamp()),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_artist_follows_follower")
                            .from(ArtistFollows::Table, ArtistFollows::FollowerId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .foreign_key(
                        ForeignKey::create()
                            .name("fk_artist_follows_artist")
                            .from(ArtistFollows::Table, ArtistFollows::ArtistId)
                            .to(Users::Table, Users::Id)
                            .on_delete(ForeignKeyAction::Cascade),
                    )
                    .index(
                        Index::create()
                            .name("uq_artist_follows_pair")
                            .col(ArtistFollows::FollowerId)
                            .col(ArtistFollows::ArtistId)
                            .unique(),
                    )
                    .index(
                        Index::create()
                            .name("idx_artist_follows_artist")
                            .col(ArtistFollows::ArtistId),
                    )
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .drop_table(Table::drop().table(ArtistFollows::Table).to_owned())
            .await
    }
}

#[derive(DeriveIden)]
enum ArtistFollows {
    Table,
    Id,
    FollowerId,
    ArtistId,
    CreatedAt,
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Id,
}
