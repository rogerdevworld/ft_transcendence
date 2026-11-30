export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiModule =
  | "tracks"
  | "albums"
  | "rooms"
  | "users"
  | "artists"
  | "admins"
  | "studio"
  | "uploads"
  | "auth"
  | "dm"
  | "tickets"
  | "webrtc"
  | "ai";

export interface ApiEndpoint {
  id: string;
  module: ApiModule;
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
  authRequired: boolean;
  sampleBody?: Record<string, unknown>;
  sampleResponse: Record<string, unknown>;
}

/**
- Flujo de autenticación actual (Auth 2FA + Sesión en Redis):
- 1) POST /api/auth/login -> Valida email y password, genera un challenge 2FA de 6 dígitos
-    en Redis (`auth:2fa:{challenge_id}`, TTL 300s, máx. 5 intentos) y responde 202 Accepted.
- 2) POST /api/auth/verify-2fa -> Verifica `challenge_id` y `code`, consume el challenge de un
-    solo uso, crea la sesión en Redis (`auth:session:{token}`, TTL 86400s) con `SessionData`
-    (`user_id`, `role`) y devuelve el `access_token` (`Bearer`).
- 3) Peticiones autenticadas -> Se envía `Authorization: Bearer <access_token>` en las cabeceras;
-    el extractor `CurrentUser` lee la sesión desde Redis y los helpers `ensure_creator_or_admin` /
-    `ensure_owner_or_admin` validan permisos según `UserRole`.
 */
export const AUTH_FLOW_DOC = {
  steps: [
    {
      step: 1,
      endpoint: "POST /api/auth/login",
      detail:
        "Valida credenciales, guarda challenge 2FA de 6 dígitos en Redis (300s) y devuelve challenge_id.",
    },
    {
      step: 2,
      endpoint: "POST /api/auth/verify-2fa",
      detail:
        "Valida OTP (hasta 5 intentos), guarda sesión en Redis (86400s) y emite access_token Bearer.",
    },
    {
      step: 3,
      endpoint: "Header Authorization: Bearer <token>",
      detail:
        "Resuelto en backend vía extractor CurrentUser y validado con ensure_creator_or_admin / ensure_owner_or_admin.",
    },
  ],
} as const;

/**
- Microservicio local de IA (`ai-service` en red `music_rooms_net`, proxy desde `backend` en `/api/ai/*`):
- - Embeddings y RAG: `nomic-embed-text` para vectores y similitud coseno; `qwen3.5:4b` en Ollama para generar respuestas.
- - Recomendaciones musicales: ordena pistas candidatas según géneros, etiquetas y artistas/pistas afines.
- - Voz a texto y traducción: convierte audio con `ffmpeg` (WAV mono 16 kHz), transcribe con `whisper.cpp` (`whisper-cli`) y opcionalmente traduce con `qwen3.5:4b`.
 */
export const AI_SERVICE_DOC = {
  models: {
    chatModel: "qwen3.5:4b",
    embedModel: "nomic-embed-text",
    audioEngine: "whisper.cpp (whisper-cli) + ffmpeg",
  },
  capabilities: [
    {
      name: "RAG & Knowledge Bot",
      endpoints: ["POST /api/ai/rag/documents", "POST /api/ai/rag/query"],
      detail:
        "Genera embeddings con nomic-embed-text, recupera los top_k fragmentos por similitud coseno y redacta la respuesta con qwen3.5:4b.",
    },
    {
      name: "Music Recommendations",
      endpoints: ["GET /api/ai/recommendations", "POST /api/ai/recommendations"],
      detail:
        "Puntúa pistas candidatas según preferencias de género, etiquetas y artistas/pistas seguidas.",
    },
    {
      name: "Audio Transcription & Translation",
      endpoints: ["POST /api/ai/audio/transcribe"],
      detail:
        "Normaliza audio a WAV 16 kHz con ffmpeg, transcribe en local con whisper.cpp y traduce opcionalmente vía Ollama.",
    },
  ],
} as const;

