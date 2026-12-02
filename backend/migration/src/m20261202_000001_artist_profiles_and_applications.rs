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
                    .add_column(ColumnDef::new(Users::ArtistBio).text().null())
                    .add_column(ColumnDef::new(Users::BannerImage).text().null())
                    .add_column(
                        ColumnDef::new(Users::ArtistApplicationStatus)
                            .string()
                            .not_null()
                            .default("NONE"),
                    )
                    .add_column(ColumnDef::new(Users::ArtistApplicationMessage).text().null())
                    .to_owned(),
            )
            .await?;

        manager
            .execute(
                Query::update()
                    .table(Users::Table)
                    .value(Users::ArtistApplicationStatus, "APPROVED")
                    .and_where(
                        Expr::col(Users::Role)
                            .eq("ARTIST")
                            .or(Expr::col(Users::Role).eq("artist")),
                    )
                    .to_owned(),
            )
            .await?;

        Ok(())
    }

    async fn down(&self, manager: &SchemaManager) -> Result<(), DbErr> {
        manager
            .alter_table(
                Table::alter()
                    .table(Users::Table)
                    .drop_column(Users::ArtistApplicationMessage)
                    .drop_column(Users::ArtistApplicationStatus)
                    .drop_column(Users::BannerImage)
                    .drop_column(Users::ArtistBio)
                    .to_owned(),
            )
            .await
    }
}

#[derive(DeriveIden)]
enum Users {
    Table,
    Role,
    ArtistBio,
    BannerImage,
    ArtistApplicationStatus,
    ArtistApplicationMessage,
}
