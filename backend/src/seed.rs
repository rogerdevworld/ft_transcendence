use std::collections::HashMap;

use chrono::{DateTime, Datelike, Duration, Months, Utc};
use sea_orm::{
    ActiveModelTrait, ColumnTrait, Condition, DatabaseConnection, EntityTrait, QueryFilter, Set,
    TransactionTrait,
};

use crate::entities::{
    activity_event, artist_follow, music_room, ticket, ticket_message, track, user,
};

const DEMO_USERS: &[(&str, &str, &str, &str, u32)] = &[
    ("demo.admin@example.com", "Demo Admin", "ADMIN", "NONE", 0),
    (
        "demo.listener1@example.com",
        "Demo Listener One",
        "LISTENER",
        "NONE",
        11,
    ),
    (
        "demo.listener2@example.com",
        "Demo Listener Two",
        "LISTENER",
        "NONE",
        9,
    ),
    (
        "demo.listener3@example.com",
        "Demo Listener Three",
        "LISTENER",
        "NONE",
        7,
    ),
    (
        "demo.listener4@example.com",
        "Demo Listener Four",
        "LISTENER",
        "NONE",
        5,
    ),
    (
        "demo.listener5@example.com",
        "Demo Listener Five",
        "LISTENER",
        "NONE",
        2,
    ),
    (
        "demo.listener6@example.com",
        "Demo Listener Six",
        "LISTENER",
        "NONE",
        0,
    ),
    (
        "demo.artist@example.com",
        "Demo Artist",
        "ARTIST",
        "APPROVED",
        10,
    ),
    (
        "demo.artist2@example.com",
        "Demo Artist Two",
        "ARTIST",
        "APPROVED",
        8,
    ),
    (
        "demo.artist3@example.com",
        "Demo Artist Three",
        "ARTIST",
        "APPROVED",
        4,
    ),
    (
        "demo.creator@example.com",
        "Demo Creator",
        "ARTIST",
        "APPROVED",
        3,
    ),
    (
        "demo.pending@example.com",
        "Demo Pending Artist",
        "LISTENER",
        "PENDING",
        1,
    ),
    (
        "demo.editor@example.com",
        "Demo Editor",
        "CREATOR",
        "NONE",
        2,
    ),
    (
        "demo.singer@example.com",
        "Luna Vega",
        "ARTIST",
        "APPROVED",
        5,
    ),
    (
        "demo.comedian@example.com",
        "Leo Risa",
        "ARTIST",
        "APPROVED",
        4,
    ),
    (
        "demo.actor@example.com",
        "Eva Neri",
        "ARTIST",
        "APPROVED",
        3,
    ),
    (
        "demo.filmmaker@example.com",
        "Sofia Rios",
        "ARTIST",
        "APPROVED",
        2,
    ),
    (
        "demo.dancer@example.com",
        "Noah Flux",
        "ARTIST",
        "APPROVED",
        1,
    ),
    (
        "demo.podcaster@example.com",
        "Nora Cables",
        "ARTIST",
        "APPROVED",
        0,
    ),
];

const DEMO_CREATOR_TYPES: &[(&str, &str)] = &[
    ("demo.artist@example.com", "MUSICIAN"),
    ("demo.artist2@example.com", "SINGER"),
    ("demo.artist3@example.com", "COMEDIAN"),
    ("demo.creator@example.com", "ACTOR"),
    ("demo.pending@example.com", "FILMMAKER"),
    ("demo.editor@example.com", "DANCER"),
    ("demo.singer@example.com", "SINGER"),
    ("demo.comedian@example.com", "COMEDIAN"),
    ("demo.actor@example.com", "ACTOR"),
    ("demo.filmmaker@example.com", "FILMMAKER"),
    ("demo.dancer@example.com", "DANCER"),
    ("demo.podcaster@example.com", "PODCASTER"),
];

const DEMO_FOLLOWS: &[(&str, &str)] = &[
    ("Demo Listener One", "Demo Artist"),
    ("Demo Listener One", "Leo Risa"),
    ("Demo Listener Two", "Luna Vega"),
    ("Demo Listener Three", "Nora Cables"),
];

