use std::collections::HashMap;

use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, DatabaseConnection, EntityTrait, PaginatorTrait,
    QueryFilter, QueryOrder, Set,
};

use crate::{
    entities::{
        artist_follow::{self, Entity as ArtistFollow},
        track_asset::{Column as TrackAssetColumn, Entity as TrackAsset},
        user::{self, Entity as User},
    },
    error::AppError,
    features::{
        artists::dto::{ArtistListItemResponse, ArtistPublicProfileResponse},
        catalog::{
            authz::user_role_from_db,
            dto::{UserRole, parse_images},
        },
        tracks::{
            handlers::to_response as track_to_response,
            model::{Column as TrackColumn, Entity as Track},
        },
    },
};

fn approved_artist(user: &user::Model) -> bool {
    user_role_from_db(&user.role) == UserRole::Artist
        && user.artist_application_status == "APPROVED"
}

fn slug_part(value: &str) -> String {
    let mut slug = String::new();
    for character in value.chars().flat_map(char::to_lowercase) {
        if character.is_alphanumeric() {
            slug.push(character);
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    slug.trim_matches('-').to_string()
}

pub fn artist_slug(display_name: &str, artist_id: i32) -> String {
    let name = slug_part(display_name);
    if name.is_empty() {
        format!("artist-{artist_id}")
    } else {
        format!("{name}-{artist_id}")
    }
}

pub fn is_valid_public_slug(slug: &str) -> bool {
    (3..=40).contains(&slug.len())
        && slug.bytes().all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'-')
        && slug.as_bytes()[0] != b'-'
        && slug.as_bytes()[slug.len() - 1] != b'-'
        && !matches!(slug, "account" | "admin" | "ai-chat" | "api" | "artists" | "assets" | "auth" | "chat" | "dashboard" | "discover" | "home" | "library" | "login" | "music" | "notifications" | "profile" | "register" | "settings" | "static" | "users")
}

fn effective_artist_slug(artist: &user::Model) -> String {
    artist.public_slug.clone().unwrap_or_else(|| artist_slug(&artist.display_name, artist.id))
}

pub fn artist_slug_for(artist: &user::Model) -> Option<String> {
    approved_artist(artist).then(|| effective_artist_slug(artist))
}

pub async fn is_public_slug_available(
    db: &DatabaseConnection,
    slug: &str,
    except_user_id: Option<i32>,
) -> Result<bool, AppError> {
    if !is_valid_public_slug(slug) {
        return Ok(false);
    }
    let users = User::find().all(db).await?;
    Ok(!users.into_iter().any(|user| {
        Some(user.id) != except_user_id
            && (user.public_slug.as_deref().is_some_and(|candidate| candidate.eq_ignore_ascii_case(slug))
                || (approved_artist(&user) && effective_artist_slug(&user).eq_ignore_ascii_case(slug)))
    }))
}

async fn follower_counts(
    db: &DatabaseConnection,
    artist_ids: &[i32],
) -> Result<HashMap<i32, u64>, AppError> {
    if artist_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let follows = ArtistFollow::find()
        .filter(artist_follow::Column::ArtistId.is_in(artist_ids.iter().copied()))
        .all(db)
        .await?;
    let mut counts = HashMap::new();
    for follow in follows {
        *counts.entry(follow.artist_id).or_insert(0_u64) += 1;
    }
    Ok(counts)
}

fn to_list_item(artist: user::Model, followers_total: u64) -> ArtistListItemResponse {
    let is_verified = approved_artist(&artist);
    ArtistListItemResponse {
        id: artist.id,
        slug: effective_artist_slug(&artist),
        display_name: artist.display_name,
        artist_bio: artist.artist_bio,
        banner_image: artist.banner_image,
        images: parse_images(&artist.images),
        country: artist.country,
        creator_type: artist.creator_type,
        followers_total,
        is_verified,
        allow_direct_messages: artist.allow_direct_messages,
    }
}

async fn to_list(
    db: &DatabaseConnection,
    artists: Vec<user::Model>,
) -> Result<Vec<ArtistListItemResponse>, AppError> {
    let counts = follower_counts(
        db,
        &artists.iter().map(|artist| artist.id).collect::<Vec<_>>(),
    )
    .await?;
    Ok(artists
        .into_iter()
        .map(|artist| {
            let count = counts.get(&artist.id).copied().unwrap_or_default();
            to_list_item(artist, count)
        })
        .collect())
}

pub async fn list(
    db: &DatabaseConnection,
    query: Option<&str>,
    creator_type: Option<&str>,
) -> Result<Vec<ArtistListItemResponse>, AppError> {
    let mut request = User::find()
        .filter(user::Column::Role.eq("ARTIST"))
        .filter(user::Column::ArtistApplicationStatus.eq("APPROVED"))
        .order_by_asc(user::Column::DisplayName);
    if let Some(query) = query.map(str::trim).filter(|query| !query.is_empty()) {
        request = request.filter(
            Condition::any()
                .add(user::Column::DisplayName.contains(query))
                .add(user::Column::ArtistBio.contains(query))
                .add(user::Column::CreatorType.contains(query)),
        );
    }
    if let Some(creator_type) = creator_type
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        request = request.filter(user::Column::CreatorType.eq(creator_type.to_ascii_uppercase()));
    }
    to_list(db, request.all(db).await?).await
}

