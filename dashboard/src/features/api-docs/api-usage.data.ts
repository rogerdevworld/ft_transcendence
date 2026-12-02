export interface ApiUsageExample {
  interface: 'Frontend' | 'Dashboard';
  feature: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  purpose: string;
  request?: string;
}

/** Requests issued by the current frontend and admin dashboard. */
export const API_USAGE_EXAMPLES: ApiUsageExample[] = [
  {
    interface: 'Frontend',
    feature: 'Inicio de sesión',
    method: 'POST',
    path: '/api/auth/login',
    purpose: 'Verifica email y contraseña y crea el reto de segundo factor.',
    request: '{ "email": "user@example.com", "password": "…" }'
  },
  {
    interface: 'Frontend',
    feature: 'Registro de cuenta',
    method: 'POST',
    path: '/api/users',
    purpose: 'Crea una cuenta oyente.',
    request: '{ "display_name": "Nombre", "email": "user@example.com", "password": "…" }'
  },
  {
    interface: 'Frontend',
    feature: 'Verificar segundo factor',
    method: 'POST',
    path: '/api/auth/verify-2fa',
    purpose: 'Verifica el código y guarda el token de sesión Bearer.'
  },
  {
    interface: 'Frontend',
    feature: 'Catálogo publicado',
    method: 'GET',
    path: '/api/tracks',
    purpose: 'Carga pistas, podcasts y otros medios publicados.'
  },
  {
    interface: 'Frontend',
    feature: 'Buscar artistas',
    method: 'GET',
    path: '/api/artists?q={query}',
    purpose: 'Filtra el directorio de artistas por nombre o tipo.'
  },
  {
    interface: 'Frontend',
    feature: 'Artistas que sigo',
    method: 'GET',
    path: '/api/users/me/following',
    purpose: 'Carga la lista de artistas seguidos por la sesión.'
  },
  {
    interface: 'Frontend',
    feature: 'Registrar reproducción',
    method: 'POST',
    path: '/api/tracks/{track_id}/plays',
    purpose: 'Registra la escucha de una pista.'
  },
  {
    interface: 'Frontend',
    feature: 'Mi perfil',
    method: 'GET',
    path: '/api/users/me',
    purpose: 'Carga el perfil asociado a la sesión actual.'
  },
  {
    interface: 'Frontend',
    feature: 'Editar perfil',
    method: 'PATCH',
    path: '/api/users/{user_id}',
    purpose: 'Actualiza los datos del perfil propio.'
  },
  {
    interface: 'Frontend',
    feature: 'Solicitar rol de artista',
    method: 'POST',
    path: '/api/users/me/artist-application',
    purpose: 'Envía el formulario de solicitud de creador.'
  },
  {
    interface: 'Frontend',
    feature: 'Notificaciones',
    method: 'GET',
    path: '/api/notifications',
    purpose: 'Carga notificaciones de la cuenta autenticada.'
  },
  {
    interface: 'Frontend',
    feature: 'Marcar notificación como leída',
    method: 'POST',
    path: '/api/notifications/{notification_id}/read',
    purpose: 'Marca una notificación como leída.'
  },
  {
    interface: 'Frontend',
    feature: 'Marcar todas las notificaciones como leídas',
    method: 'POST',
    path: '/api/notifications/read-all',
    purpose: 'Actualiza el estado de lectura de todos los avisos.'
  },
  {
    interface: 'Frontend',
    feature: 'Subir imagen de perfil',
    method: 'POST',
    path: '/api/uploads/images',
    purpose: 'Sube una imagen usando multipart/form-data.'
  },
  {
    interface: 'Frontend',
    feature: 'Enviar contenido desde Creator Studio',
    method: 'POST',
    path: '/api/uploads/media',
    purpose: 'Sube el archivo multimedia y sus metadatos usando multipart/form-data.'
  },
  {
    interface: 'Frontend',
    feature: 'Mis lanzamientos',
    method: 'GET',
    path: '/api/me/studio/releases',
    purpose: 'Lista los lanzamientos propios del creador.'
  },
  {
    interface: 'Frontend',
    feature: 'Mis playlists',
    method: 'GET',
    path: '/api/playlists',
    purpose: 'Carga las playlists de la cuenta.'
  },
  {
    interface: 'Frontend',
    feature: 'Crear playlist desde Library',
    method: 'POST',
    path: '/api/playlists',
    purpose: 'Crea una playlist propia y puede incluir una pista inicial.',
    request: '{ "title": "Favoritas", "description": "Selección personal", "track_ids": [12] }'
  },
  {
    interface: 'Frontend',
    feature: 'Mis álbumes',
    method: 'GET',
    path: '/api/albums',
    purpose: 'Carga los álbumes visibles para la cuenta.'
  },
  {
    interface: 'Frontend',
    feature: 'Crear álbum',
    method: 'POST',
    path: '/api/albums',
    purpose: 'Crea un álbum y lo envía al flujo de revisión.'
  },
  {
    interface: 'Frontend',
    feature: 'Editar álbum',
    method: 'PATCH',
    path: '/api/albums/{album_id}',
    purpose: 'Actualiza metadatos del álbum.'
  },
  {
    interface: 'Frontend',
    feature: 'Eliminar álbum',
    method: 'DELETE',
    path: '/api/albums/{album_id}',
    purpose: 'Elimina el álbum propio.'
  },
  {
    interface: 'Frontend',
    feature: 'Mis eventos',
    method: 'GET',
    path: '/api/events/mine',
    purpose: 'Lista los eventos del creador autenticado.'
  },
  {
    interface: 'Frontend',
    feature: 'Crear evento',
    method: 'POST',
    path: '/api/events',
    purpose: 'Envía un evento para revisión administrativa.'
  },
  {
    interface: 'Frontend',
    feature: 'Perfil público de artista',
    method: 'GET',
    path: '/api/artists/slug/{slug}',
    purpose: 'Se llama al abrir el enlace del nombre del artista; carga el perfil, lanzamientos publicados y datos públicos.'
  },
  {
    interface: 'Frontend',
    feature: 'Comprobar enlace público de artista',
    method: 'GET',
    path: '/api/artists/slug-availability?slug={slug}',
    purpose: 'Valida mientras se edita el perfil que el enlace esté disponible. Requiere sesión.'
  },
  {
    interface: 'Frontend',
    feature: 'Guardar enlace público de artista',
    method: 'PATCH',
    path: '/api/users/{user_id}',
    purpose: 'Guarda el slug único en el perfil propio de artista aprobado; el backend vuelve a validar la disponibilidad.',
    request: '{ "public_slug": "mi-perfil" }'
  },
  {
    interface: 'Frontend',
    feature: 'Perfil público por ID',
    method: 'GET',
    path: '/api/artists/{artist_id}',
    purpose: 'Carga el mismo perfil cuando la navegación parte del ID del artista.'
  },
  {
    interface: 'Frontend',
    feature: 'Eventos del artista',
    method: 'GET',
    path: '/api/artists/{artist_id}/events',
    purpose: 'Obtiene los próximos eventos públicos del perfil.'
  },
  {
    interface: 'Frontend',
    feature: 'Seguir artista',
    method: 'POST',
    path: '/api/artists/{artist_id}/follow',
    purpose: 'Añade el artista a la lista seguida por la sesión actual.'
  },
  {
    interface: 'Frontend',
    feature: 'Dejar de seguir artista',
    method: 'DELETE',
    path: '/api/artists/{artist_id}/follow',
    purpose: 'Elimina el seguimiento del artista.'
  },
  {
    interface: 'Frontend',
    feature: 'Moderar solicitud de artista',
    method: 'POST',
    path: '/api/admin/artist-applications/{user_id}',
    purpose: 'Aprueba o rechaza una solicitud de creador.'
  },
  {
    interface: 'Frontend',
    feature: 'Listar solicitudes para revisión',
    method: 'GET',
    path: '/api/admin/artist-applications',
    purpose: 'Carga las solicitudes de artista pendientes para el panel de revisión.'
  },
  {
    interface: 'Frontend',
    feature: 'Listar pistas para revisión',
    method: 'GET',
    path: '/api/admin/tracks',
    purpose: 'Obtiene el catálogo administrativo antes de filtrar pistas pendientes.'
  },
  {
    interface: 'Frontend',
    feature: 'Moderar lanzamiento',
    method: 'POST',
    path: '/api/tracks/{track_id}/moderate',
    purpose: 'Aprueba o rechaza un lanzamiento.'
  },
  {
    interface: 'Frontend',
    feature: 'Moderar álbum',
    method: 'POST',
    path: '/api/albums/{album_id}/moderate',
    purpose: 'Publica o rechaza un álbum pendiente.'
  },
  {
    interface: 'Frontend',
    feature: 'Historial de mensajes directos',
    method: 'GET',
    path: '/api/dm/{user_id}?with_user_id={other_user_id}',
    purpose: 'Carga la conversación entre la cuenta autenticada y el contacto.'
  },
  {
    interface: 'Frontend',
    feature: 'Enviar mensaje directo',
    method: 'POST',
    path: '/api/dm/{receiver_id}',
    purpose: 'Guarda el mensaje y notifica al destinatario.',
    request: '{ "sender_id": 10, "body": "Hola" }'
  },
  {
    interface: 'Frontend',
    feature: 'Discover: respuesta del asistente IA',
    method: 'POST',
    path: '/api/ai/rag/query',
    purpose: 'Envía la pregunta al asistente RAG y muestra answer y fuentes.',
    request: '{ "question": "Recomiéndame podcasts de historia", "top_k": 3, "category": "discover" }'
  },
  {
    interface: 'Frontend',
    feature: 'Discover: recomendaciones del catálogo',
    method: 'POST',
    path: '/api/ai/recommendations',
    purpose: 'Busca contenido publicado que coincida con la petición.',
    request: '{ "request_text": "podcasts de historia", "limit": 8 }'
  },
  {
    interface: 'Dashboard',
    feature: 'Sesión del administrador',
    method: 'GET',
    path: '/api/users/me',
    purpose: 'Comprueba la sesión y el rol antes de cargar el panel.'
  },
  {
    interface: 'Dashboard',
    feature: 'Actualizar datos de cuenta',
    method: 'PATCH',
    path: '/api/users/{user_id}',
    purpose: 'Guarda cambios del perfil desde preferencias de cuenta.'
  },
  {
    interface: 'Dashboard',
    feature: 'Subir avatar de administrador',
    method: 'POST',
    path: '/api/uploads/images',
    purpose: 'Sube el avatar con multipart/form-data.'
  },
  {
    interface: 'Dashboard',
    feature: 'Centro de notificaciones',
    method: 'GET',
    path: '/api/notifications',
    purpose: 'Carga avisos recientes para el menú lateral.'
  },
  {
    interface: 'Dashboard',
    feature: 'Marcar todas las notificaciones como leídas',
    method: 'POST',
    path: '/api/notifications/read-all',
    purpose: 'Actualiza el estado de lectura de todos los avisos.'
  },
  {
    interface: 'Dashboard',
    feature: 'Marcar notificación como leída',
    method: 'POST',
    path: '/api/notifications/{notification_id}/read',
    purpose: 'Marca el aviso seleccionado como leído.'
  },
  {
    interface: 'Dashboard',
    feature: 'Solicitudes de soporte',
    method: 'GET',
    path: '/api/tickets',
    purpose: 'Lista tickets para el equipo de soporte.'
  },
  {
    interface: 'Dashboard',
    feature: 'Responder ticket',
    method: 'POST',
    path: '/api/tickets/{ticket_id}/messages',
    purpose: 'Añade una respuesta al hilo de soporte.'
  },
  {
    interface: 'Dashboard',
    feature: 'Calendario de eventos',
    method: 'GET',
    path: '/api/admin/events',
    purpose: 'Carga eventos para revisión administrativa.'
  },
  {
    interface: 'Dashboard',
    feature: 'Resumen y analíticas',
    method: 'GET',
    path: '/api/admin/analytics',
    purpose: 'Carga métricas y actividad agregada para la portada administrativa.'
  },
  {
    interface: 'Dashboard',
    feature: 'Moderar evento',
    method: 'POST',
    path: '/api/events/{event_id}/moderate',
    purpose: 'Aprueba o rechaza un evento enviado por un creador.'
  },
  {
    interface: 'Dashboard',
    feature: 'Chat flotante y página AI Chat',
    method: 'POST',
    path: '/api/ai/rag/query',
    purpose: 'Envía cada pregunta con el token del administrador al mismo servicio RAG que usa Discover. El backend añade contexto de moderación, usuarios, salas, soporte y analíticas según el rol autenticado.',
    request: '{ "question": "¿Cómo publico un lanzamiento?", "top_k": 3 }'
  },
  {
    interface: 'Dashboard',
    feature: 'Cargar usuarios para administración',
    method: 'GET',
    path: '/api/admin/users',
    purpose: 'Lista usuarios para la gestión administrativa.'
  },
  {
    interface: 'Dashboard',
    feature: 'Crear usuario',
    method: 'POST',
    path: '/api/admin/users',
    purpose: 'Crea una cuenta desde el panel de administración.'
  },
  {
    interface: 'Dashboard',
    feature: 'Cargar catálogo para moderar',
    method: 'GET',
    path: '/api/admin/tracks',
    purpose: 'Carga contenido para revisión, edición y publicación.'
  },
  {
    interface: 'Dashboard',
    feature: 'Cargar salas',
    method: 'GET',
    path: '/api/admin/rooms',
    purpose: 'Lista las salas que se gestionan desde el panel.'
  },
  {
    interface: 'Dashboard',
    feature: 'Crear registro de contenido',
    method: 'POST',
    path: '/api/tracks',
    purpose: 'Crea un contenido y lo deja en revisión.',
    request: '{ "title": "Nuevo lanzamiento", "artist": "Artista", "media_kind": "AUDIO", "status": "UNDER_REVIEW", "duration_secs": 0 }'
  },
  {
    interface: 'Dashboard',
    feature: 'Editar contenido',
    method: 'PATCH',
    path: '/api/admin/tracks/{track_id}',
    purpose: 'Actualiza título o creador del contenido.'
  },
  {
    interface: 'Dashboard',
    feature: 'Eliminar contenido',
    method: 'DELETE',
    path: '/api/admin/tracks/{track_id}',
    purpose: 'Elimina contenido desde el panel de administración.'
  },
  {
    interface: 'Dashboard',
    feature: 'Crear sala',
    method: 'POST',
    path: '/api/rooms',
    purpose: 'Crea una sala pública de música.',
    request: '{ "title": "Sala nueva", "visibility": "PUBLIC", "vote_license": "EVERYONE" }'
  },
  {
    interface: 'Dashboard',
    feature: 'Editar sala',
    method: 'PATCH',
    path: '/api/rooms/{room_id}',
    purpose: 'Cambia título o visibilidad de una sala.'
  },
  {
    interface: 'Dashboard',
    feature: 'Eliminar sala',
    method: 'DELETE',
    path: '/api/admin/rooms/{room_id}',
    purpose: 'Elimina una sala de la plataforma.'
  },
  {
    interface: 'Dashboard',
    feature: 'Moderar pista',
    method: 'POST',
    path: '/api/tracks/{track_id}/moderate',
    purpose: 'Aprueba contenido pendiente de revisión.'
  },
  {
    interface: 'Dashboard',
    feature: 'Cargar solicitudes de artistas',
    method: 'GET',
    path: '/api/admin/artist-applications',
    purpose: 'Lista las solicitudes pendientes de creadores.'
  },
  {
    interface: 'Dashboard',
    feature: 'Detalle y actualización de ticket',
    method: 'PATCH',
    path: '/api/tickets/{ticket_id}',
    purpose: 'Actualiza el estado de una solicitud de soporte.'
  },
  {
    interface: 'Dashboard',
    feature: 'Actualizar usuario desde administración',
    method: 'PATCH',
    path: '/api/admin/users/{user_id}',
    purpose: 'Edita el rol y datos gestionables de una cuenta.'
  },
  {
    interface: 'Dashboard',
    feature: 'Eliminar usuario desde administración',
    method: 'DELETE',
    path: '/api/admin/users/{user_id}',
    purpose: 'Elimina una cuenta desde el panel de administración.'
  },
  {
    interface: 'Dashboard',
    feature: 'Importar pistas de Spotify',
    method: 'POST',
    path: '/api/spotify/tracks/import',
    purpose: 'Importa metadatos de pistas seleccionadas.'
  },
  {
    interface: 'Dashboard',
    feature: 'Cargar mensajes del chat administrativo',
    method: 'GET',
    path: '/api/dm/{user_id}?with_user_id={contact_id}',
    purpose: 'Lee el historial y lo actualiza periódicamente.'
  },
  {
    interface: 'Dashboard',
    feature: 'Responder desde el chat administrativo',
    method: 'POST',
    path: '/api/dm/{receiver_id}',
    purpose: 'Persiste la respuesta del administrador.',
    request: '{ "sender_id": 1, "body": "Hemos recibido tu mensaje" }'
  },
  { interface: 'Frontend', feature: 'Cerrar sesión', method: 'POST', path: '/api/auth/logout', purpose: 'Invalida la sesión actual.' },
  { interface: 'Frontend', feature: 'Login OAuth 42', method: 'GET', path: '/api/auth/42', purpose: 'Inicia la autenticación con 42; el proveedor vuelve al callback.' },
  { interface: 'Frontend', feature: 'Login OAuth Google', method: 'GET', path: '/api/auth/google', purpose: 'Inicia la autenticación con Google.' },
  { interface: 'Frontend', feature: 'Consultar slug disponible', method: 'GET', path: '/api/users/slug-availability?slug={slug}', purpose: 'Comprueba que el enlace público del perfil no esté ocupado.' },
  { interface: 'Frontend', feature: 'Perfil público por slug', method: 'GET', path: '/api/users/slug/{slug}', purpose: 'Carga el perfil de usuario por su enlace público.' },
  { interface: 'Frontend', feature: 'Perfil público por ID', method: 'GET', path: '/api/users/{user_id}/public', purpose: 'Carga el perfil público de un usuario.' },
  { interface: 'Frontend', feature: 'Perfil de artista por slug', method: 'GET', path: '/api/artists/slug/{slug}', purpose: 'Carga el perfil, publicaciones y datos públicos del artista.' },
  { interface: 'Frontend', feature: 'Seguir artista', method: 'POST', path: '/api/artists/{artist_id}/follow', purpose: 'Añade al artista a la lista de cuentas seguidas.' },
  { interface: 'Frontend', feature: 'Dejar de seguir artista', method: 'DELETE', path: '/api/artists/{artist_id}/follow', purpose: 'Quita al artista de la lista de cuentas seguidas.' },
  { interface: 'Frontend', feature: 'Eventos propios', method: 'GET', path: '/api/events/mine', purpose: 'Carga los eventos del usuario autenticado.' },
  { interface: 'Frontend', feature: 'Crear evento', method: 'POST', path: '/api/events', purpose: 'Publica o solicita la publicación de un evento.' },
  { interface: 'Frontend', feature: 'Eventos de artista', method: 'GET', path: '/api/artists/{artist_id}/events', purpose: 'Muestra próximos eventos públicos en el perfil.' },
  { interface: 'Frontend', feature: 'Conversación directa', method: 'GET', path: '/api/dm/{user_id}?with_user_id={other_user_id}', purpose: 'Carga el historial de mensajes entre dos usuarios.' },
  { interface: 'Frontend', feature: 'Enviar mensaje directo', method: 'POST', path: '/api/dm/{receiver_id}', purpose: 'Envía un mensaje al usuario indicado.', request: '{ "body": "Hola" }' },
  { interface: 'Frontend', feature: 'Recomendaciones IA de Discover', method: 'POST', path: '/api/ai/recommendations', purpose: 'Busca contenido publicado relacionado con la consulta.' },
  { interface: 'Frontend', feature: 'Asistente IA de Discover', method: 'POST', path: '/api/ai/rag/query', purpose: 'Envía la pregunta del usuario al asistente con contexto del catálogo.' },
  { interface: 'Frontend', feature: 'Streaming de pista o vídeo', method: 'GET', path: '/api/tracks/{track_id}/stream', purpose: 'Reproduce audio o vídeo con rangos HTTP.' },
  { interface: 'Frontend', feature: 'Subir podcast', method: 'POST', path: '/api/uploads/media', purpose: 'Envía archivo, metadatos y media_kind=PODCAST como multipart/form-data.' },
  { interface: 'Frontend', feature: 'Subir vídeo', method: 'POST', path: '/api/uploads/media', purpose: 'Envía el archivo MP4/WebM y media_kind=VIDEO como multipart/form-data.' },
  { interface: 'Frontend', feature: 'Publicar contenido PPV', method: 'POST', path: '/api/uploads/media', purpose: 'Incluye is_ppv=true y price_cents (entero en céntimos) al subir. Guarda metadatos; no inicia cobros.', request: 'multipart: is_ppv=true, price_cents=499' },
  { interface: 'Frontend', feature: 'Editar lanzamiento PPV', method: 'PATCH', path: '/api/tracks/{track_id}', purpose: 'Actualiza is_ppv y price_cents en un lanzamiento propio.' },
  { interface: 'Frontend', feature: 'Listar directos', method: 'GET', path: '/api/live-streams', purpose: 'Lista emisiones programadas y en vivo.' },
  { interface: 'Frontend', feature: 'Consultar directo', method: 'GET', path: '/api/live-streams/{id}', purpose: 'Carga el estado y URL de reproducción del directo.' },
  { interface: 'Frontend', feature: 'Programar directo', method: 'POST', path: '/api/live-streams', purpose: 'Crea una emisión programada; artista aprobado o administrador.', request: '{ "title": "Sesión en vivo", "scheduled_at": "2026-12-10T19:00:00Z", "playback_url": "https://stream.example/live.m3u8", "is_ppv": true, "price_cents": 499 }' },
  { interface: 'Frontend', feature: 'Editar directo', method: 'PATCH', path: '/api/live-streams/{id}', purpose: 'Edita programación, URL externa y metadatos PPV.' },
  { interface: 'Frontend', feature: 'Iniciar directo', method: 'POST', path: '/api/live-streams/{id}/start', purpose: 'Marca la emisión como LIVE; requiere playback_url.' },
  { interface: 'Frontend', feature: 'Finalizar directo', method: 'POST', path: '/api/live-streams/{id}/end', purpose: 'Marca la emisión como finalizada.' },
  { interface: 'Frontend', feature: 'Eliminar directo', method: 'DELETE', path: '/api/live-streams/{id}', purpose: 'Elimina una emisión propia o administrada.' },
  { interface: 'Frontend', feature: 'Biblioteca de álbumes', method: 'GET', path: '/api/albums', purpose: 'Carga álbumes visibles y propios.' },
  { interface: 'Frontend', feature: 'Crear álbum', method: 'POST', path: '/api/albums', purpose: 'Crea un álbum del artista autenticado.' },
  { interface: 'Frontend', feature: 'Editar álbum', method: 'PATCH', path: '/api/albums/{album_id}', purpose: 'Actualiza los metadatos del álbum.' },
  { interface: 'Frontend', feature: 'Eliminar álbum', method: 'DELETE', path: '/api/albums/{album_id}', purpose: 'Elimina un álbum propio.' },
  { interface: 'Frontend', feature: 'Actualizar playlist', method: 'PATCH', path: '/api/playlists/{playlist_id}', purpose: 'Edita título, descripción y pistas de la playlist.' },
  { interface: 'Frontend', feature: 'Eliminar playlist', method: 'DELETE', path: '/api/playlists/{playlist_id}', purpose: 'Elimina una playlist propia.' },
  { interface: 'Dashboard', feature: 'Estadísticas del panel', method: 'GET', path: '/api/admin/stats', purpose: 'Carga métricas resumidas para el dashboard.' },
  { interface: 'Dashboard', feature: 'Lista de eventos de administración', method: 'GET', path: '/api/admin/events', purpose: 'Carga eventos para moderación y gestión.' },
  { interface: 'Dashboard', feature: 'Moderar evento', method: 'POST', path: '/api/events/{event_id}/moderate', purpose: 'Aprueba o rechaza una solicitud de evento.' },
  { interface: 'Dashboard', feature: 'Solicitudes de soporte', method: 'GET', path: '/api/tickets', purpose: 'Carga los tickets de soporte visibles para el administrador.' },
  { interface: 'Dashboard', feature: 'Mensajes de ticket', method: 'GET', path: '/api/tickets/{ticket_id}/messages', purpose: 'Lee el hilo de soporte.' },
  { interface: 'Dashboard', feature: 'Responder ticket', method: 'POST', path: '/api/tickets/{ticket_id}/messages', purpose: 'Añade una respuesta al hilo de soporte.' },
  { interface: 'Dashboard', feature: 'Detalle de evento', method: 'PATCH', path: '/api/events/{event_id}/moderate', purpose: 'Actualiza el resultado de moderación del evento.' },
  { interface: 'Dashboard', feature: 'Detalle de usuario', method: 'PATCH', path: '/api/admin/users/{user_id}', purpose: 'Actualiza el rol o estado de una cuenta.' },
  { interface: 'Dashboard', feature: 'Detalle de sala', method: 'PATCH', path: '/api/admin/rooms/{room_id}', purpose: 'Actualiza la sala desde administración.' },
  { interface: 'Dashboard', feature: 'Cola de sala', method: 'GET', path: '/api/rooms/{room_id}/queue', purpose: 'Carga pistas y votos de la sala.' },
  { interface: 'Dashboard', feature: 'Votar pista de sala', method: 'POST', path: '/api/rooms/{room_id}/queue/{track_id}/vote', purpose: 'Registra el voto en una pista de la cola.' },
  { interface: 'Dashboard', feature: 'Siguiente pista de sala', method: 'POST', path: '/api/rooms/{room_id}/next', purpose: 'Avanza la reproducción de la sala.' },
  { interface: 'Dashboard', feature: 'Importación Spotify', method: 'POST', path: '/api/spotify/tracks/import', purpose: 'Importa las pistas seleccionadas desde Spotify.' },
  { interface: 'Frontend', feature: 'Resolver perfil público desde /artists/{slug}', method: 'GET', path: '/api/artists/slug/{slug}', purpose: 'Al abrir un enlace público, intenta cargar primero el perfil de artista. Si no existe como artista aprobado, el frontend consulta /api/users/slug/{slug}; ambas respuestas se muestran con la misma plantilla visual.' },
  { interface: 'Frontend', feature: 'Fallback de perfil público de usuario por slug', method: 'GET', path: '/api/users/slug/{slug}', purpose: 'Se usa cuando el slug de /artists/{slug} no corresponde a un artista aprobado. Devuelve display_name, role, country, avatar y slugs públicos.' },
  { interface: 'Frontend', feature: 'Fallback de perfil público de usuario por ID', method: 'GET', path: '/api/users/{user_id}/public', purpose: 'Carga datos públicos mínimos de una cuenta sin exponer email ni información privada.' },
  { interface: 'Frontend', feature: 'Validar slug personal en Ajustes de cuenta', method: 'GET', path: '/api/users/slug-availability?slug={slug}', purpose: 'Comprueba que el nombre elegido para el enlace público esté disponible antes de guardarlo.' },
  { interface: 'Frontend', feature: 'Guardar slug personal', method: 'PATCH', path: '/api/users/{user_id}', purpose: 'Guarda public_slug en la cuenta propia; el backend vuelve a validar el formato y que sea único.', request: '{ "public_slug": "rogervdewworld" }' },
  { interface: 'Frontend', feature: 'Seguir una cuenta pública', method: 'POST', path: '/api/users/{user_id}/follow', purpose: 'Añade el perfil a la lista de seguidos y actualiza el contador público.' },
  { interface: 'Frontend', feature: 'Dejar de seguir una cuenta pública', method: 'DELETE', path: '/api/users/{user_id}/follow', purpose: 'Elimina el perfil de la lista de seguidos.' },
  { interface: 'Frontend', feature: 'Publicaciones del perfil', method: 'GET', path: '/api/tracks', purpose: 'Carga contenido publicado y el perfil muestra solo las pistas cuyo owner_id corresponde a la cuenta.' },
  { interface: 'Frontend', feature: 'Eventos públicos del perfil', method: 'GET', path: '/api/events', purpose: 'Carga eventos aprobados y el perfil muestra los que pertenecen a la cuenta.' },
  { interface: 'Frontend', feature: 'Cargar métricas de una publicación', method: 'GET', path: '/api/tracks/{track_id}/engagement', purpose: 'Muestra vistas de vídeo o reproducciones de audio, me gusta, comentarios y si la sesión actual ya indicó que le gusta.' },
  { interface: 'Frontend', feature: 'Dar me gusta a una publicación', method: 'POST', path: '/api/tracks/{track_id}/likes', purpose: 'Guarda el me gusta en la base de datos. Requiere sesión.' },
  { interface: 'Frontend', feature: 'Quitar me gusta de una publicación', method: 'DELETE', path: '/api/tracks/{track_id}/likes', purpose: 'Quita el me gusta persistido de la sesión.' },
  { interface: 'Frontend', feature: 'Cargar comentarios de una publicación', method: 'GET', path: '/api/tracks/{track_id}/comments', purpose: 'Carga los últimos comentarios públicos del contenido.' },
  { interface: 'Frontend', feature: 'Publicar comentario', method: 'POST', path: '/api/tracks/{track_id}/comments', purpose: 'Persiste un comentario de 1 a 2000 caracteres en contenido publicado.', request: '{ "body": "Me encantó esta sesión" }' },
  { interface: 'Frontend', feature: 'Eliminar comentario propio', method: 'DELETE', path: '/api/tracks/{track_id}/comments/{comment_id}', purpose: 'El autor del comentario o ADMIN puede eliminarlo.' },
  { interface: 'Frontend', feature: 'Dashboard musical del creador', method: 'GET', path: '/api/users/me/analytics', purpose: 'Carga las gráficas de los últimos 12 meses y los totales por cada lanzamiento propio publicado.' }
];
