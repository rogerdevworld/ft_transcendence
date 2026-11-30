use sea_orm_migration::prelude::*;

mod m20260101_000001_init;
mod m20261125_000002_create_tracks;
mod m20261125_000003_create_track_assets;
mod m20261130_000001_add_user_profile_columns;
mod m20261130_000002_ai_rag_documents;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20260101_000001_init::Migration),
            Box::new(m20261125_000002_create_tracks::Migration),
            Box::new(m20261125_000003_create_track_assets::Migration),
            Box::new(m20261130_000001_add_user_profile_columns::Migration),
            Box::new(m20261130_000002_ai_rag_documents::Migration),
        ]
    }
}