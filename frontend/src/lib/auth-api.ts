export interface AuthUser {
  id: string | number;
  email?: string;
  display_name?: string;
  role?: string;
  subscription_plan?: string;
  country?: string | null;
  images?: { url: string; width?: number | null; height?: number | null }[];
  artist_bio?: string | null;
  banner_image?: string | null;
  artist_application_status?: "NONE" | "PENDING" | "APPROVED" | "REJECTED";
  creator_type?: string;
  allow_direct_messages?: boolean;
  public_slug?: string | null;
  artist_slug?: string | null;
}

export type CreatorEvent = {
  id: number;
  owner_id: number;
  title: string;
  description: string | null;
  event_type: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  moderation_note: string | null;
};

export type AppNotification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: number | null;
  read_at: string | null;
  created_at: string;
};

export interface StudioRelease {
  id: number;
  title: string;
  artist: string;
  album_id: number | null;
  owner_id: number | null;
  media_kind: "AUDIO" | "VIDEO" | "PODCAST" | "AUDIOBOOK";
  source_kind: "LOCAL" | "EXTERNAL" | "P2P";
  status:
    | "DRAFT"
    | "PROCESSING"
    | "UNDER_REVIEW"
    | "PUBLISHED"
    | "HIDDEN"
    | "REJECTED"
    | "ARCHIVED";
  duration_secs: number;
  is_ad: boolean;
  is_ppv: boolean;
  price_cents: number | null;
  images: { url: string; width?: number | null; height?: number | null }[];
}

export interface StudioAlbum {
  id: number;
  title: string;
  artist: string;
  owner_id: number | null;
  status: StudioRelease["status"];
  moderation_note: string | null;
  images: NonNullable<AuthUser["images"]>;
  tracks_count: number;
  tracks: StudioRelease[];
}

export interface UserPlaylist {
  id: number;
  user_id: number;
  title: string;
  description: string | null;
  is_public: boolean;
  tracks: { track_id: number; position: number }[];
}

export interface TrackEngagement {
  views: number;
  plays: number;
  likes: number;
  comments: number;
  viewer_liked: boolean;
}

export interface TrackComment {
  id: number;
  track_id: number;
  user_id: number;
  display_name: string;
  body: string;
  created_at: string;
}

export interface CreatorAnalytics {
  total_views: number;
  total_plays: number;
  total_likes: number;
  total_comments: number;
  monthly_activity: { month: string; views: number; plays: number; likes: number; comments: number }[];
  tracks: { track_id: number; title: string; media_kind: string; views: number; plays: number; likes: number; comments: number }[];
}

export interface CatalogTrack extends StudioRelease {
  lyrics: { time_ms: number; end_ms: number | null; text: string }[];
}

export interface ArtistApplication {
  id: number;
  display_name: string;
  email: string;
  message: string | null;
  created_at: string;
}

export interface ArtistPublicProfile {
  id: number;
  slug: string;
  display_name: string;
  artist_bio: string | null;
  banner_image: string | null;
  images: NonNullable<AuthUser["images"]>;
  country: string | null;
  creator_type: string;
  followers_total: number;
  is_verified: boolean;
  allow_direct_messages: boolean;
  releases: CatalogTrack[];
}

export interface UserPublicProfile {
  id: number;
  display_name: string;
  role: string;
  country: string | null;
  images: NonNullable<AuthUser["images"]>;
  public_slug: string | null;
  artist_slug: string | null;
  allow_direct_messages: boolean;
  followers_total: number;
}

export interface ArtistDirectoryItem {
  id: number;
  slug: string;
  display_name: string;
  artist_bio: string | null;
  banner_image: string | null;
  images: NonNullable<AuthUser["images"]>;
  country: string | null;
  creator_type: string;
  followers_total: number;
  is_verified: boolean;
  allow_direct_messages: boolean;
}

export interface DirectMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface AiRecommendation {
  id: number | string;
  title: string;
  artist?: string;
  media_kind?: StudioRelease["media_kind"];
  score: number;
}

export interface AdminReviewTrack {
  id: number;
  title: string;
  artist: string;
  media_kind: StudioRelease["media_kind"];
  status: StudioRelease["status"];
  owner_id: number | null;
}

export interface CreateAlbumPayload {
  title: string;
  artist: string;
  images?: NonNullable<AuthUser["images"]>;
  track_ids?: number[];
}

