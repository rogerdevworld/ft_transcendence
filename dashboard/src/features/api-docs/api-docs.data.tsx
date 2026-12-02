export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiModule =
  | "tracks"
  | "albums"
  | "rooms"
  | "users"
  | "artists"
  | "admins"
  | "playlists"
  | "studio"
  | "uploads"
  | "auth"
  | "dm"
  | "tickets"
  | "notifications"
  | "events"
  | "webrtc"
  | "ai"
  | "spotify";


export interface ApiEndpoint {
  id: string;
  module: ApiModule;
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
  authRequired: boolean;
  testable?: boolean;
  sampleBody?: Record<string, unknown>;
  sampleResponse: Record<string, unknown> | unknown[];
}

/**
 * Flujos de autenticación actuales:
 * - Login local (Auth 2FA + Sesión en Redis):
 *   1) POST /api/auth/login -> Valida email y password, genera un challenge 2FA de 6 dígitos
 *      en Redis (`auth:2fa:{challenge_id}`, TTL 300s, máx. 5 intentos) y responde 202 Accepted.
 *   2) POST /api/auth/verify-2fa -> Verifica `challenge_id` y `code`, consume el challenge de un
 *      solo uso, crea la sesión en Redis (`auth:session:{token}`, TTL 86400s) con `SessionData`
 *      (`user_id`, `role`) y devuelve el `access_token` (`Bearer`).
 * - Login externo (OAuth 2.0 Google / Intra 42):
 *   1) GET /api/auth/google o GET /api/auth/42 -> Guarda `state` efímero en Redis (`auth:oauth:state:{provider}:{state}`,
 *      TTL 300s) y redirige al proveedor.
 *   2) GET /api/auth/google/callback o GET /api/auth/42/callback -> Valida y consume `state`, intercambia `code`
 *      por token y perfil, resuelve/vincula/crea el usuario en `users` (`google_id` / `intra_id` o `email`) y
 *      abre la misma sesión en Redis (`auth:session:{token}`, TTL 86400s) devolviendo `access_token` (`Bearer`).
 * - Peticiones autenticadas -> Se envía `Authorization: Bearer <access_token>` en las cabeceras;
 *   `CurrentUser` resuelve el rol vigente y las acciones de publicación exigen artista aprobado o ADMIN.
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
      endpoint: "GET /api/auth/google | GET /api/auth/42 (+ /callback)",
      detail:
        "Valida state en Redis (300s), vincula o crea usuario en users (google_id / intra_id / email) y emite sesión Bearer en Redis (86400s).",
    },
    {
      step: 4,
      endpoint: "Header Authorization: Bearer <token>",
      detail:
        "Resuelto en backend vía extractor CurrentUser; publicar requiere ARTIST aprobado o ADMIN y los cambios se limitan al propietario.",
    },
  ],
} as const;

/**
 * Microservicio local de IA (`ai-service` en red `music_rooms_net`, proxy desde `backend` en `/api/ai/*`):
 * - Embeddings y RAG: `nomic-embed-text` para vectores y similitud coseno; `qwen3.5:4b` en Ollama para generar respuestas.
 * - Recomendaciones para Discover: puntúa el catálogo publicado según la intención del prompt,
 *   formato solicitado y artistas seguidos cuando la persona está autenticada.
 * - Voz a texto y traducción: convierte audio con `ffmpeg` (WAV mono 16 kHz), transcribe con `whisper.cpp` (`whisper-cli`) y opcionalmente traduce con `qwen3.5:4b`.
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
      name: "Discover Recommendations",
      endpoints: ["GET /api/ai/recommendations", "POST /api/ai/recommendations"],
      detail:
        "POST acepta request_text y puntúa contenidos publicados por coincidencia temática, intención de aprender/escuchar/ver y artistas seguidos si hay sesión.",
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
      "Requiere ARTIST aprobado o ADMIN. Las pistas creadas por artistas quedan UNDER_REVIEW hasta que ADMIN las apruebe.",
    authRequired: true,
    sampleBody: {
      title: "Analog Echo",
      artist: "Kairo Wave",
      album_id: 1,
      media_kind: "AUDIO",
      duration_secs: 205,
      lyrics: [{ time_ms: 0, end_ms: 2800, text: "Intro synth" }],
    },
    sampleResponse: { id: 12, status: "UNDER_REVIEW" },
  },
  {
    id: "tracks-update",
    module: "tracks",
    method: "PATCH",
    path: "/api/tracks/{id}",
    summary: "Editar metadatos, álbum o letras de una pista",
    description:
      "El artista propietario o ADMIN puede editar metadatos. Los cambios de un artista vuelven a poner la pista UNDER_REVIEW.",
    authRequired: true,
    sampleBody: {
      title: "Analog Echo (Remaster)",
      album_id: 1,
      lyrics: [{ time_ms: 1000, end_ms: 4000, text: "Updated lyric line" }],
    },
    sampleResponse: { id: 12, title: "Analog Echo (Remaster)", updated: true },
  },
  {
    id: "tracks-delete",
    module: "tracks",
    method: "DELETE",
    path: "/api/tracks/{id}",
    summary: "Eliminar canción propia",
    description: "El artista propietario o ADMIN puede eliminar la canción.",
    authRequired: true,
    sampleResponse: { status: 204 },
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
      "Solo ADMIN puede aprobar, rechazar o devolver a revisión un lanzamiento. Los archivos pendientes no aparecen en catálogo ni se pueden reproducir.",
    authRequired: true,
    sampleBody: {
      action: "UNDER_REVIEW",
      reason: "Revisión de derechos / audio",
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
    testable: false,
    sampleResponse: { status: 206, content_type: "audio/mpeg", accept_ranges: "bytes" },
  },
  {
    id: "tracks-play",
    module: "tracks",
    method: "POST",
    path: "/api/tracks/{id}/plays",
    summary: "Registrar una reproducción",
    description: "Registra una reproducción de contenido publicado. Los vídeos cuentan como visualizaciones; el resto como escuchas. La sesión es opcional.",
    authRequired: false,
    sampleResponse: { status: 204 },
  },

  // ALBUMS
  {
    id: "albums-list",
    module: "albums",
    method: "GET",
    path: "/api/albums",
    summary: "Listar álbumes",
    description: "Devuelve álbumes publicados y los álbumes propios pendientes del usuario autenticado. ADMIN puede verlos todos.",
    authRequired: true,
    sampleResponse: [
      {
        id: 1,
        title: "Demo Album",
        artist: "Artista Demo",
        owner_id: 7,
        status: "PUBLISHED",
        images: [{ url: "/api/uploads/images/cover.webp", width: 512, height: 512 }],
        tracks_count: 2,
        tracks: [],
      },
    ],
  },
  {
    id: "albums-create",
    module: "albums",
    method: "POST",
    path: "/api/albums",
    summary: "Crear álbum y vincular pistas",
    description:
      "Crea un álbum y asocia pistas propias. Requiere ARTIST aprobado o ADMIN; los álbumes de artistas quedan UNDER_REVIEW hasta que ADMIN los apruebe.",
    authRequired: true,
    sampleBody: {
      title: "Demo Album",
      artist: "Artista Demo",
      images: [{ url: "/api/uploads/images/cover.webp", width: 512, height: 512 }],
      track_ids: [1, 2],
    },
    sampleResponse: { id: 1, title: "Demo Album", tracks_count: 2 },
  },
  {
    id: "albums-detail",
    module: "albums",
    method: "GET",
    path: "/api/albums/{id}",
    summary: "Obtener detalle de álbum",
    description: "Devuelve información del álbum y pistas vinculadas si está publicado o pertenece al usuario autenticado.",
    authRequired: true,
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
      "El artista propietario o ADMIN puede editar metadatos e imágenes y administrar pistas asociadas. Cada edición del artista devuelve el álbum a UNDER_REVIEW; solo ADMIN puede cambiar el estado directamente.",
    authRequired: true,
    sampleBody: {
      title: "Demo Album Editado",
      images: [{ url: "/api/uploads/images/cover-new.webp", width: 512, height: 512 }],
      add_track_ids: [3],
      remove_track_ids: [2],
    },
    sampleResponse: {
      id: 1,
      title: "Demo Album Editado",
      tracks_count: 1,
      tracks: [{ id: 1 }],
    },
  },
  {
    id: "albums-moderate",
    module: "albums",
    method: "POST",
    path: "/api/albums/{id}/moderate",
    summary: "Moderar álbum",
    description: "Solo ADMIN puede cambiar el estado de publicación y dejar una nota de moderación.",
    authRequired: true,
    sampleBody: { status: "PUBLISHED", moderation_note: "Aprobado" },
    sampleResponse: { id: 1, title: "Demo Album", status: "PUBLISHED" },
  },
  {
    id: "albums-delete",
    module: "albums",
    method: "DELETE",
    path: "/api/albums/{id}",
    summary: "Eliminar álbum",
    description:
      "El propietario o ADMIN puede eliminar el álbum. Las pistas quedan desvinculadas (`album_id = null`), no se borran.",
    authRequired: true,
    sampleResponse: { id: 1, deleted: true },
  },
  {
    id: "albums-moderate",
    module: "albums",
    method: "POST",
    path: "/api/albums/{id}/moderate",
    summary: "Moderar álbum",
    description: "Solo ADMIN puede cambiar el estado de moderación del álbum.",
    authRequired: true,
    sampleBody: { status: "PUBLISHED", moderation_note: "Aprobado" },
    sampleResponse: { album_id: 1, status: "PUBLISHED" },
  },

  // ROOMS & QUEUE
  {
    id: "rooms-list",
    module: "rooms",
    method: "GET",
    path: "/api/rooms",
    summary: "Listar salas de música activas",
    description: "Lista salas públicas y propias. ADMIN puede consultar todas; requiere sesión.",
    authRequired: true,
    sampleResponse: [
      { id: 1, owner_id: 7, title: "Late Night Dub", visibility: "PUBLIC", vote_license: "EVERYONE" },
    ],
  },
  {
    id: "rooms-create",
    module: "rooms",
    method: "POST",
    path: "/api/rooms",
    summary: "Crear una sala de música",
    description: "Crea una sala que pertenece al usuario autenticado; no acepta un owner_id arbitrario.",
    authRequired: true,
    sampleBody: { title: "Lo-Fi & Chill", visibility: "PUBLIC", vote_license: "EVERYONE" },
    sampleResponse: { id: 2, owner_id: 7, title: "Lo-Fi & Chill", visibility: "PUBLIC", vote_license: "EVERYONE" },
  },
  {
    id: "rooms-detail",
    module: "rooms",
    method: "GET",
    path: "/api/rooms/{id}",
    summary: "Consultar una sala",
    description: "Devuelve la sala si es pública o pertenece al usuario autenticado.",
    authRequired: true,
    sampleResponse: { id: 2, owner_id: 7, title: "Lo-Fi & Chill", visibility: "PUBLIC", vote_license: "EVERYONE" },
  },
  {
    id: "rooms-update",
    module: "rooms",
    method: "PATCH",
    path: "/api/rooms/{id}",
    summary: "Actualizar una sala",
    description: "El propietario o ADMIN puede editar el título, visibilidad y reglas de votación.",
    authRequired: true,
    sampleBody: { title: "Lo-Fi Radio", visibility: "PRIVATE", vote_license: "MEMBERS_ONLY" },
    sampleResponse: { id: 2, owner_id: 7, title: "Lo-Fi Radio", visibility: "PRIVATE", vote_license: "MEMBERS_ONLY" },
  },
  {
    id: "rooms-delete",
    module: "rooms",
    method: "DELETE",
    path: "/api/rooms/{id}",
    summary: "Eliminar una sala propia",
    description: "El propietario o ADMIN puede eliminar la sala.",
    authRequired: true,
    sampleResponse: { status: 204 },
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
    sampleResponse: { track_id: 4, votes: 0 },
  },
  {
    id: "rooms-vote",
    module: "rooms",
    method: "POST",
    path: "/api/rooms/{room_id}/queue/{track_id}/vote",
    summary: "Votar o quitar voto en la cola",
    description: "Alterna el voto del usuario autenticado y reordena la cola por puntuación.",
    authRequired: true,
    sampleBody: {},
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
  {
    id: "rooms-websocket",
    module: "rooms",
    method: "GET",
    path: "/api/rooms/{room_id}/ws",
    summary: "Eventos en tiempo real de una sala",
    description: "WebSocket de sala; envía snapshot, cambios de cola, votos y miembros. No se puede invocar desde el probador HTTP.",
    authRequired: true,
    testable: false,
    sampleResponse: { event: "room_snapshot", room_id: 2, queue: [], now_playing: null },
  },

  // USERS
  {
    id: "users-me",
    module: "users",
    method: "GET",
    path: "/api/users/me",
    summary: "Perfil del usuario autenticado",
    description: "Devuelve datos de cuenta, estado de solicitud de artista y campos del perfil público.",
    authRequired: true,
    sampleResponse: {
      id: 1,
      email: "dj_nova@example.com",
      display_name: "DJ Nova",
      role: "LISTENER",
      subscription_plan: "FREE",
      country: "ES",
      images: [],
      artist_application_status: "NONE",
      creator_type: "MUSICIAN",
      artist_bio: null,
      banner_image: null,
    },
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
    description:
      "Permite actualizar datos personales. Solo un artista aprobado o ADMIN puede editar la categoría, biografía y banner público; solo ADMIN puede cambiar el plan.",
    authRequired: true,
    sampleBody: { display_name: "DJ Nova", country: "ES", images: [] },
    sampleResponse: {
      id: 1,
      email: "dj_nova@example.com",
      display_name: "DJ Nova",
      role: "LISTENER",
      subscription_plan: "FREE",
      country: "ES",
      images: [],
    },
  },
  {
    id: "users-delete",
    module: "users",
    method: "DELETE",
    path: "/api/users/{id}",
    summary: "Eliminar cuenta propia",
    description: "El usuario autenticado puede eliminar su propia cuenta; ADMIN también puede eliminarla.",
    authRequired: true,
    sampleResponse: { status: 204 },
  },
  {
    id: "artist-application",
    module: "artists",
    method: "POST",
    path: "/api/users/me/artist-application",
    summary: "Solicitar aprobación como artista",
    description: "Un usuario LISTENER envía una presentación de 20 a 2000 caracteres y su categoría (`SINGER`, `MUSICIAN`, `COMEDIAN`, `ACTOR`, `FILMMAKER`, `DANCER`, `PODCASTER`, `CREATOR` o `OTHER`). ADMIN debe aprobar la solicitud antes de que pueda publicar.",
    authRequired: true,
    sampleBody: { creator_type: "SINGER", message: "Soy cantante y quiero publicar mis lanzamientos..." },
    sampleResponse: { role: "LISTENER", creator_type: "SINGER", artist_application_status: "PENDING" },
  },
  {
    id: "users-create",
    module: "users",
    method: "POST",
    path: "/api/users",
    summary: "Registrar / crear nuevo usuario",
    description:
      "Registra una cuenta pública con rol `LISTENER` y plan `FREE`. Los valores `role` y `subscription_plan` solo pueden cambiarse mediante un flujo autorizado de administración.",
    authRequired: false,
    sampleBody: {
      email: "nuevo@example.com",
      password: "********",
      display_name: "Nuevo DJ",
    },
    sampleResponse: {
      id: 5,
      email: "nuevo@example.com",
      display_name: "Nuevo DJ",
      role: "LISTENER",
      subscription_plan: "FREE",
      uri: "app:user:5",
    },
  },
  // ARTISTS & STUDIO
  {
    id: "artists-list",
    module: "artists",
    method: "GET",
    path: "/api/artists",
    summary: "Listar artistas",
    description: "Lista perfiles públicos de artistas aprobados.",
    authRequired: false,
    sampleResponse: [
      { id: 7, display_name: "Kairo Wave", artist_bio: "Productor musical.", banner_image: null, images: [], country: "ES" },
    ],
  },
  {
    id: "artists-detail",
    module: "artists",
    method: "GET",
    path: "/api/artists/{id}",
    summary: "Detalle de artista y discografía",
    description: "Devuelve el perfil público de un artista aprobado, su banner y solo lanzamientos publicados.",
    authRequired: false,
    sampleResponse: {
      id: 7,
      display_name: "Kairo Wave",
      creator_type: "MUSICIAN",
      artist_bio: "Productor musical.",
      banner_image: "/api/uploads/images/banner.webp",
      releases: [],
    },
  },
  {
    id: "studio-releases",
    module: "studio",
    method: "GET",
    path: "/api/me/studio/releases",
    summary: "Lanzamientos del creador en Studio",
    description:
      "Lista los lanzamientos propios del artista aprobado y su estado de moderación. ADMIN puede consultar todos.",
    authRequired: true,
    sampleResponse: [
      {
        id: 21,
        title: "Night Bus EP",
        artist: "Kairo Wave",
        album_id: 4,
        owner_id: 7,
        images: [{ url: "/api/uploads/images/night-bus.webp" }],
        status: "PUBLISHED",
      },
    ],
  },
  {
    id: "uploads-image",
    module: "uploads",
    method: "POST",
    path: "/api/uploads/images",
    summary: "Subir imagen para perfil, pista o álbum",
    description:
      "Recibe un archivo multipart `file` (JPEG, PNG o WebP, máximo 10 MB) y devuelve una URL reutilizable para avatares o portadas de pista/álbum. Requiere sesión.",
    authRequired: true,
    testable: false,
    sampleResponse: {
      image: { url: "/api/uploads/images/avatar.webp", width: 512, height: 512 },
      size_bytes: 4096,
      sha256: "e3b0c44298fc1c149afbf4c8996fb924...",
    },
  },
  {
    id: "uploads-media",
    module: "uploads",
    method: "POST",
    path: "/api/uploads/media",
    summary: "Subir audio o vídeo de creador",
    description:
      "Recibe multipart con `file`, `title`, `artist`, `media_kind` opcional (AUDIO, VIDEO, PODCAST o AUDIOBOOK), `album_id` opcional e `images` como JSON de portadas. Máximo 500 MB para el medio y 10 MB por imagen. Requiere ARTIST aprobado o ADMIN. Los envíos de artistas quedan UNDER_REVIEW hasta aprobación administrativa.",
    authRequired: true,
    testable: false,
    sampleBody: {
      file: "<archivo multipart>",
      title: "Night Bus",
      artist: "Kairo Wave",
      media_kind: "AUDIO",
      album_id: 4,
      images: '[{"url":"/api/uploads/images/night-bus.webp"}]',
    },
    sampleResponse: {
      track_id: 21,
      title: "Night Bus",
      artist: "Kairo Wave",
      media_kind: "AUDIO",
      album_id: 4,
      images: '[{"url":"/api/uploads/images/night-bus.webp"}]',
      sha256: "e3b0c44298fc1c149afbf4c8996fb924...",
      asset: { file_size: 4096, chunk_size: 1048576, total_chunks: 1, mime_type: "audio/mpeg" },
    },
  },

  // AUTH, 2FA & OAUTH (REDIS)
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
  {
    id: "auth-google-login",
    module: "auth",
    method: "GET",
    path: "/api/auth/google",
    summary: "Inicia login con Google OAuth 2.0",
    description:
      "Genera un state de un solo uso en Redis (`auth:oauth:state:google:{state}`, TTL 300s) y redirige al consentimiento de Google.",
    authRequired: false,
    testable: false,
    sampleResponse: {
      status: 307,
      redirect_to: "https://accounts.google.com/o/oauth2/v2/auth?...",
    },
  },
  {
    id: "auth-google-callback",
    module: "auth",
    method: "GET",
    path: "/api/auth/google/callback",
    summary: "Callback Google OAuth: vincula/crea usuario y abre sesión Redis",
    description:
      "Valida y consume `state` en Redis, intercambia `code` por token y perfil de Google, vincula por `google_id` o `email` (o crea usuario en `users`) y devuelve `access_token` Bearer con sesión en Redis.",
    authRequired: false,
    testable: false,
    sampleResponse: {
      access_token: "9b1d4e3f-6f4a-4c2e-9a0b-abcdef123456",
      token_type: "Bearer",
      expires_in: 86400,
      user: { id: 3, email: "user@gmail.com", display_name: "Usuario Google", role: "LISTENER" },
    },
  },
  {
    id: "auth-42-login",
    module: "auth",
    method: "GET",
    path: "/api/auth/42",
    summary: "Inicia login con Intra 42 OAuth 2.0",
    description:
      "Genera un state de un solo uso en Redis (`auth:oauth:state:42:{state}`, TTL 300s) y redirige a la autorización de Intra 42.",
    authRequired: false,
    testable: false,
    sampleResponse: {
      status: 307,
      redirect_to: "https://api.intra.42.fr/oauth/authorize?...",
    },
  },
  {
    id: "auth-42-callback",
    module: "auth",
    method: "GET",
    path: "/api/auth/42/callback",
    summary: "Callback Intra 42 OAuth: vincula/crea usuario y abre sesión Redis",
    description:
      "Valida y consume `state` en Redis, intercambia `code` por token y `/v2/me` de 42, vincula por `intra_id` o `email` (o crea usuario en `users`) y devuelve `access_token` Bearer con sesión en Redis.",
    authRequired: false,
    testable: false,
    sampleResponse: {
      access_token: "4e3f6f4a-9b1d-4c2e-9a0b-654321fedcba",
      token_type: "Bearer",
      expires_in: 86400,
      user: { id: 4, email: "cadet@student.42.fr", display_name: "cadet_login", role: "LISTENER" },
    },
  },

  // DIRECT MESSAGES (REALTIME + PERSISTENCE)
  {
    id: "dm-conversation",
    module: "dm",
    method: "GET",
    path: "/api/dm/{user_id}?with_user_id={with_user_id}",
    summary: "Obtener historial de chat directo",
    description:
      "Devuelve mensajes ordenados cronológicamente entre el usuario autenticado y `with_user_id`. `user_id` debe ser el ID de la sesión.",
    authRequired: true,
    sampleResponse: [
      { id: 1, sender_id: 1, receiver_id: 2, body: "Hola, ¿escuchaste el nuevo tema?", read_at: null, created_at: "2026-11-28T20:00:00Z" },
    ],
  },
  {
    id: "dm-send",
    module: "dm",
    method: "POST",
    path: "/api/dm/{receiver_id}",
    summary: "Enviar mensaje directo y emitir por DmHub",
    description:
      "Persiste el mensaje; `sender_id` debe coincidir con el usuario autenticado. También notifica a los sockets suscritos.",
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
      "Abre un WebSocket autenticado suscrito a `DmHub`. El ID de ruta debe coincidir con la sesión.",
    authRequired: true,
    testable: false,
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
      "Crea un ticket para el usuario autenticado (opcionalmente vinculado a `track_id` o `album_id`) y guarda su mensaje inicial.",
    authRequired: true,
    sampleBody: {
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
      "Devuelve tickets del usuario autenticado; ADMIN puede ver todos y filtrar por `user_id`, `status`, `track_id` o `album_id`.",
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
    description: "Devuelve el ticket y su hilo. Solo el usuario propietario o ADMIN puede consultarlo.",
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
      "Guarda el mensaje en el hilo. El rol e ID del emisor se derivan de la sesión; si responde el propietario en estado `OPEN` o `BOT_ANSWERED`, el bot responde o escala a `NEEDS_ADMIN`.",
    authRequired: true,
    sampleBody: {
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
      "Solo ADMIN puede cambiar el estado (`OPEN`, `BOT_ANSWERED`, `NEEDS_ADMIN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`) y asignar `assigned_admin_id`.",
    authRequired: true,
    sampleBody: { status: "RESOLVED", assigned_admin_id: 9 },
    sampleResponse: { id: 1, status: "RESOLVED", assigned_admin_id: 9 },
  },

  // NOTIFICATIONS
  {
    id: "notifications-list",
    module: "notifications",
    method: "GET",
    path: "/api/notifications",
    summary: "Listar notificaciones propias",
    description: "Devuelve las notificaciones del usuario autenticado, ordenadas por fecha. Cada notificación incluye tipo, mensaje, recurso relacionado y estado de lectura.",
    authRequired: true,
    sampleResponse: [
      { id: 12, kind: "APPROVAL", title: "Contenido aprobado", body: "Tu publicación ya está disponible.", resource_type: "TRACK", resource_id: 4, read_at: null, created_at: "2026-12-01T10:00:00Z" },
    ],
  },
  {
    id: "notifications-mark-read",
    module: "notifications",
    method: "POST",
    path: "/api/notifications/{id}/read",
    summary: "Marcar notificación como leída",
    description: "Marca como leída una notificación que pertenece al usuario autenticado.",
    authRequired: true,
    sampleResponse: { id: 12, read_at: "2026-12-01T10:05:00Z" },
  },
  {
    id: "notifications-mark-all-read",
    module: "notifications",
    method: "POST",
    path: "/api/notifications/read-all",
    summary: "Marcar todas las notificaciones como leídas",
    description: "Marca como leídas todas las notificaciones pendientes del usuario autenticado.",
    authRequired: true,
    sampleResponse: { updated: 3 },
  },

  // CREATOR EVENTS
  {
    id: "events-list-public",
    module: "events",
    method: "GET",
    path: "/api/events",
    summary: "Listar eventos aprobados",
    description: "Devuelve eventos públicos aprobados. Los eventos pendientes o rechazados no se muestran aquí.",
    authRequired: false,
    sampleResponse: [
      { id: 5, owner_id: 7, title: "Gira de invierno", event_type: "CONCERT", venue: "Madrid", starts_at: "2026-12-12T20:00:00Z", ends_at: "2026-12-12T23:00:00Z", status: "APPROVED" },
    ],
  },
  {
    id: "events-list-mine",
    module: "events",
    method: "GET",
    path: "/api/events/mine",
    summary: "Listar eventos propios",
    description: "Requiere sesión. Devuelve los eventos asociados a la cuenta actual e incluye su estado de moderación.",
    authRequired: true,
    sampleResponse: [
      { id: 6, title: "Concierto pendiente", event_type: "CONCERT", venue: "Barcelona", starts_at: "2026-12-18T20:00:00Z", ends_at: "2026-12-18T22:00:00Z", status: "PENDING", moderation_note: null },
    ],
  },
  {
    id: "events-create",
    module: "events",
    method: "POST",
    path: "/api/events",
    summary: "Crear evento o concierto",
    description: "Un artista aprobado crea eventos en estado PENDING para revisión administrativa; ADMIN puede crear eventos ya aprobados.",
    authRequired: true,
    sampleBody: { title: "Concierto en Barcelona", description: "Presentación en directo", event_type: "CONCERT", venue: "Barcelona", starts_at: "2026-12-18T20:00:00Z", ends_at: "2026-12-18T22:00:00Z" },
    sampleResponse: { id: 6, owner_id: 7, title: "Concierto en Barcelona", event_type: "CONCERT", venue: "Barcelona", status: "PENDING" },
  },
  {
    id: "events-by-artist",
    module: "events",
    method: "GET",
    path: "/api/artists/{id}/events",
    summary: "Listar eventos públicos de un artista",
    description: "Devuelve solo eventos aprobados del perfil de artista indicado.",
    authRequired: false,
    sampleResponse: [
      { id: 5, title: "Gira de invierno", event_type: "CONCERT", venue: "Madrid", starts_at: "2026-12-12T20:00:00Z", ends_at: "2026-12-12T23:00:00Z", status: "APPROVED" },
    ],
  },
  {
    id: "events-moderate",
    module: "events",
    method: "POST",
    path: "/api/events/{id}/moderate",
    summary: "Aprobar o rechazar evento",
    description: "Solo ADMIN. Cambia el estado de moderación y permite añadir una nota visible al creador.",
    authRequired: true,
    sampleBody: { decision: "APPROVE", moderation_note: "Datos del evento verificados." },
    sampleResponse: { id: 6, status: "APPROVED", moderation_note: "Datos del evento verificados." },
  },
  {
    id: "events-list-admin",
    module: "events",
    method: "GET",
    path: "/api/admin/events",
    summary: "Listar todos los eventos para administración",
    description: "Solo ADMIN. Incluye eventos pendientes, aprobados y rechazados para el calendario global.",
    authRequired: true,
    sampleResponse: [
      { id: 6, owner_id: 7, title: "Concierto pendiente", event_type: "CONCERT", venue: "Barcelona", status: "PENDING" },
    ],
  },

  // ADMINS
  {
    id: "admin-users",
    module: "admins",
    method: "GET",
    path: "/api/admin/users",
    summary: "Gestión administrativa de usuarios",
    description: "Solo ADMIN: listado completo de usuarios, perfiles y estado de aprobación.",
    authRequired: true,
    sampleResponse: [
      { id: 1, email: "user@example.com", display_name: "Usuario", role: "LISTENER", creator_type: "MUSICIAN", artist_application_status: "NONE" },
    ],
  },
  {
    id: "admin-users-create",
    module: "admins",
    method: "POST",
    path: "/api/admin/users",
    summary: "Crear usuario desde administración",
    description: "Solo ADMIN. Crea una cuenta con rol y plan FREE.",
    authRequired: true,
    sampleBody: { email: "artist@example.com", password: "example-password", display_name: "Nuevo artista", role: "ARTIST" },
    sampleResponse: { id: 8, email: "artist@example.com", display_name: "Nuevo artista", role: "ARTIST", artist_application_status: "APPROVED" },
  },
  {
    id: "admin-users-detail",
    module: "admins",
    method: "GET",
    path: "/api/admin/users/{id}",
    summary: "Consultar usuario de administración",
    description: "Solo ADMIN puede consultar detalles de una cuenta.",
    authRequired: true,
    sampleResponse: { id: 1, email: "user@example.com", display_name: "Usuario", role: "LISTENER" },
  },
  {
    id: "admin-users-update",
    module: "admins",
    method: "PATCH",
    path: "/api/admin/users/{id}",
    summary: "Editar usuario y rol",
    description: "Solo ADMIN puede actualizar nombre, rol o plan. Asignar ARTIST marca la aprobación como aprobada.",
    authRequired: true,
    sampleBody: { display_name: "Artista actualizado", role: "ARTIST", subscription_plan: "FREE" },
    sampleResponse: { id: 1, display_name: "Artista actualizado", role: "ARTIST" },
  },
  {
    id: "admin-users-delete",
    module: "admins",
    method: "DELETE",
    path: "/api/admin/users/{id}",
    summary: "Eliminar usuario",
    description: "Solo ADMIN puede eliminar una cuenta.",
    authRequired: true,
    sampleResponse: { status: 204 },
  },
  {
    id: "admin-analytics",
    module: "admins",
    method: "GET",
    path: "/api/admin/analytics",
    summary: "Analítica general de la plataforma",
    description: "Solo ADMIN. Devuelve usuarios, artistas, música, podcasts, vídeos, audiolibros, usuarios y salas conectados en Live, escuchas, llamadas externas y rankings.",
    authRequired: true,
    sampleResponse: {
      total_users: 120,
      total_artists: 14,
      total_tracks: 85,
      total_music_tracks: 50,
      total_videos: 12,
      total_podcasts: 15,
      total_audiobooks: 8,
      total_rooms: 6,
      live_users_now: 4,
      live_rooms_now: 2,
      live_rooms: [{ id: 2, title: "Sala en directo", users_now: 3 }],
      total_plays: 930,
      total_views: 184,
      external_api_calls: 32,
      monthly_activity: [{
        month: "2026-12",
        new_users: 12,
        new_artists: 2,
        music_content: 8,
        video_content: 3,
        podcast_content: 2,
        audiobook_content: 1,
        plays: 220,
        views: 41,
        live_joins: 18,
        external_api_calls: 8,
        new_tickets: 4,
      }],
      top_tracks: [{ track_id: 4, title: "Neon Drift", artist: "Kairo Wave", plays: 71 }],
      top_artists: [{ artist: "Kairo Wave", plays: 71 }],
      top_listeners: [{ user_id: 1, display_name: "Oyente demo", plays: 18 }],
      external_api_usage: [{ provider: "SPOTIFY", action: "TRACK_IMPORT", calls: 8 }],
    },
  },
  {
    id: "admin-stats",
    module: "admins",
    method: "GET",
    path: "/api/admin/stats",
    summary: "Estadísticas administrativas básicas",
    description: "Solo ADMIN. Devuelve los totales de usuarios y canciones.",
    authRequired: true,
    sampleResponse: { total_users: 120, total_tracks: 85 },
  },
  {
    id: "admin-tracks",
    module: "admins",
    method: "GET",
    path: "/api/admin/tracks",
    summary: "Listar todas las canciones",
    description: "Solo ADMIN. Incluye canciones publicadas y pendientes de revisión.",
    authRequired: true,
    sampleResponse: [{ id: 4, title: "Neon Drift", artist: "Kairo Wave", status: "UNDER_REVIEW" }],
  },
  {
    id: "admin-tracks-detail",
    module: "admins",
    method: "GET",
    path: "/api/admin/tracks/{id}",
    summary: "Consultar canción de administración",
    description: "Solo ADMIN.",
    authRequired: true,
    sampleResponse: { id: 4, title: "Neon Drift", artist: "Kairo Wave", status: "PUBLISHED" },
  },
  {
    id: "admin-tracks-update",
    module: "admins",
    method: "PATCH",
    path: "/api/admin/tracks/{id}",
    summary: "Editar canción",
    description: "Solo ADMIN puede editar título, artista, duración o si es un anuncio.",
    authRequired: true,
    sampleBody: { title: "Neon Drift (Remaster)", artist: "Kairo Wave", duration_secs: 201 },
    sampleResponse: { id: 4, title: "Neon Drift (Remaster)", artist: "Kairo Wave" },
  },
  {
    id: "admin-tracks-delete",
    module: "admins",
    method: "DELETE",
    path: "/api/admin/tracks/{id}",
    summary: "Eliminar canción",
    description: "Solo ADMIN puede eliminar una canción.",
    authRequired: true,
    sampleResponse: { status: 204 },
  },
  {
    id: "admin-rooms",
    module: "admins",
    method: "GET",
    path: "/api/admin/rooms",
    summary: "Listar todas las salas",
    description: "Solo ADMIN. Incluye salas privadas para administración.",
    authRequired: true,
    sampleResponse: [{ id: 2, owner_id: 1, title: "Lo-Fi", visibility: "PUBLIC", vote_license: "EVERYONE" }],
  },
  {
    id: "admin-rooms-delete",
    module: "admins",
    method: "DELETE",
    path: "/api/admin/rooms/{id}",
    summary: "Eliminar cualquier sala",
    description: "Solo ADMIN puede eliminar salas de otros usuarios.",
    authRequired: true,
    sampleResponse: { status: 204 },
  },
  {
    id: "admin-artist-applications",
    module: "admins",
    method: "GET",
    path: "/api/admin/artist-applications",
    summary: "Solicitudes de perfil de artista pendientes",
    description: "Solo ADMIN puede listar solicitudes pendientes y revisar la presentación del usuario.",
    authRequired: true,
    sampleResponse: [
      {
        id: 7,
        display_name: "DJ Nova",
        email: "dj@example.com",
        message: "Soy productor musical...",
      },
    ],
  },
  {
    id: "admin-moderate-artist-application",
    module: "admins",
    method: "POST",
    path: "/api/admin/artist-applications/{id}",
    summary: "Aprobar o rechazar artista",
    description: "Solo ADMIN puede resolver una solicitud. Al aprobar, asigna ARTIST y habilita el perfil público y el envío de contenido.",
    authRequired: true,
    sampleBody: { decision: "APPROVE" },
    sampleResponse: { id: 7, display_name: "DJ Nova" },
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
    testable: false,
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
    testable: false,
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

  // SPOTIFY INTEGRATION & RAG INDEXING
  {
    id: "spotify-track-get",
    module: "spotify",
    method: "GET",
    path: "/api/spotify/tracks/{external_id}",
    summary: "Consultar pista normalizada desde Spotify",
    description:
      "Solo ADMIN. Consulta Spotify, devuelve los metadatos normalizados y registra la llamada en las métricas.",
    authRequired: true,
    sampleResponse: {
      provider: "spotify",
      external_id: "4cOdK2wGLETKBW3PvgPWqT",
      title: "Never Gonna Give You Up",
      artists: ["Rick Astley"],
      album_title: "Whenever You Need Somebody",
      duration_ms: 213573,
      popularity: 85,
    },
  },
  {
    id: "spotify-track-import",
    module: "spotify",
    method: "POST",
    path: "/api/spotify/tracks/import",
    summary: "Importar pista de Spotify a MariaDB y opcionalmente indexarla en RAG",
    description:
      "Solo ADMIN. Consulta Spotify, hace upsert en `external_tracks` y registra el uso. Si `index_in_rag` es `true`, crea el embedding local de IA.",
    authRequired: true,
    sampleBody: {
      external_id: "4cOdK2wGLETKBW3PvgPWqT",
      album_id: 1,
      index_in_rag: true,
    },
    sampleResponse: {
      id: 1,
      provider: "spotify",
      external_id: "4cOdK2wGLETKBW3PvgPWqT",
      imported: true,
    },
  },

  // AI SERVICE (RAG, RECOMMENDATIONS & AUDIO)
  {
    id: "ai-rag-ingest",
    module: "ai",
    method: "POST",
    path: "/api/ai/rag/documents",
    summary: "Ingestar documento de conocimiento con embedding",
    description:
      "Calcula el embedding del documento con `nomic-embed-text` vía `ai-service`, lo almacena para búsquedas RAG y registra el uso externo.",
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
      "Vectoriza la pregunta, recupera los `top_k` documentos más similares por coseno, genera una respuesta con `qwen3.5:4b` y registra el uso externo.",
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
    summary: "Obtener recomendaciones de catálogo",
    description:
      "Devuelve el ranking de contenidos publicados disponible sin prompt; registra el uso externo.",
    authRequired: false,
    sampleResponse: {
      recommendations: [
        { id: 2, title: "Neon Pulse", genre: "synthwave", score: 4 },
      ],
      embed_model: "nomic-embed-text",
    },
  },
  {
    id: "ai-prompt-recommendations",
    module: "ai",
    method: "POST",
    path: "/api/ai/recommendations",
    summary: "Recomendar contenido para Discover",
    description:
      "Puntúa contenido publicado según el texto de búsqueda y su formato. Si se envía una sesión Bearer, también prioriza artistas seguidos. El límite se restringe a 1–20 resultados.",
    authRequired: false,
    sampleBody: {
      request_text: "Quiero aprender fotografía con podcasts",
      limit: 8,
    },
    sampleResponse: {
      recommendations: [
        {
          id: 12,
          title: "Fotografía sin miedo",
          artist: "Luz en Voz Alta",
          media_kind: "PODCAST",
          score: 9,
        },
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
    testable: false,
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

  //PLAYLISTS
  {
    id: "playlists-list",
    module: "playlists",
    method: "GET",
    path: "/api/playlists",
    summary: "Listar playlists públicas y del usuario",
    description:
      "Devuelve playlists públicas y, si se envía `Authorization: Bearer <token>`, también las privadas del usuario autenticado.",
    authRequired: false,
    sampleResponse: {
      items: [
        {
          id: 1,
          user_id: 1,
          title: "Late Night Synth",
          description: "Selección nocturna",
          is_public: true,
          tracks: [{ track_id: 4, position: 0 }],
        },
      ],
    },
  },
  {
    id: "playlists-create",
    module: "playlists",
    method: "POST",
    path: "/api/playlists",
    summary: "Crear playlist",
    description:
      "Crea una playlist asociada al usuario de la sesión en Redis y vincula opcionalmente `track_ids` en `playlist_tracks`.",
    authRequired: true,
    sampleBody: {
      title: "Late Night Synth",
      description: "Selección nocturna",
      is_public: true,
      track_ids: [1, 4],
    },
    sampleResponse: {
      id: 1,
      user_id: 1,
      title: "Late Night Synth",
      description: "Selección nocturna",
      is_public: true,
      tracks: [
        { track_id: 1, position: 0 },
        { track_id: 4, position: 1 },
      ],
    },
  },
  {
    id: "playlists-detail",
    module: "playlists",
    method: "GET",
    path: "/api/playlists/{id}",
    summary: "Obtener detalle de playlist",
    description:
      "Devuelve la playlist y sus pistas ordenadas por `position`; si es privada, exige ser el propietario.",
    authRequired: false,
    sampleResponse: {
      id: 1,
      user_id: 1,
      title: "Late Night Synth",
      is_public: true,
      tracks: [{ track_id: 4, position: 0 }],
    },
  },
  {
    id: "playlists-update",
    module: "playlists",
    method: "PATCH",
    path: "/api/playlists/{id}",
    summary: "Editar playlist o añadir/quitar pistas",
    description:
      "Actualiza `title`, `description`, `is_public`, añade `add_track_ids` o elimina `remove_track_ids` (solo propietario).",
    authRequired: true,
    sampleBody: {
      title: "Late Night Synth Vol. 2",
      add_track_ids: [7],
      remove_track_ids: [1],
    },
    sampleResponse: {
      id: 1,
      user_id: 1,
      title: "Late Night Synth Vol. 2",
      is_public: true,
      tracks: [
        { track_id: 4, position: 0 },
        { track_id: 7, position: 1 },
      ],
    },
  },
  {
    id: "playlists-delete",
    module: "playlists",
    method: "DELETE",
    path: "/api/playlists/{id}",
    summary: "Eliminar playlist",
    description: "Elimina la playlist y sus relaciones en `playlist_tracks` (solo propietario).",
    authRequired: true,
    sampleResponse: { status: 204 },
  },
];