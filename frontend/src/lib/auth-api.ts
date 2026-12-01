export interface AuthUser {
  id: string | number;
  email?: string;
  display_name?: string;
  role?: string;
  subscription_plan?: string;
  country?: string | null;
  images?: { url: string; width?: number | null; height?: number | null }[];
}

export interface StudioRelease {
  id: number;
  title: string;
  artist: string;
  media_kind: "AUDIO" | "VIDEO" | "PODCAST" | "AUDIOBOOK";
  source_kind: "LOCAL" | "EXTERNAL" | "P2P";
  status: "DRAFT" | "PROCESSING" | "PUBLISHED" | "HIDDEN" | "REJECTED" | "ARCHIVED";
  duration_secs: number;
  is_ad: boolean;
  images: { url: string; width?: number | null; height?: number | null }[];
}

export interface MediaUploadResult {
  track_id: number;
  title: string;
  artist: string;
  media_kind: StudioRelease["media_kind"];
  sha256: string;
}

export interface UpdateProfilePayload {
  display_name: string;
  country: string;
  images?: AuthUser["images"];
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
  try {
    const body = (await response.json()) as { message?: string; error?: string };
    return new Error(body.message || body.error || fallback);
  } catch {
    return new Error(fallback);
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
}): Promise<MediaUploadResult> {
  const formData = new FormData();
  formData.append("file", payload.file);
  formData.append("title", payload.title);
  formData.append("artist", payload.artist);
  formData.append("media_kind", payload.mediaKind);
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

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("auth-session-changed"));
}
