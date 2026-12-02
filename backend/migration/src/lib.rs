use sea_orm_migration::prelude::*;

mod m20260101_000001_init;
mod m20261125_000002_create_tracks;
mod m20261125_000003_create_track_assets;
mod m20261130_000001_add_user_profile_columns;
mod m20261130_000002_ai_rag_documents;
mod m20261201_000001_upsert_spotify_track;
mod m20261201_000007_add_oauth_ids_to_users;
mod m20261201_000008_add_track_metadata_columns;
mod m20261201_000008_create_albums_table;
mod m20261201_000009_create_playlists_tables;
mod m20261202_000001_artist_profiles_and_applications;
mod m20261202_000002_activity_events;
mod m20261202_000003_support_tickets;
mod m20261202_000004_notifications_and_creator_events;
mod m20261202_000005_artist_follows;
mod m20261202_000006_direct_messages;
mod m20261202_000007_artist_direct_messages;
mod m20261202_000008_artist_public_slug;
mod m20261202_000009_ppv_and_live_streams;
mod m20261202_000010_track_engagement;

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
            Box::new(m20261201_000001_upsert_spotify_track::Migration),
            Box::new(m20261201_000007_add_oauth_ids_to_users::Migration),
            Box::new(m20261201_000008_add_track_metadata_columns::Migration),
            Box::new(m20261201_000008_create_albums_table::Migration),
            Box::new(m20261201_000009_create_playlists_tables::Migration),
            Box::new(m20261202_000001_artist_profiles_and_applications::Migration),
            Box::new(m20261202_000002_activity_events::Migration),
            Box::new(m20261202_000003_support_tickets::Migration),
            Box::new(m20261202_000004_notifications_and_creator_events::Migration),
            Box::new(m20261202_000005_artist_follows::Migration),
            Box::new(m20261202_000006_direct_messages::Migration),
            Box::new(m20261202_000007_artist_direct_messages::Migration),
            Box::new(m20261202_000008_artist_public_slug::Migration),
            Box::new(m20261202_000009_ppv_and_live_streams::Migration),
            Box::new(m20261202_000010_track_engagement::Migration),
        ]
    }
}