export const API_ENDPOINTS: ApiEndpoint[] = [
  // TRACKS & MEDIA DELIVERY
  {
    id: "tracks-list",
    module: "tracks",
    method: "GET",
    path: "/api/tracks",
    summary: "Listar catálogo de pistas",
    description:
      "Devuelve pistas disponibles con metadatos, artista, album_id, media_kind, estado y letras sincronizadas.",
    authRequired: false,
    sampleResponse: {
      items: [
        {
          id: 1,
          title: "Midnight Pulse",
          artist: "Kairo Wave",
          album_id: 1,
          media_kind: "AUDIO",
          status: "PUBLISHED",
          duration_secs: 214,
          lyrics: [{ time_ms: 1200, end_ms: 4500, text: "Lights low in the night" }],
        },
      ],
      total: 1,
    },
  },
  {
    id: "tracks-detail",
    module: "tracks",
    method: "GET",
    path: "/api/tracks/{id}",
    summary: "Obtener detalle de una pista",
    description:
      "Consulta metadatos, letras sincronizadas (lyrics_json), portada y asset de chunks/archivo.",
    authRequired: false,
    sampleResponse: {
      id: 4,
      title: "Neon Drift",
      artist: "Kairo Wave",
      album_id: 1,
      media_kind: "AUDIO",
      status: "PUBLISHED",
      duration_secs: 198,
      lyrics: [{ time_ms: 500, end_ms: 3200, text: "Neon drift on wet asphalt" }],
      asset: {
        file_size: 5242880,
        chunk_size: 262144,
        total_chunks: 20,
        mime_type: "audio/mpeg",
      },
    },
  },
  {
    id: "tracks-create",
    module: "tracks",
    method: "POST",
    path: "/api/tracks",
    summary: "Crear registro de pista",
    description:
      "Registra una nueva pista de audio o video, opcionalmente vinculada a un álbum y con letras sincronizadas.",
    authRequired: true,
    sampleBody: {
      title: "Analog Echo",
      artist: "Kairo Wave",
      album_id: 1,
      media_kind: "AUDIO",
      duration_secs: 205,
      lyrics: [{ time_ms: 0, end_ms: 2800, text: "Intro synth" }],
    },
    sampleResponse: { id: 12, status: "PUBLISHED" },
  },
  {
    id: "tracks-update",
    module: "tracks",
    method: "PATCH",
    path: "/api/tracks/{id}",
    summary: "Editar metadatos, álbum o letras de una pista",
    description:
      "Actualiza título, artista, album_id, media_kind, duración, portadas o letras sincronizadas.",
    authRequired: true,
    sampleBody: {
      title: "Analog Echo (Remaster)",
      album_id: 1,
      lyrics: [{ time_ms: 1000, end_ms: 4000, text: "Updated lyric line" }],
    },
    sampleResponse: { id: 12, title: "Analog Echo (Remaster)", updated: true },
  },
  {
    id: "tracks-enhance",
    module: "tracks",
    method: "POST",
    path: "/api/tracks/{id}/enhance",
    summary: "Mejorar o reemplazar archivo/asset de una pista",
    description:
      "Actualiza archivo (audio/video), recalcula file_size y total_chunks, limpia el archivo anterior si cambia la ruta y ajusta media_kind, mime_type, portadas o lyrics.",
    authRequired: true,
    sampleBody: {
      media_kind: "VIDEO",
      file_path: "/var/media/tracks/12_hd.mp4",
      mime_type: "video/mp4",
      chunk_size: 524288,
      enhancement_note: "Versión en video HD con chunks recalculados",
    },
    sampleResponse: {
      enhanced: true,
      enhancement_note: "Versión en video HD con chunks recalculados",
      track: {
        id: 12,
        media_kind: "VIDEO",
        asset: {
          file_path: "/var/media/tracks/12_hd.mp4",
          mime_type: "video/mp4",
          chunk_size: 524288,
          total_chunks: 24,
        },
      },
    },
  },
  {
    id: "tracks-moderate",
    module: "tracks",
    method: "POST",
    path: "/api/tracks/{id}/moderate",
    summary: "Moderar pista (aprobar, revisar, banear o eliminar)",
    description:
      "Cambia el estado de la pista (PUBLISHED, UNDER_REVIEW, BANNED) o elimina la pista y su asset físico en disco.",
    authRequired: true,
    sampleBody: {
      action: "UNDER_REVIEW",
      reason: "Revisión de derechos / audio",
      admin_id: 1,
    },
    sampleResponse: {
      track_id: 12,
      previous_status: "PUBLISHED",
      current_status: "UNDER_REVIEW",
      deleted: false,
      reason: "Revisión de derechos / audio",
      admin_id: 1,
    },
  },
  {
    id: "tracks-stream",
    module: "tracks",
    method: "GET",
    path: "/api/tracks/{id}/stream",
    summary: "Streaming de audio con Range",
    description: "Entrega audio por rangos HTTP (`206 Partial Content`) para reproducción fluida.",
    authRequired: false,
    sampleResponse: { status: 206, content_type: "audio/mpeg", accept_ranges: "bytes" },
  },

  // ALBUMS
  {
    id: "albums-list",
    module: "albums",
    method: "GET",
    path: "/api/albums",
    summary: "Listar álbumes",
    description: "Devuelve álbumes con su conteo de pistas (`tracks_count`), estado y portadas.",
    authRequired: false,
    sampleResponse: {
      items: [{ id: 1, title: "Demo Album", artist: "Artista Demo", tracks_count: 2 }],
    },
  },
  {
    id: "albums-create",
    module: "albums",
    method: "POST",
    path: "/api/albums",
    summary: "Crear álbum y vincular pistas",
    description: "Crea un álbum y asocia los `track_ids` indicados.",
    authRequired: true,
    sampleBody: { title: "Demo Album", artist: "Artista Demo", track_ids: [1, 2] },
    sampleResponse: { id: 1, title: "Demo Album", tracks_count: 2 },
  },
  {
    id: "albums-detail",
    module: "albums",
    method: "GET",
    path: "/api/albums/{id}",
    summary: "Obtener detalle de álbum",
    description: "Devuelve información del álbum, `tracks_count` y las pistas vinculadas.",
    authRequired: false,
    sampleResponse: {
      id: 1,
      title: "Demo Album",
      tracks_count: 2,
      tracks: [{ id: 1 }, { id: 2 }],
    },
  },
  {
    id: "albums-update",
    module: "albums",
    method: "PATCH",
    path: "/api/albums/{id}",
    summary: "Editar álbum y vincular/desvincular pistas",
    description:
      "Actualiza metadatos del álbum, añade `add_track_ids` y desvincula `remove_track_ids` (`album_id = null`) sin borrar los tracks.",
    authRequired: true,
    sampleBody: { title: "Demo Album Editado", remove_track_ids: [2] },
    sampleResponse: {
      id: 1,
      title: "Demo Album Editado",
      tracks_count: 1,
      tracks: [{ id: 1 }],
    },
  },
  {
    id: "albums-delete",
    module: "albums",
    method: "DELETE",
    path: "/api/albums/{id}",
    summary: "Eliminar álbum",
    description:
      "Desvincula las pistas asociadas (`album_id = null`) y elimina el registro del álbum.",
    authRequired: true,
    sampleResponse: { id: 1, deleted: true },
  },
  {
    id: "albums-moderate",
    module: "albums",
    method: "POST",
    path: "/api/albums/{id}/moderate",
    summary: "Moderar álbum",
    description: "Cambia el estado de moderación del álbum.",
    authRequired: true,
    sampleBody: { action: "approve", reason: "OK" },
    sampleResponse: { album_id: 1, status: "PUBLISHED" },
  },

  // ROOMS & QUEUE
  {
    id: "rooms-list",
    module: "rooms",
    method: "GET",
    path: "/api/rooms",
    summary: "Listar salas de música activas",
    description: "Obtiene salas públicas/privadas, oyentes activos y pista actual.",
    authRequired: false,
    sampleResponse: {
      rooms: [{ id: 1, name: "Late Night Dub", listeners: 14, now_playing_track_id: 4 }],
    },
  },
  {
    id: "rooms-create",
    module: "rooms",
    method: "POST",
    path: "/api/rooms",
    summary: "Crear una sala de música",
    description: "Inicializa el estado de la sala y su `RoomHub` para eventos en tiempo real.",
    authRequired: true,
    sampleBody: { name: "Lo-Fi & Chill", is_private: false },
    sampleResponse: { id: 2, name: "Lo-Fi & Chill", status: "active" },
  },
  {
    id: "rooms-enqueue",
    module: "rooms",
    method: "POST",
    path: "/api/rooms/{room_id}/queue",
    summary: "Encolar pista en la sala",
    description: "Añade un `track_id` a la cola compartida y notifica por WebSocket (`track_queued`).",
    authRequired: true,
    sampleBody: { track_id: 4 },
    sampleResponse: { queued: true, track_id: 4, votes: 0 },
  },
  {
    id: "rooms-vote",
    module: "rooms",
    method: "POST",
    path: "/api/rooms/{room_id}/queue/{track_id}/vote",
    summary: "Votar o quitar voto en la cola",
    description: "Alterna el voto del usuario y reordena la cola por puntuación (`vote_updated`).",
    authRequired: true,
    sampleBody: { user_id: 1 },
    sampleResponse: { track_id: 4, votes: 5, voted: true },
  },
  {
    id: "rooms-next",
    module: "rooms",
    method: "POST",
    path: "/api/rooms/{room_id}/next",
    summary: "Avanzar a la pista más votada",
    description: "Promueve el tema con más votos a `now_playing` y difunde `now_playing_changed`.",
    authRequired: true,
    sampleResponse: { now_playing: { track_id: 4, is_playing: true } },
  },

  // USERS
  {
    id: "users-me",
    module: "users",
    method: "GET",
    path: "/api/users/me",
    summary: "Perfil del usuario autenticado",
    description: "Devuelve datos de cuenta, plan actual, rol y preferencias del usuario.",
    authRequired: true,
    sampleResponse: { id: 1, username: "dj_nova", plan: "FREE", role: "user" },
  },
  {
    id: "users-by-id",
    module: "users",
    method: "GET",
    path: "/api/users/{id}",
    summary: "Consultar perfil público de usuario",
    description: "Obtiene información pública, avatar y actividad en salas o playlists.",
    authRequired: false,
    sampleResponse: { id: 1, username: "dj_nova", bio: "Curador de breaks y ambient" },
  },
  {
    id: "users-update",
    module: "users",
    method: "PATCH",
    path: "/api/users/{id}",
    summary: "Actualizar perfil de usuario",
    description: "Modifica nombre visible, bio o ajustes de reproducción del usuario.",
    authRequired: true,
    sampleBody: { bio: "Nuevos sets cada viernes" },
    sampleResponse: { id: 1, updated: true },
  },

  // ARTISTS & STUDIO
  {
    id: "artists-list",
    module: "artists",
    method: "GET",
    path: "/api/artists",
    summary: "Listar artistas",
    description: "Catálogo de artistas verificados y creadores con sus métricas básicas.",
    authRequired: false,
    sampleResponse: {
      artists: [{ id: 7, name: "Kairo Wave", verified: true, followers: 1280 }],
    },
  },
  {
    id: "artists-detail",
    module: "artists",
    method: "GET",
    path: "/api/artists/{id}",
    summary: "Detalle de artista y discografía",
    description: "Devuelve biografía, lanzamientos y pistas asociadas al artista.",
    authRequired: false,
    sampleResponse: { id: 7, name: "Kairo Wave", tracks_count: 14 },
  },
  {
    id: "studio-releases",
    module: "studio",
    method: "GET",
    path: "/api/studio/releases",
    summary: "Lanzamientos del creador en Studio",
    description: "Lista borradores, archivos subidos y publicaciones del estudio del creador.",
    authRequired: true,
    sampleResponse: {
      releases: [{ id: 21, title: "Night Bus EP", state: "published" }],
    },
  },
  {
    id: "uploads-init",
    module: "uploads",
    method: "POST",
    path: "/api/uploads",
    summary: "Subir archivo de audio con SHA-256",
    description: "Recibe archivo o chunks, verifica integridad SHA-256 y prepara la pista.",
    authRequired: true,
    sampleBody: { filename: "track.flac", sha256: "e3b0c44298fc1c149afbf4c8996fb924..." },
    sampleResponse: { upload_id: "upl_9821", verified: true },
  },

  // AUTH & 2FA (REDIS)
  {
    id: "auth-login-2fa",
    module: "auth",
    method: "POST",
    path: "/api/auth/login",
    summary: "Paso 1 login: valida credenciales y emite reto 2FA",
    description:
      "Verifica email y password, genera un código OTP de 6 dígitos en Redis (TTL 300s, máx. 5 intentos) y responde 202 Accepted con challenge_id.",
    authRequired: false,
    sampleBody: { email: "user@example.com", password: "********" },
    sampleResponse: {
      requires_2fa: true,
      challenge_id: "550e8400-e29b-41d4-a716-446655440000",
      expires_in: 300,
    },
  },
  {
    id: "auth-verify-2fa",
    module: "auth",
    method: "POST",
    path: "/api/auth/verify-2fa",
    summary: "Paso 2 login: verifica OTP 2FA y entrega Bearer token",
    description:
      "Consume el challenge de un solo uso en Redis, guarda SessionData (user_id, role) con TTL 86400s y devuelve access_token y user.",
    authRequired: false,
    sampleBody: {
      challenge_id: "550e8400-e29b-41d4-a716-446655440000",
      code: "123456",
    },
    sampleResponse: {
      access_token: "6f4a9c2e-8b1d-4e3f-9a0b-123456789abc",
      token_type: "Bearer",
      expires_in: 86400,
      user: { id: 1, email: "user@example.com", display_name: "dj_nova", role: "LISTENER" },
    },
  },

  // DIRECT MESSAGES (REALTIME + PERSISTENCE)
  {
    id: "dm-conversation",
    module: "dm",
    method: "GET",
    path: "/api/dm/{user_id}",
    summary: "Obtener historial de chat directo",
    description:
      "Devuelve mensajes ordenados cronológicamente entre `user_id` y `with_user_id` (query).",
    authRequired: true,
    sampleResponse: {
      id: 1,
      sender_id: 1,
      receiver_id: 2,
      body: "Hola, ¿escuchaste el nuevo tema?",
      read_at: null,
      created_at: "2026-11-28T20:00:00Z",
    },
  },
  {
    id: "dm-send",
    module: "dm",
    method: "POST",
    path: "/api/dm/{receiver_id}",
    summary: "Enviar mensaje directo y emitir por DmHub",
    description:
      "Persiste el mensaje directo en base de datos y lo envía en tiempo real por `DmHub` al destinatario y remitente.",
    authRequired: true,
    sampleBody: { sender_id: 1, body: "Te paso el enlace de la sala" },
    sampleResponse: {
      id: 2,
      sender_id: 1,
      receiver_id: 2,
      body: "Te paso el enlace de la sala",
      read_at: null,
      created_at: "2026-11-28T20:01:00Z",
    },
  },
  {
    id: "dm-ws",
    module: "dm",
    method: "GET",
    path: "/api/dm/ws/{user_id}",
    summary: "WebSocket de mensajería directa en tiempo real",
    description:
      "Abre canal WebSocket suscrito a `DmHub` para recibir mensajes/eventos y enviar `dm:send` en vivo.",
    authRequired: true,
    sampleResponse: {
      event: "dm:send",
      receiver_id: 2,
      body: "Mensaje en tiempo real por WS",
    },
  },

  // TICKETS, ADMIN MINI-CHAT & FIRST-LINE BOT
  {
    id: "tickets-create",
    module: "tickets",
    method: "POST",
    path: "/api/tickets",
    summary: "Crear ticket de soporte o bug",
    description:
      "Crea un ticket (opcionalmente vinculado a `track_id` o `album_id`) y guarda su mensaje inicial.",
    authRequired: true,
    sampleBody: {
      user_id: 1,
      track_id: 4,
      subject: "Corte de audio en minuto 1:20",
      category: "MUSIC_ISSUE",
      priority: "NORMAL",
      initial_message: "Se corta el audio a los 80 segundos",
    },
    sampleResponse: {
      id: 1,
      user_id: 1,
      track_id: 4,
      status: "OPEN",
      messages: [{ id: 1, sender_role: "USER", body: "Se corta el audio a los 80 segundos" }],
    },
  },
  {
    id: "tickets-list",
    module: "tickets",
    method: "GET",
    path: "/api/tickets",
    summary: "Listar tickets con filtros",
    description:
      "Lista tickets filtrables por `user_id`, `status`, `track_id` o `album_id` junto con sus mensajes.",
    authRequired: true,
    sampleResponse: {
      id: 1,
      subject: "Corte de audio en minuto 1:20",
      status: "BOT_ANSWERED",
      messages: [],
    },
  },
  {
    id: "tickets-detail",
    module: "tickets",
    method: "GET",
    path: "/api/tickets/{id}",
    summary: "Obtener ticket y su mini chat",
    description: "Devuelve el ticket y todo el hilo de mensajes (`USER`, `BOT`, `ADMIN`).",
    authRequired: true,
    sampleResponse: {
      id: 1,
      status: "IN_PROGRESS",
      assigned_admin_id: 9,
      messages: [
        { id: 1, sender_role: "USER", body: "Se corta el audio a los 80 segundos" },
        { id: 2, sender_role: "BOT", body: "Hola, soy el asistente del soporte..." },
        { id: 3, sender_role: "ADMIN", body: "Revisando el asset de la pista #4." },
      ],
    },
  },
  {
    id: "tickets-message",
    module: "tickets",
    method: "POST",
    path: "/api/tickets/{id}/messages",
    summary: "Enviar mensaje en el mini chat del ticket (con bot de primera línea)",
    description:
      "Guarda el mensaje en el hilo del ticket; si escribe `USER` en estado `OPEN` o `BOT_ANSWERED`, el bot responde en primera instancia (o escala a `NEEDS_ADMIN`) y notifica por `DmHub`.",
    authRequired: true,
    sampleBody: {
      sender_id: 1,
      sender_role: "USER",
      body: "No me sirve, necesito que lo revise un admin",
    },
    sampleResponse: {
      id: 4,
      ticket_id: 1,
      sender_id: 1,
      sender_role: "USER",
      body: "No me sirve, necesito que lo revise un admin",
      created_at: "2026-11-28T20:10:00Z",
    },
  },
  {
    id: "tickets-update",
    module: "tickets",
    method: "PATCH",
    path: "/api/tickets/{id}",
    summary: "Actualizar estado o asignar admin a un ticket",
    description:
      "Permite cambiar el estado (`OPEN`, `BOT_ANSWERED`, `NEEDS_ADMIN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`) y asignar `assigned_admin_id`.",
    authRequired: true,
    sampleBody: { status: "RESOLVED", assigned_admin_id: 9 },
    sampleResponse: { id: 1, status: "RESOLVED", assigned_admin_id: 9 },
  },

  // ADMINS
  {
    id: "admin-users",
    module: "admins",
    method: "GET",
    path: "/api/admin/users",
    summary: "Gestión administrativa de usuarios",
    description: "Listado de cuentas, estados, roles y planes para moderación y soporte.",
    authRequired: true,
    sampleResponse: {
      users: [{ id: 1, email: "user@example.com", role: "user", status: "active" }],
    },
  },

  // WEBRTC SIGNALING
  {
    id: "webrtc-room-signal",
    module: "webrtc",
    method: "POST",
    path: "/api/rooms/{room_id}/webrtc/signal",
    summary: "Señalización WebRTC en sala (`room`)",
    description:
      "Enruta `offer`, `answer`, `ice-candidate` o `peer-announce` dentro de una sala.",
    authRequired: true,
    sampleBody: {
      type: "peer-announce",
      scope: "room",
      room_id: 1,
      resource_id: null,
      peer_id: "peer-1-abc",
    },
    sampleResponse: { delivered: true, scope: "room" },
  },
  {
    id: "webrtc-global-signal",
    module: "webrtc",
    method: "POST",
    path: "/api/webrtc/signal",
    summary: "Señalización WebRTC `swarm` y `direct`",
    description:
      "Coordina pares para intercambio directo o por enjambre (`SignalHub`).",
    authRequired: true,
    sampleBody: {
      type: "peer-announce",
      scope: "swarm",
      room_id: null,
      resource_id: "track-4",
      peer_id: "peer-1-abc",
      available_resources: ["track-4"],
    },
    sampleResponse: { delivered: true, scope: "swarm" },
  },

  // AI SERVICE (RAG, RECOMMENDATIONS & AUDIO)
  {
    id: "ai-rag-ingest",
    module: "ai",
    method: "POST",
    path: "/api/ai/rag/documents",
    summary: "Ingestar documento de conocimiento con embedding",
    description:
      "Calcula el embedding del documento con `nomic-embed-text` vía `ai-service` y lo almacena para búsquedas RAG.",
    authRequired: true,
    sampleBody: {
      id: "doc-rooms-1",
      title: "Reglas de salas de música",
      content:
        "En Music Room cada sala permite escuchar pistas compartidas, chatear en tiempo real y pedir recomendaciones.",
      category: "rooms",
    },
    sampleResponse: {
      id: "doc-rooms-1",
      dimensions: 768,
      stored: true,
    },
  },
  {
    id: "ai-rag-query",
    module: "ai",
    method: "POST",
    path: "/api/ai/rag/query",
    summary: "Consultar asistente RAG de Music Room",
    description:
      "Vectoriza la pregunta, recupera los `top_k` documentos más similares por coseno y genera una respuesta con `qwen3.5:4b`.",
    authRequired: false,
    sampleBody: {
      question: "¿Qué se puede hacer en las salas de Music Room?",
      top_k: 3,
      category: "rooms",
    },
    sampleResponse: {
      answer:
        "En las salas de Music Room puedes escuchar pistas compartidas, chatear en tiempo real y pedir recomendaciones.",
      sources: [{ id: "doc-rooms-1", title: "Reglas de salas de música", score: 0.86 }],
      chat_model: "qwen3.5:4b",
      embed_model: "nomic-embed-text",
    },
  },
  {
    id: "ai-recommendations",
    module: "ai",
    method: "GET",
    path: "/api/ai/recommendations",
    summary: "Obtener recomendaciones musicales personalizadas",
    description:
      "Calcula recomendaciones según preferencias musicales, historial y artistas/pistas seguidas a través de `ai-service`.",
    authRequired: false,
    sampleResponse: {
      recommendations: [
        { id: 2, title: "Neon Pulse", genre: "synthwave", score: 4 },
      ],
      embed_model: "nomic-embed-text",
    },
  },
  {
    id: "ai-audio-transcribe",
    module: "ai",
    method: "POST",
    path: "/api/ai/audio/transcribe",
    summary: "Transcribir audio a texto y traducir opcionalmente",
    description:
      "Convierte el archivo de audio a WAV mono de 16 kHz con `ffmpeg`, lo transcribe con `whisper.cpp` y traduce si se indica `translate_to`.",
    authRequired: true,
    sampleBody: {
      file: "<multipart binary audio>",
      language: "es",
      translate_to: "en",
    },
    sampleResponse: {
      text: "Letra o transcripción detectada del audio",
      translation: "Detected audio transcript or lyrics",
      raw_output: "[00:00.000 --> 00:03.200] Letra o transcripción detectada del audio",
    },
  },
];