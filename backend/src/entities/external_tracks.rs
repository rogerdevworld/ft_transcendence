use sea_orm::entity::prelude::*;

#[derive(Clone, Debug, PartialEq, Eq, DeriveEntityModel)]
#[sea_orm(table_name = "external_tracks")]
pub struct Model {
    #[sea_orm(primary_key)]
    pub id: i64,
    pub provider: String,
    pub external_id: String,
    pub title: String,
    pub artists: String,
    pub album_title: Option<String>,
    pub cover_url: Option<String>,
    pub external_url: Option<String>,
    pub isrc: Option<String>,
    pub duration_secs: i64,
    pub popularity: Option<i32>,
    pub local_album_id: Option<i64>,
}

#[derive(Copy, Clone, Debug, EnumIter, DeriveRelation)]
pub enum Relation {}

impl ActiveModelBehavior for ActiveModel {}