const DEMO_TRACKS: &[(&str, &str, &str, i32, u32, &str)] = &[
    (
        "Afterglow Station",
        "Demo Artist",
        "AUDIO",
        214,
        11,
        "PUBLISHED",
    ),
    ("Paper Moons", "Demo Artist", "AUDIO", 189, 10, "PUBLISHED"),
    (
        "Velvet Signals",
        "Demo Artist Two",
        "AUDIO",
        231,
        9,
        "PUBLISHED",
    ),
    (
        "Small Hours",
        "Demo Artist Three",
        "AUDIO",
        205,
        8,
        "PUBLISHED",
    ),
    ("Northbound", "Demo Creator", "AUDIO", 198, 7, "PUBLISHED"),
    (
        "Glass Gardens",
        "Demo Artist Two",
        "AUDIO",
        243,
        6,
        "PUBLISHED",
    ),
    (
        "Static Bloom",
        "Demo Artist Three",
        "AUDIO",
        217,
        4,
        "UNDER_REVIEW",
    ),
    (
        "Bright Machines",
        "Demo Creator",
        "AUDIO",
        226,
        2,
        "PUBLISHED",
    ),
    (
        "Night Bus Stories",
        "Demo Artist",
        "PODCAST",
        1320,
        11,
        "PUBLISHED",
    ),
    (
        "The Long Signal",
        "Demo Artist Two",
        "PODCAST",
        1680,
        9,
        "PUBLISHED",
    ),
    (
        "Open Tabs",
        "Demo Artist Three",
        "PODCAST",
        1460,
        7,
        "PUBLISHED",
    ),
    (
        "Side A / Side B",
        "Demo Creator",
        "PODCAST",
        1920,
        5,
        "PUBLISHED",
    ),
    (
        "Small City Radio",
        "Demo Artist",
        "PODCAST",
        1540,
        3,
        "UNDER_REVIEW",
    ),
    (
        "After the Credits",
        "Demo Artist Two",
        "PODCAST",
        1810,
        1,
        "PUBLISHED",
    ),
    (
        "Red Horizon Session",
        "Demo Artist",
        "VIDEO",
        305,
        10,
        "PUBLISHED",
    ),
    (
        "Blue Hour Live",
        "Demo Artist Two",
        "VIDEO",
        488,
        8,
        "PUBLISHED",
    ),
    (
        "A Room in Winter",
        "Demo Artist Three",
        "VIDEO",
        612,
        6,
        "PUBLISHED",
    ),
    (
        "Soundcheck 04",
        "Demo Creator",
        "VIDEO",
        372,
        4,
        "PUBLISHED",
    ),
    (
        "Behind the Chorus",
        "Demo Artist",
        "VIDEO",
        425,
        2,
        "UNDER_REVIEW",
    ),
    (
        "City Lights Take",
        "Demo Artist Two",
        "VIDEO",
        530,
        0,
        "PUBLISHED",
    ),
    (
        "Letters from the Coast",
        "Demo Artist",
        "AUDIOBOOK",
        5400,
        9,
        "PUBLISHED",
    ),
    (
        "A Map of Quiet",
        "Demo Artist Two",
        "AUDIOBOOK",
        7200,
        7,
        "PUBLISHED",
    ),
    (
        "The Last Platform",
        "Demo Artist Three",
        "AUDIOBOOK",
        6300,
        5,
        "PUBLISHED",
    ),
    (
        "All the Small Roads",
        "Demo Creator",
        "AUDIOBOOK",
        8100,
        3,
        "UNDER_REVIEW",
    ),
    (
        "A Better Morning",
        "Demo Artist",
        "AUDIOBOOK",
        4800,
        1,
        "PUBLISHED",
    ),
    (
        "Notes for Tomorrow",
        "Demo Artist Three",
        "AUDIOBOOK",
        6900,
        0,
        "PUBLISHED",
    ),
    ("Voz de Luna", "Luna Vega", "AUDIO", 205, 2, "PUBLISHED"),
    ("Leo en directo", "Leo Risa", "PODCAST", 960, 2, "PUBLISHED"),
    ("Escena abierta", "Eva Neri", "VIDEO", 360, 1, "PUBLISHED"),
    (
        "Historias del río",
        "Sofia Rios",
        "AUDIOBOOK",
        3100,
        5,
        "PUBLISHED",
    ),
    (
        "Movimiento libre",
        "Noah Flux",
        "VIDEO",
        420,
        1,
        "PUBLISHED",
    ),
    (
        "Cables cruzados",
        "Nora Cables",
        "PODCAST",
        1280,
        0,
        "PUBLISHED",
    ),
];

