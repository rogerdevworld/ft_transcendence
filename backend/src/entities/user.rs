use sea_orm::entity::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel, Serialize, Deserialize)]
#[sea_orm(table_name = "users")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i32,
    #[sea_orm(unique)]
    pub email: String,
    #[serde(skip_serializing)]
    pub password_hash: Option<String>,
    pub display_name: String,
    pub role: String,
    pub subscription_plan: String,
    pub country: Option<String>,
    pub images: Option<String>,
    pub artist_bio: Option<String>,
    pub banner_image: Option<String>,
    pub artist_application_status: String,
    pub artist_application_message: Option<String>,
    pub creator_type: String,
    pub allow_direct_messages: bool,
    pub public_slug: Option<String>,
    pub created_at: DateTimeWithTimeZone,
    #[sea_orm(unique)]
    pub google_id: Option<String>,
    #[sea_orm(unique)]
    pub intra_id: Option<i32>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {
    #[sea_orm(has_many = "super::music_room::Entity")]
    MusicRooms,
    #[sea_orm(has_many = "super::track::Entity")]
    Tracks,
}

impl Related<super::music_room::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::MusicRooms.def()
    }
}

impl Related<super::track::Entity> for Entity {
    fn to() -> RelationDef {
        Relation::Tracks.def()
    }
}

impl ActiveModelBehavior for ActiveModel {}
