use sea_orm::{DatabaseConnection, EntityTrait};

use crate::entities::{albums::Entity as Album, track::Entity as Track};

pub struct BotReply {
    pub body: String,
    pub next_status: &'static str, // "BOT_ANSWERED" | "NEEDS_ADMIN"
}

pub async fn resolve_first_line(
    db: &DatabaseConnection,
    subject: &str,
    category: &str,
    user_message: &str,
    track_id: Option<i32>,
    album_id: Option<i32>,
) -> BotReply {
    let text = format!("{} {}", subject, user_message).to_lowercase();

    let escalar_a_admin = category.eq_ignore_ascii_case("COPYRIGHT")
        || text.contains("admin")
        || text.contains("humano")
        || text.contains("persona")
        || text.contains("moderador")
        || text.contains("no me sirve")
        || text.contains("no funciona lo que dijiste");

    let mut contexto = String::new();

    if let Some(tid) = track_id {
        if let Ok(Some(t)) = Track::find_by_id(tid).one(db).await {
            contexto.push_str(&format!(
                " He revisado la pista \"{}\" ({}, estado: {}).",
                t.title, t.artist, t.status
            ));

            if t.status.eq_ignore_ascii_case("BANNED")
                || t.status.eq_ignore_ascii_case("UNDER_REVIEW")
            {
                return BotReply {
                    body: format!(
                        "Hola, soy el asistente del soporte.{} Como la pista está en estado {}, he escalado el ticket a un administrador para que lo revise directamente aquí.",
                        contexto, t.status
                    ),
                    next_status: "NEEDS_ADMIN",
                };
            }
        }
    }

    if let Some(aid) = album_id {
        if let Ok(Some(a)) = Album::find_by_id(aid).one(db).await {
            contexto.push_str(&format!(
                " También he tenido en cuenta el álbum \"{}\" ({}, estado: {}).",
                a.title, a.artist, a.status
            ));
        }
    }

    if escalar_a_admin {
        return BotReply {
            body: format!(
                "Hola, soy el asistente del soporte.{} Marco el ticket para que lo atienda un administrador en este chat.",
                contexto
            ),
            next_status: "NEEDS_ADMIN",
        };
    }

    let solucion = if text.contains("audio")
        || text.contains("sonido")
        || text.contains("reproduc")
        || text.contains("corta")
        || text.contains("buffer")
        || text.contains("chunk")
    {
        "Para fallos de reproducción o cortes: prueba recargar la pista, comprobar tu conexión y revisar si el asset/archivo está disponible. Si el corte pasa en un segundo concreto o en un navegador específico, dínoslo y si quieres escribe \"admin\" para escalarlo."
    } else if text.contains("letra") || text.contains("lyrics") || text.contains("sincron") {
        "Las letras sincronizadas se ordenan por milisegundos (time_ms). Si notas un desfase o falta alguna línea, indícanos el ID de la pista y qué estrofa falla."
    } else if text.contains("portada")
        || text.contains("imagen")
        || text.contains("album")
        || text.contains("álbum")
    {
        "Si el problema es de portada o de tracks vinculados a un álbum, revisa que el álbum y las pistas estén en el estado correcto. Si necesitas un ajuste manual, escribe \"admin\" para que lo revise un administrador."
    } else {
        "He registrado tu consulta en el chat del ticket. Cuéntame un poco más de detalle (qué estabas haciendo y qué esperabas que pasara); si prefieres atención humana directa, escribe \"admin\"."
    };

    BotReply {
        body: format!(
            "Hola, soy el asistente del soporte.{} {}",
            contexto, solucion
        ),
        next_status: "BOT_ANSWERED",
    }
}