async fn public_artist_by_id(
    db: &DatabaseConnection,
    artist_id: i32,
) -> Result<user::Model, AppError> {
    let artist = User::find_by_id(artist_id)
        .one(db)
        .await?
        .filter(approved_artist)
        .ok_or_else(|| AppError::NotFound("Perfil de artista no encontrado".to_string()))?;
    Ok(artist)
}

async fn profile(
    db: &DatabaseConnection,
    artist: user::Model,
) -> Result<ArtistPublicProfileResponse, AppError> {
    let tracks = Track::find()
        .filter(TrackColumn::OwnerId.eq(artist.id))
        .filter(TrackColumn::Status.eq("PUBLISHED"))
        .all(db)
        .await?;
    let mut releases = Vec::with_capacity(tracks.len());
    for track in tracks {
        let asset = TrackAsset::find()
            .filter(TrackAssetColumn::TrackId.eq(track.id))
            .one(db)
            .await?;
        releases.push(track_to_response(track, asset));
    }
    let followers_total = ArtistFollow::find()
        .filter(artist_follow::Column::ArtistId.eq(artist.id))
        .count(db)
        .await?;
    Ok(ArtistPublicProfileResponse {
        id: artist.id,
        slug: effective_artist_slug(&artist),
        display_name: artist.display_name,
        artist_bio: artist.artist_bio,
        banner_image: artist.banner_image,
        images: parse_images(&artist.images),
        country: artist.country,
        creator_type: artist.creator_type,
        followers_total,
        is_verified: true,
        allow_direct_messages: artist.allow_direct_messages,
        releases,
    })
}

pub async fn get_by_id(
    db: &DatabaseConnection,
    artist_id: i32,
) -> Result<ArtistPublicProfileResponse, AppError> {
    profile(db, public_artist_by_id(db, artist_id).await?).await
}

pub async fn get_by_slug(
    db: &DatabaseConnection,
    slug: &str,
) -> Result<ArtistPublicProfileResponse, AppError> {
    if let Some(artist) = User::find()
        .filter(user::Column::PublicSlug.eq(slug))
        .one(db)
        .await?
        .filter(approved_artist)
    {
        return profile(db, artist).await;
    }
    let (_, id) = slug
        .rsplit_once('-')
        .ok_or_else(|| AppError::NotFound("Perfil de artista no encontrado".to_string()))?;
    let artist_id = id
        .parse::<i32>()
        .map_err(|_| AppError::NotFound("Perfil de artista no encontrado".to_string()))?;
    let profile = get_by_id(db, artist_id).await?;
    if !profile.slug.eq_ignore_ascii_case(slug) {
        return Err(AppError::NotFound(
            "Perfil de artista no encontrado".to_string(),
        ));
    }
    Ok(profile)
}

async fn ensure_followable_profile(
    db: &DatabaseConnection,
    follower_id: i32,
    artist_id: i32,
) -> Result<(), AppError> {
    if follower_id == artist_id {
        return Err(AppError::BadRequest(
            "No puedes seguir tu propio perfil".to_string(),
        ));
    }
    User::find_by_id(artist_id)
        .one(db)
        .await?
        .ok_or_else(|| AppError::NotFound("Perfil no encontrado".to_string()))?;
    Ok(())
}

pub async fn follow(
    db: &DatabaseConnection,
    follower_id: i32,
    artist_id: i32,
) -> Result<(), AppError> {
    ensure_followable_profile(db, follower_id, artist_id).await?;
    let existing = ArtistFollow::find()
        .filter(artist_follow::Column::FollowerId.eq(follower_id))
        .filter(artist_follow::Column::ArtistId.eq(artist_id))
        .one(db)
        .await?;
    if existing.is_none() {
        artist_follow::ActiveModel {
            follower_id: Set(follower_id),
            artist_id: Set(artist_id),
            ..Default::default()
        }
        .insert(db)
        .await?;
    }
    Ok(())
}

pub async fn unfollow(
    db: &DatabaseConnection,
    follower_id: i32,
    artist_id: i32,
) -> Result<(), AppError> {
    ensure_followable_profile(db, follower_id, artist_id).await?;
    ArtistFollow::delete_many()
        .filter(artist_follow::Column::FollowerId.eq(follower_id))
        .filter(artist_follow::Column::ArtistId.eq(artist_id))
        .exec(db)
        .await?;
    Ok(())
}

pub async fn list_following(
    db: &DatabaseConnection,
    follower_id: i32,
) -> Result<Vec<ArtistListItemResponse>, AppError> {
    let follows = ArtistFollow::find()
        .filter(artist_follow::Column::FollowerId.eq(follower_id))
        .order_by_desc(artist_follow::Column::CreatedAt)
        .all(db)
        .await?;
    if follows.is_empty() {
        return Ok(Vec::new());
    }
    let artist_ids = follows
        .iter()
        .map(|follow| follow.artist_id)
        .collect::<Vec<_>>();
    let artists = User::find()
        .filter(user::Column::Id.is_in(artist_ids))
        .all(db)
        .await?;
    let mut artists_by_id = artists
        .into_iter()
        .map(|artist| (artist.id, artist))
        .collect::<HashMap<_, _>>();
    let ordered = follows
        .into_iter()
        .filter_map(|follow| artists_by_id.remove(&follow.artist_id))
        .collect();
    to_list(db, ordered).await
}