export interface UpdateAlbumPayload {
  title?: string;
  artist?: string;
  images?: NonNullable<AuthUser["images"]>;
  add_track_ids?: number[];
  remove_track_ids?: number[];
}

export interface MediaUploadResult {
  track_id: number;
  title: string;
  artist: string;
  media_kind: StudioRelease["media_kind"];
  is_ppv: boolean;
  price_cents: number | null;
  sha256: string;
}

export interface UpdateProfilePayload {
  display_name: string;
  country: string;
  images?: AuthUser["images"];
  artist_bio?: string;
  banner_image?: string;
  creator_type?: string;
  allow_direct_messages?: boolean;
  public_slug?: string;
}

export interface CreatePlaylistPayload {
  title: string;
  description?: string;
  is_public?: boolean;
  track_ids?: number[];
}

interface LoginChallenge {
  challenge_id: string;
  expires_in?: number;
  requires_2fa?: boolean;
}

interface AuthTokenResponse {
  access_token: string;
  user: AuthUser;
}

interface RegistrationResponse {
  access_token?: string;
  challenge_id?: string;
  user?: AuthUser;
}

const TOKEN_KEY = "access_token";
const USER_KEY = "current_user";

async function responseError(response: Response, fallback: string): Promise<Error> {
  const raw = await response.text();
  if (!raw) return new Error(fallback);

  try {
    const body = JSON.parse(raw) as { message?: string; error?: string };
    return new Error(body.message || body.error || raw);
  } catch {
    return new Error(raw || fallback);
  }
}

export function getAccessToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getCurrentUser(): AuthUser | null {
  if (!getAccessToken()) return null;

  const rawUser = localStorage.getItem(USER_KEY);
  if (!rawUser) return null;

  try {
    const user = JSON.parse(rawUser) as Partial<AuthUser>;
    if (typeof user.id !== "string" && typeof user.id !== "number") return null;
    return user as AuthUser;
  } catch {
    return null;
  }
}

export function saveCurrentUser(user: AuthUser): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event("auth-session-changed"));
}

export async function loginWithCredentials(
  email: string,
  password: string,
): Promise<LoginChallenge> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw await responseError(response, "No se pudo iniciar sesión.");
  }

  const challenge = (await response.json()) as LoginChallenge;
  if (!challenge.challenge_id) {
    throw new Error("El servidor no devolvió el código de verificación.");
  }
  return challenge;
}

export async function registerAccount(input: {
  display_name: string;
  email: string;
  password: string;
}): Promise<RegistrationResponse> {
  const response = await fetch("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw await responseError(response, "No se pudo crear la cuenta.");
  }

  const user = (await response.json()) as AuthUser;
  if (!user || (typeof user.id !== "string" && typeof user.id !== "number")) {
    throw new Error("El servidor devolvió una respuesta de registro incompleta.");
  }

  return { user };
}

export async function verifyTwoFactor(
  challengeId: string,
  code: string,
): Promise<AuthUser> {
  const response = await fetch("/api/auth/verify-2fa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_id: challengeId, code }),
  });

  if (!response.ok) {
    throw await responseError(response, "El código es incorrecto o ha caducado.");
  }

  const data = (await response.json()) as AuthTokenResponse;
  if (!data.access_token || !data.user) {
    throw new Error("El servidor devolvió una respuesta de inicio de sesión incompleta.");
  }

  localStorage.setItem(TOKEN_KEY, data.access_token);
  saveCurrentUser(data.user);
  return data.user;
}

async function authenticatedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getAccessToken();
  if (!token) {
    throw new Error("Inicia sesión para continuar.");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, headers });
  if (!response.ok) {
    const error = await responseError(response, "No se pudo completar la solicitud.");
    if (response.status === 401) clearSession();
    throw error;
  }
  return response;
}

export async function recordTrackPlay(trackId: number): Promise<void> {
  const token = getAccessToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`/api/tracks/${trackId}/plays`, {
    method: "POST",
    headers,
  });
  if (!response.ok) {
    throw await responseError(response, "No se pudo registrar la escucha.");
  }
}

export async function fetchTrackEngagement(trackId: number): Promise<TrackEngagement> {
  const response = getCurrentUser()
    ? await authenticatedFetch(`/api/tracks/${trackId}/engagement`)
    : await fetch(`/api/tracks/${trackId}/engagement`);
  if (!response.ok) throw await responseError(response, "No se pudieron cargar las estadísticas del contenido.");
  return (await response.json()) as TrackEngagement;
}