const DEMO_ROOMS: &[(&str, &str, u32)] = &[
    ("Demo Listening Lounge", "Demo Artist", 10),
    ("Podcast Aftershow", "Demo Artist Two", 7),
    ("Video Premiere Room", "Demo Artist Three", 3),
    ("Late Night Radio", "Demo Creator", 0),
];

const DEMO_TICKETS: &[(&str, &str, &str, &str, u32)] = &[
    (
        "Audio stops before the chorus",
        "MUSIC_ISSUE",
        "NORMAL",
        "OPEN",
        10,
    ),
    (
        "Podcast episode has the wrong title",
        "MUSIC_ISSUE",
        "LOW",
        "BOT_ANSWERED",
        8,
    ),
    ("Video upload needs review", "BUG", "HIGH", "NEEDS_ADMIN", 6),
    (
        "Please check an audiobook listing",
        "OTHER",
        "NORMAL",
        "IN_PROGRESS",
        4,
    ),
    (
        "Account access question",
        "ACCOUNT",
        "NORMAL",
        "RESOLVED",
        2,
    ),
    ("Copyright review request", "COPYRIGHT", "HIGH", "CLOSED", 0),
];

fn date_in_month(month_start: DateTime<Utc>, months_ago: u32, day_offset: u32) -> DateTime<Utc> {
    month_start - Months::new(months_ago) + Duration::days(i64::from(day_offset))
}

fn demo_event(
    event_type: &str,
    action: &str,
    user_id: Option<i32>,
    track_id: Option<i32>,
    created_at: DateTime<Utc>,
) -> activity_event::ActiveModel {
    activity_event::ActiveModel {
        event_type: Set(event_type.to_string()),
        provider: Set(Some("DEMO_SEED".to_string())),
        action: Set(Some(format!("DEMO_SEED:{action}"))),
        user_id: Set(user_id),
        track_id: Set(track_id),
        created_at: Set(created_at),
        ..Default::default()
    }
}

