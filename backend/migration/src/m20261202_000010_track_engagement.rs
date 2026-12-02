use sea_orm_migration::prelude::*;

#[derive(DeriveMigrationName)]
pub struct Migration;

#[async_trait::async_trait]
impl MigrationTrait for Migration {
    async fn up(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .create_table(
                Table::create()
                    .table(TrackLikes::Table)
                    .if_not_exists()
                    .col(ColumnDef::new(TrackLikes::Id).big_integer().not_null().auto_increment().primary_key())
                    .col(ColumnDef::new(TrackLikes::TrackId).integer().not_null())
                    .col(ColumnDef::new(TrackLikes::UserId).integer().not_null())
                    .col(ColumnDef::new(TrackLikes::CreatedAt).timestamp().not_null().default(Expr::current_timestamp()))
                    .foreign_key(ForeignKey::create().name("fk_track_likes_track_id").from(TrackLikes::Table, TrackLikes::TrackId).to(Tracks::Table, Tracks::Id).on_delete(ForeignKeyAction::Cascade))
                    .foreign_key(ForeignKey::create().name("fk_track_likes_user_id").from(TrackLikes::Table, TrackLikes::UserId).to(Users::Table, Users::Id).on_delete(ForeignKeyAction::Cascade))
                    .index(Index::create().name("uq_track_likes_track_user").col(TrackLikes::TrackId).col(TrackLikes::UserId).unique())
                    .to_owned(),
            )
            .await?;

        manager
            .create_table(
                Table::create()
                    .table(TrackComments::Table)
                    .if_not_exists()
                    .col(ColumnDef::new(TrackComments::Id).integer().not_null().auto_increment().primary_key())
                    .col(ColumnDef::new(TrackComments::TrackId).integer().not_null())
                    .col(ColumnDef::new(TrackComments::UserId).integer().not_null())
                    .col(ColumnDef::new(TrackComments::Body).text().not_null())
                    .col(ColumnDef::new(TrackComments::CreatedAt).timestamp().not_null().default(Expr::current_timestamp()))
                    .col(ColumnDef::new(TrackComments::UpdatedAt).timestamp().not_null().default(Expr::current_timestamp()))
                    .foreign_key(ForeignKey::create().name("fk_track_comments_track_id").from(TrackComments::Table, TrackComments::TrackId).to(Tracks::Table, Tracks::Id).on_delete(ForeignKeyAction::Cascade))
                    .foreign_key(ForeignKey::create().name("fk_track_comments_user_id").from(TrackComments::Table, TrackComments::UserId).to(Users::Table, Users::Id).on_delete(ForeignKeyAction::Cascade))
                    .index(Index::create().name("idx_track_comments_track_created").col(TrackComments::TrackId).col(TrackComments::CreatedAt))
                    .to_owned(),
            )
            .await
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager.drop_table(Table::drop().table(TrackComments::Table).to_owned()).await?;
        manager.drop_table(Table::drop().table(TrackLikes::Table).to_owned()).await
    }
}

#[derive(DeriveIden)]
enum TrackLikes { Table, Id, TrackId, UserId, CreatedAt }
#[derive(DeriveIden)]
enum TrackComments { Table, Id, TrackId, UserId, Body, CreatedAt, UpdatedAt }
#[derive(DeriveIden)]
enum Tracks { Table, Id }
#[derive(DeriveIden)]
enum Users { Table, Id }