export async function fetchTrackComments(trackId: number): Promise<TrackComment[]> {
  const response = await fetch(`/api/tracks/${trackId}/comments`);
  if (!response.ok) throw await responseError(response, "No se pudieron cargar los comentarios.");
  return (await response.json()) as TrackComment[];
}

export async function likeTrack(trackId: number): Promise<void> {
  const response = await authenticatedFetch(`/api/tracks/${trackId}/likes`, { method: "POST" });
  if (!response.ok) throw await responseError(response, "No se pudo guardar el me gusta.");
}

export async function unlikeTrack(trackId: number): Promise<void> {
  const response = await authenticatedFetch(`/api/tracks/${trackId}/likes`, { method: "DELETE" });
  if (!response.ok) throw await responseError(response, "No se pudo quitar el me gusta.");
}

export async function createTrackComment(trackId: number, body: string): Promise<TrackComment> {
  const response = await authenticatedFetch(`/api/tracks/${trackId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
  if (!response.ok) throw await responseError(response, "No se pudo publicar el comentario.");
  return (await response.json()) as TrackComment;
}

export async function deleteTrackComment(trackId: number, commentId: number): Promise<void> {
  const response = await authenticatedFetch(`/api/tracks/${trackId}/comments/${commentId}`, { method: "DELETE" });
  if (!response.ok) throw await responseError(response, "No se pudo eliminar el comentario.");
}

export async function fetchMyCreatorAnalytics(): Promise<CreatorAnalytics> {
  const response = await authenticatedFetch("/api/users/me/analytics");
  if (!response.ok) throw await responseError(response, "No se pudieron cargar las estadísticas del creador.");
  return (await response.json()) as CreatorAnalytics;
}

export async function fetchMyProfile(): Promise<AuthUser> {
  const response = await authenticatedFetch("/api/users/me");
  return (await response.json()) as AuthUser;
}

export async function updateMyProfile(
  userId: string | number,
  payload: UpdateProfilePayload,
): Promise<AuthUser> {
  const response = await authenticatedFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return (await response.json()) as AuthUser;
}

export async function applyForArtist(message: string, creatorType: string): Promise<AuthUser> {
  const response = await authenticatedFetch("/api/users/me/artist-application", {
    method: "POST",
    body: JSON.stringify({ message, creator_type: creatorType }),
  });
  return (await response.json()) as AuthUser;
}

export async function fetchPublicArtistProfile(
  userId: string | number,
): Promise<ArtistPublicProfile> {
  const response = await fetch(`/api/artists/${encodeURIComponent(userId)}`);
  if (!response.ok) {
    throw await responseError(response, "No se pudo cargar el perfil del artista.");
  }
  return (await response.json()) as ArtistPublicProfile;
}

export async function fetchPublicArtistBySlug(slug: string): Promise<ArtistPublicProfile> {
  const response = await fetch(`/api/artists/slug/${encodeURIComponent(slug)}`);
  if (!response.ok) {
    throw await responseError(response, "No se pudo cargar el perfil del artista.");
  }
  return (await response.json()) as ArtistPublicProfile;
}

export async function fetchPublicUserBySlug(slug: string): Promise<UserPublicProfile> {
  const response = await fetch(`/api/users/slug/${encodeURIComponent(slug)}`);
  if (!response.ok) {
    throw await responseError(response, "No se pudo cargar el perfil de usuario.");
  }
  return (await response.json()) as UserPublicProfile;
}

export async function fetchPublicUserById(userId: string | number): Promise<UserPublicProfile> {
  const response = await fetch(`/api/users/${encodeURIComponent(userId)}/public`);
  if (!response.ok) {
    throw await responseError(response, "No se pudo cargar el enlace del perfil.");
  }
  return (await response.json()) as UserPublicProfile;
}

export async function checkArtistSlugAvailability(slug: string): Promise<boolean> {
  const response = await authenticatedFetch(`/api/users/slug-availability?slug=${encodeURIComponent(slug)}`);
  if (!response.ok) throw await responseError(response, "No se pudo validar el enlace público.");
  const result = (await response.json()) as { available: boolean };
  return result.available;
}

export async function fetchArtistDirectory(query = ""): Promise<ArtistDirectoryItem[]> {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  const response = await fetch(`/api/artists${params.size ? `?${params}` : ""}`);
  if (!response.ok) {
    throw await responseError(response, "No se pudieron buscar artistas.");
  }
  return (await response.json()) as ArtistDirectoryItem[];
}

export async function fetchMyFollowing(): Promise<ArtistDirectoryItem[]> {
  const response = await authenticatedFetch("/api/users/me/following");
  return (await response.json()) as ArtistDirectoryItem[];
}

export async function followArtist(artistId: number): Promise<void> {
  await authenticatedFetch(`/api/users/${artistId}/follow`, { method: "POST" });
}

export async function unfollowArtist(artistId: number): Promise<void> {
  await authenticatedFetch(`/api/users/${artistId}/follow`, { method: "DELETE" });
}

export async function fetchConversation(
  userId: number,
  withUserId: number,
): Promise<DirectMessage[]> {
  const params = new URLSearchParams({ with_user_id: String(withUserId) });
  const response = await authenticatedFetch(`/api/dm/${userId}?${params}`);
  return (await response.json()) as DirectMessage[];
}

export async function sendDirectMessage(
  senderId: number,
  receiverId: number,
  body: string,
): Promise<DirectMessage> {
  const response = await authenticatedFetch(`/api/dm/${receiverId}`, {
    method: "POST",
    body: JSON.stringify({ sender_id: senderId, body }),
  });
  return (await response.json()) as DirectMessage;
}

export async function askDiscoverAssistant(question: string): Promise<{
  answer: string;
  sources: { id: string; title: string; score: number }[];
}> {
  const response = await fetch("/api/ai/rag/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, top_k: 3, category: "discover" }),
  });
  if (!response.ok) {
    throw await responseError(response, "No se pudo consultar al asistente.");
  }
  return (await response.json()) as {
    answer: string;
    sources: { id: string; title: string; score: number }[];
  };
}

export async function fetchPromptRecommendations(
  requestText: string,
  limit = 8,
): Promise<AiRecommendation[]> {
  const headers = new Headers({ "Content-Type": "application/json" });
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch("/api/ai/recommendations", {
    method: "POST",
    headers,
    body: JSON.stringify({ request_text: requestText, limit }),
  });
  if (!response.ok) {
    throw await responseError(response, "No se pudieron generar recomendaciones.");
  }
  const payload = (await response.json()) as { recommendations?: AiRecommendation[] };
  return payload.recommendations ?? [];
}

export async function fetchMyEvents(): Promise<CreatorEvent[]> {
  const response = await authenticatedFetch("/api/events/mine");
  return (await response.json()) as CreatorEvent[];
}

export async function fetchPublicArtistEvents(userId: string | number): Promise<CreatorEvent[]> {
  const response = await fetch(`/api/artists/${encodeURIComponent(userId)}/events`);
  if (!response.ok) {
    throw await responseError(response, "No se pudieron cargar los eventos del artista.");
  }
  return (await response.json()) as CreatorEvent[];
}

export async function fetchPublicEvents(): Promise<CreatorEvent[]> {
  const response = await fetch("/api/events");
  if (!response.ok) {
    throw await responseError(response, "No se pudieron cargar los eventos públicos.");
  }
  return (await response.json()) as CreatorEvent[];
}

export async function createCreatorEvent(payload: {
  title: string;
  description: string;
  event_type: string;
  venue: string;
  starts_at: string;
  ends_at: string;
}): Promise<CreatorEvent> {
  const response = await authenticatedFetch("/api/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return (await response.json()) as CreatorEvent;
}

export async function fetchMyNotifications(): Promise<AppNotification[]> {
  const response = await authenticatedFetch("/api/notifications");
  return (await response.json()) as AppNotification[];
}

export async function markNotificationRead(notificationId: number): Promise<void> {
  await authenticatedFetch(`/api/notifications/${notificationId}/read`, { method: "POST" });
}

export async function markAllNotificationsRead(): Promise<void> {
  await authenticatedFetch("/api/notifications/read-all", { method: "POST" });
}

export async function fetchAdminArtistApplications(): Promise<ArtistApplication[]> {
  const response = await authenticatedFetch("/api/admin/artist-applications");
  return (await response.json()) as ArtistApplication[];
}

export async function moderateArtistApplication(
  userId: number,
  decision: "APPROVE" | "REJECT",
): Promise<void> {
  await authenticatedFetch(`/api/admin/artist-applications/${userId}`, {
    method: "POST",
    body: JSON.stringify({ decision }),
  });
}

export async function fetchAdminReviewTracks(): Promise<AdminReviewTrack[]> {
  const response = await authenticatedFetch("/api/admin/tracks");
  const tracks = (await response.json()) as AdminReviewTrack[];
  return tracks.filter((track) => track.status === "UNDER_REVIEW");
}

export async function fetchAdminReviewAlbums(): Promise<StudioAlbum[]> {
  const albums = await fetchAlbums();
  return albums.filter((album) => album.status === "UNDER_REVIEW");
}

export async function moderateTrack(
  trackId: number,
  action: "APPROVE" | "REJECT",
): Promise<void> {
  await authenticatedFetch(`/api/tracks/${trackId}/moderate`, {
    method: "POST",
    body: JSON.stringify({ action }),
  });
}

export async function moderateAlbum(
  albumId: number,
  status: "PUBLISHED" | "REJECTED",
): Promise<void> {
  await authenticatedFetch(`/api/albums/${albumId}/moderate`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export async function uploadProfileImage(file: File): Promise<{
  image: NonNullable<AuthUser["images"]>[number];
}> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await authenticatedFetch("/api/uploads/images", {
    method: "POST",
    body: formData,
  });
  return (await response.json()) as {
    image: NonNullable<AuthUser["images"]>[number];
  };
}

export async function uploadCreatorMedia(payload: {
  file: File;
  title: string;
  artist: string;
  mediaKind: StudioRelease["media_kind"];
  albumId?: number;
  images?: NonNullable<AuthUser["images"]>;
  isPpv?: boolean;
  priceCents?: number;
}): Promise<MediaUploadResult> {
  const formData = new FormData();
  formData.append("file", payload.file);
  formData.append("title", payload.title);
  formData.append("artist", payload.artist);
  formData.append("media_kind", payload.mediaKind);
  if (payload.albumId !== undefined) {
    formData.append("album_id", String(payload.albumId));
  }
  if (payload.images?.length) {
    formData.append("images", JSON.stringify(payload.images));
  }
  formData.append("is_ppv", String(payload.isPpv ?? false));
  if (payload.isPpv && payload.priceCents !== undefined) {
    formData.append("price_cents", String(payload.priceCents));
  }
  const response = await authenticatedFetch("/api/uploads/media", {
    method: "POST",
    body: formData,
  });
  return (await response.json()) as MediaUploadResult;
}

export async function fetchStudioReleases(): Promise<StudioRelease[]> {
  const response = await authenticatedFetch("/api/me/studio/releases");
  return (await response.json()) as StudioRelease[];
}

export async function fetchMyPlaylists(): Promise<UserPlaylist[]> {
  const response = await authenticatedFetch("/api/playlists");
  return (await response.json()) as UserPlaylist[];
}

export async function createPlaylist(payload: CreatePlaylistPayload): Promise<UserPlaylist> {
  const response = await authenticatedFetch("/api/playlists", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return (await response.json()) as UserPlaylist;
}

export async function fetchCatalogTracks(): Promise<CatalogTrack[]> {
  const response = await fetch("/api/tracks");
  if (!response.ok) {
    throw await responseError(response, "No se pudieron cargar las pistas.");
  }
  return (await response.json()) as CatalogTrack[];
}

export async function fetchAlbums(): Promise<StudioAlbum[]> {
  const response = await authenticatedFetch("/api/albums");
  return (await response.json()) as StudioAlbum[];
}

export async function createAlbum(payload: CreateAlbumPayload): Promise<StudioAlbum> {
  const response = await authenticatedFetch("/api/albums", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return (await response.json()) as StudioAlbum;
}

export async function updateAlbum(
  albumId: number,
  payload: UpdateAlbumPayload,
): Promise<StudioAlbum> {
  const response = await authenticatedFetch(`/api/albums/${albumId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  return (await response.json()) as StudioAlbum;
}

export async function deleteAlbum(albumId: number): Promise<void> {
  await authenticatedFetch(`/api/albums/${albumId}`, { method: "DELETE" });
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("auth-session-changed"));
}