pub async fn seed_demo_data(
    db: &DatabaseConnection,
    password: Option<&str>,
) -> Result<(), sea_orm::DbErr> {
    let txn = db.begin().await?;
    let current_month = Utc::now().with_day(1).expect("día 1 siempre válido");
    let mut ids_by_name = HashMap::new();
    let mut listener_ids = Vec::new();
    let mut admin_id = None;

    for (index, (email, display_name, role, application_status, months_ago)) in
        DEMO_USERS.iter().enumerate()
    {
        let created_at = date_in_month(current_month, *months_ago, (index as u32 % 20) + 1);
        let existing = user::Entity::find()
            .filter(user::Column::Email.eq(*email))
            .one(&txn)
            .await?;
        let exists = existing.is_some();
        let mut active: user::ActiveModel = existing.map(Into::into).unwrap_or_default();
        active.email = Set((*email).to_string());
        if let Some(password) = password {
            active.password_hash = Set(Some(password.trim().to_string()));
        }
        active.display_name = Set((*display_name).to_string());
        active.role = Set((*role).to_string());
        active.subscription_plan = Set("FREE".to_string());
        active.artist_application_status = Set((*application_status).to_string());
        active.creator_type = Set(DEMO_CREATOR_TYPES
            .iter()
            .find(|(demo_email, _)| *demo_email == *email)
            .map(|(_, creator_type)| *creator_type)
            .unwrap_or("MUSICIAN")
            .to_string());
        active.created_at = Set(created_at.fixed_offset());
        let user = if exists {
            active.update(&txn).await?
        } else {
            active.insert(&txn).await?
        };
        ids_by_name.insert((*display_name).to_string(), user.id);
        if *role == "LISTENER" {
            listener_ids.push(user.id);
        } else if *role == "ADMIN" {
            admin_id = Some(user.id);
        }
    }

    for (listener_name, artist_name) in DEMO_FOLLOWS {
        let follower_id = *ids_by_name.get(*listener_name).ok_or_else(|| {
            sea_orm::DbErr::Custom(format!("Falta el oyente demo: {listener_name}"))
        })?;
        let artist_id = *ids_by_name.get(*artist_name).ok_or_else(|| {
            sea_orm::DbErr::Custom(format!("Falta el artista demo: {artist_name}"))
        })?;
        let existing = artist_follow::Entity::find()
            .filter(artist_follow::Column::FollowerId.eq(follower_id))
            .filter(artist_follow::Column::ArtistId.eq(artist_id))
            .one(&txn)
            .await?;
        if existing.is_none() {
            artist_follow::ActiveModel {
                follower_id: Set(follower_id),
                artist_id: Set(artist_id),
                ..Default::default()
            }
            .insert(&txn)
            .await?;
        }
    }

    let mut track_ids_by_kind: HashMap<String, Vec<i32>> = HashMap::new();
    let mut all_track_ids = Vec::new();
    for (index, (title, artist, media_kind, duration_secs, months_ago, status)) in
        DEMO_TRACKS.iter().enumerate()
    {
        let owner_id = *ids_by_name
            .get(*artist)
            .ok_or_else(|| sea_orm::DbErr::Custom(format!("Falta el artista demo: {artist}")))?;
        let created_at = date_in_month(current_month, *months_ago, (index as u32 % 20) + 1);
        let existing = track::Entity::find()
            .filter(track::Column::OwnerId.eq(owner_id))
            .filter(track::Column::Title.eq(*title))
            .one(&txn)
            .await?;
        let exists = existing.is_some();
        let mut active: track::ActiveModel = existing.map(Into::into).unwrap_or_default();
        active.title = Set((*title).to_string());
        active.artist = Set((*artist).to_string());
        active.album_id = Set(None);
        active.media_kind = Set((*media_kind).to_string());
        active.source_kind = Set("LOCAL".to_string());
        active.status = Set((*status).to_string());
        active.owner_id = Set(Some(owner_id));
        active.external_source = Set(None);
        active.external_id = Set(None);
        active.duration_secs = Set(*duration_secs);
        active.is_ad = Set(false);
        active.images = Set(None);
        active.lyrics_json = Set(None);
        active.created_at = Set(created_at);
        let track = if exists {
            active.update(&txn).await?
        } else {
            active.insert(&txn).await?
        };
        track_ids_by_kind
            .entry((*media_kind).to_string())
            .or_default()
            .push(track.id);
        all_track_ids.push(track.id);
    }

    for (index, (title, artist, months_ago)) in DEMO_ROOMS.iter().enumerate() {
        let owner_id = *ids_by_name.get(*artist).ok_or_else(|| {
            sea_orm::DbErr::Custom(format!("Falta el propietario demo: {artist}"))
        })?;
        let existing = music_room::Entity::find()
            .filter(music_room::Column::OwnerId.eq(owner_id))
            .filter(music_room::Column::Title.eq(*title))
            .one(&txn)
            .await?;
        let exists = existing.is_some();
        let mut active: music_room::ActiveModel = existing.map(Into::into).unwrap_or_default();
        active.owner_id = Set(owner_id);
        active.title = Set((*title).to_string());
        active.visibility = Set("PUBLIC".to_string());
        active.vote_license = Set("EVERYONE".to_string());
        active.created_at =
            Set(date_in_month(current_month, *months_ago, index as u32 + 3).fixed_offset());
        if exists {
            active.update(&txn).await?;
        } else {
            active.insert(&txn).await?;
        }
    }

    activity_event::Entity::delete_many()
        .filter(
            Condition::any()
                .add(activity_event::Column::Provider.eq("DEMO_SEED"))
                .add(activity_event::Column::Action.like("DEMO_SEED:%")),
        )
        .exec(&txn)
        .await?;

    let audio_ids = track_ids_by_kind
        .get("AUDIO")
        .expect("semilla AUDIO definida");
    let podcast_ids = track_ids_by_kind
        .get("PODCAST")
        .expect("semilla PODCAST definida");
    let video_ids = track_ids_by_kind
        .get("VIDEO")
        .expect("semilla VIDEO definida");
    let audiobook_ids = track_ids_by_kind
        .get("AUDIOBOOK")
        .expect("semilla AUDIOBOOK definida");
    for months_ago in 0..12 {
        let event_date = date_in_month(current_month, months_ago, 12);
        let play_tracks = audio_ids.iter().chain(podcast_ids).chain(audiobook_ids);
        for index in 0..(2 + months_ago as usize % 4) {
            let track_id = play_tracks
                .clone()
                .nth(index % (audio_ids.len() + podcast_ids.len() + audiobook_ids.len()))
                .copied()
                .expect("hay pistas reproducibles");
            let user_id = listener_ids[index % listener_ids.len()];
            demo_event(
                "PLAY",
                "LISTEN",
                Some(user_id),
                Some(track_id),
                event_date + Duration::days(index as i64),
            )
            .insert(&txn)
            .await?;
        }

        for index in 0..(1 + months_ago as usize % 3) {
            let track_id = video_ids[index % video_ids.len()];
            let user_id = listener_ids[(index + months_ago as usize) % listener_ids.len()];
            demo_event(
                "VIEW",
                "WATCH",
                Some(user_id),
                Some(track_id),
                event_date + Duration::days(index as i64),
            )
            .insert(&txn)
            .await?;
        }

        for index in 0..(1 + months_ago as usize % 2) {
            let user_id = listener_ids[(index + 2 * months_ago as usize) % listener_ids.len()];
            demo_event(
                "LIVE_JOIN",
                "ROOM_JOIN",
                Some(user_id),
                None,
                event_date + Duration::days(index as i64),
            )
            .insert(&txn)
            .await?;
        }

        let provider = if months_ago % 2 == 0 {
            "SPOTIFY"
        } else {
            "AI_SERVICE"
        };
        let action = if provider == "SPOTIFY" {
            "TRACK_IMPORT"
        } else {
            "RECOMMENDATION"
        };
        activity_event::ActiveModel {
            event_type: Set("EXTERNAL_API".to_string()),
            provider: Set(Some(provider.to_string())),
            action: Set(Some(format!("DEMO_SEED:{action}"))),
            user_id: Set(Some(listener_ids[months_ago as usize % listener_ids.len()])),
            track_id: Set(Some(if provider == "SPOTIFY" {
                audio_ids[months_ago as usize % audio_ids.len()]
            } else {
                podcast_ids[months_ago as usize % podcast_ids.len()]
            })),
            created_at: Set(event_date),
            ..Default::default()
        }
        .insert(&txn)
        .await?;
    }

    let demo_ticket_prefix = "DEMO SUPPORT: ";
    let existing_tickets = ticket::Entity::find()
        .filter(ticket::Column::Subject.like(format!("{demo_ticket_prefix}%")))
        .all(&txn)
        .await?;
    for existing in existing_tickets {
        ticket::Entity::delete_by_id(existing.id).exec(&txn).await?;
    }

    let admin_id = admin_id.expect("semilla de administrador definida");
    for (index, (subject, category, priority, status, months_ago)) in
        DEMO_TICKETS.iter().enumerate()
    {
        let user_id = listener_ids[index % listener_ids.len()];
        let created_at = date_in_month(current_month, *months_ago, 5);
        let track_id = all_track_ids.get(index).copied();
        let assigned_admin_id = if matches!(*status, "IN_PROGRESS" | "RESOLVED" | "CLOSED") {
            Some(admin_id)
        } else {
            None
        };
        let created = ticket::ActiveModel {
            user_id: Set(user_id),
            assigned_admin_id: Set(assigned_admin_id),
            track_id: Set(track_id),
            album_id: Set(None),
            subject: Set(format!("{demo_ticket_prefix}{subject}")),
            category: Set((*category).to_string()),
            status: Set((*status).to_string()),
            priority: Set((*priority).to_string()),
            created_at: Set(created_at),
            updated_at: Set(if *months_ago == 0 {
                created_at + Duration::days(1)
            } else {
                created_at
            }),
            ..Default::default()
        }
        .insert(&txn)
        .await?;
        ticket_message::ActiveModel {
            ticket_id: Set(created.id),
            sender_id: Set(Some(user_id)),
            sender_role: Set("USER".to_string()),
            body: Set(format!(
                "Mensaje de demostración para la solicitud: {subject}."
            )),
            created_at: Set(created_at),
            ..Default::default()
        }
        .insert(&txn)
        .await?;

        let reply_role = match *status {
            "BOT_ANSWERED" | "NEEDS_ADMIN" => Some("BOT"),
            "IN_PROGRESS" | "RESOLVED" | "CLOSED" => Some("ADMIN"),
            _ => None,
        };
        if let Some(sender_role) = reply_role {
            ticket_message::ActiveModel {
                ticket_id: Set(created.id),
                sender_id: Set((sender_role == "ADMIN").then_some(admin_id)),
                sender_role: Set(sender_role.to_string()),
                body: Set(if sender_role == "ADMIN" {
                    "Un administrador ha revisado esta solicitud demo.".to_string()
                } else {
                    "Respuesta automática de demostración; un administrador puede continuar el hilo."
                        .to_string()
                }),
                created_at: Set(created_at + Duration::hours(2)),
                ..Default::default()
            }
            .insert(&txn)
            .await?;
        }
    }

    txn.commit().await
}
