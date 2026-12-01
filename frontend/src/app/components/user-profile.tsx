import { useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, CircleUserRound, FileAudio, Upload } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  fetchMyProfile,
  fetchStudioReleases,
  saveCurrentUser,
  updateMyProfile,
  uploadCreatorMedia,
  uploadProfileImage,
  type AuthUser,
  type StudioRelease,
} from "@/lib/auth-api";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_MEDIA_BYTES = 500 * 1024 * 1024;
const MEDIA_KINDS: StudioRelease["media_kind"][] = [
  "AUDIO",
  "VIDEO",
  "PODCAST",
  "AUDIOBOOK",
];

function isCreatorRole(role?: string): boolean {
  return ["ARTIST", "CREATOR", "ADMIN"].includes(role?.toUpperCase() ?? "");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

function formatDuration(seconds: number): string {
  if (seconds <= 0) return "Duración por definir";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export function UserProfile({
  onProfileUpdated,
}: {
  onProfileUpdated: (user: AuthUser) => void;
}) {
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [releases, setReleases] = useState<StudioRelease[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(false);
  const [releasesError, setReleasesError] = useState<string | null>(null);
  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaArtist, setMediaArtist] = useState("");
  const [mediaKind, setMediaKind] = useState<StudioRelease["media_kind"]>("AUDIO");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  async function reloadReleases() {
    setReleasesLoading(true);
    setReleasesError(null);
    try {
      setReleases(await fetchStudioReleases());
    } catch (error) {
      setReleasesError(errorMessage(error));
    } finally {
      setReleasesLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const user = await fetchMyProfile();
        if (!active) return;
        setProfile(user);
        setDisplayName(user.display_name ?? "");
        setCountry(user.country ?? "");
        setMediaArtist(user.display_name ?? "");
        saveCurrentUser(user);
        onProfileUpdated(user);

        if (isCreatorRole(user.role)) {
          setReleasesLoading(true);
          try {
            const userReleases = await fetchStudioReleases();
            if (active) setReleases(userReleases);
          } catch (error) {
            if (active) setReleasesError(errorMessage(error));
          } finally {
            if (active) setReleasesLoading(false);
          }
        }
      } catch (error) {
        if (active) setProfileError(errorMessage(error));
      } finally {
        if (active) setProfileLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [onProfileUpdated]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setProfileError("El nombre visible es obligatorio.");
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      let images = profile.images;
      if (avatarFile) {
        const uploaded = await uploadProfileImage(avatarFile);
        images = [uploaded.image];
      }
      const updated = await updateMyProfile(profile.id, {
        display_name: trimmedName,
        country: country.trim(),
        ...(images ? { images } : {}),
      });
      setProfile(updated);
      setDisplayName(updated.display_name ?? "");
      setCountry(updated.country ?? "");
      setAvatarFile(null);
      saveCurrentUser(updated);
      onProfileUpdated(updated);
      setProfileNotice("Tu perfil se ha actualizado.");
    } catch (error) {
      setProfileError(errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mediaFile) {
      setMediaError("Selecciona un archivo de audio o vídeo.");
      return;
    }
    if (mediaFile.size > MAX_MEDIA_BYTES) {
      setMediaError("El archivo supera el límite de 500 MB.");
      return;
    }
    if (mediaFile.type.startsWith("video/") !== (mediaKind === "VIDEO")) {
      setMediaError("El tipo de contenido debe coincidir con el formato del archivo.");
      return;
    }
    if (!mediaTitle.trim() || !mediaArtist.trim()) {
      setMediaError("El título y el artista son obligatorios.");
      return;
    }

    setUploadingMedia(true);
    setMediaError(null);
    setMediaNotice(null);
    try {
      const result = await uploadCreatorMedia({
        file: mediaFile,
        title: mediaTitle.trim(),
        artist: mediaArtist.trim(),
        mediaKind,
      });
      setMediaNotice(`Se ha subido "${result.title}" correctamente.`);
      setMediaTitle("");
      setMediaFile(null);
      await reloadReleases();
    } catch (error) {
      setMediaError(errorMessage(error));
    } finally {
      setUploadingMedia(false);
    }
  }

  const avatarUrl = profile?.images?.[0]?.url;
  const creator = isCreatorRole(profile?.role);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <header className="mb-7 border-b border-border pb-5">
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Cuenta / Perfil personal
        </p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Mi perfil</h2>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          Gestiona tu información personal y, si eres creador, tus archivos y lanzamientos.
        </p>
      </header>

      {profileLoading ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Cargando tu perfil…</p>
      ) : profileError && !profile ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {profileError}
        </p>
      ) : profile ? (
        <div className="space-y-8">
          <section className="grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="flex flex-col items-center rounded-xl border border-border bg-secondary/30 p-6 text-center">
              <div className="mb-4 grid size-24 place-items-center overflow-hidden rounded-full border border-border bg-secondary text-foreground">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar actual" className="size-full object-cover" />
                ) : (
                  <CircleUserRound size={42} strokeWidth={1.2} />
                )}
              </div>
              <p className="max-w-full truncate text-sm font-semibold">
                {displayName || profile.email}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{profile.email}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {profile.role && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase">
                    <BadgeCheck size={12} />
                    {profile.role}
                  </span>
                )}
                {profile.subscription_plan && (
                  <span className="rounded-full border border-border px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase">
                    {profile.subscription_plan}
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={saveProfile} className="space-y-5 rounded-xl border border-border p-5 md:p-6">
              <div>
                <h3 className="text-base font-semibold">Información personal</h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  El email, el rol y el plan son de solo lectura.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-display-name">Nombre visible</Label>
                <Input
                  id="profile-display-name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  maxLength={100}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-country">País (código ISO)</Label>
                <Input
                  id="profile-country"
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  placeholder="ES"
                  maxLength={2}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-email">Email</Label>
                <Input id="profile-email" value={profile.email ?? ""} readOnly disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-avatar">Avatar (JPEG, PNG o WebP; máximo 10 MB)</Label>
                <Input
                  id="profile-avatar"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setAvatarFile(file);
                    if (file && file.size > MAX_IMAGE_BYTES) {
                      setProfileError("La imagen supera el límite de 10 MB.");
                    } else {
                      setProfileError(null);
                    }
                  }}
                />
                {avatarFile && (
                  <p className="text-xs text-muted-foreground">Nuevo avatar: {avatarFile.name}</p>
                )}
              </div>
              {profileError && (
                <p role="alert" className="text-sm text-destructive">{profileError}</p>
              )}
              {profileNotice && (
                <p role="status" className="text-sm text-emerald-600">{profileNotice}</p>
              )}
              <Button type="submit" disabled={savingProfile || Boolean(avatarFile && avatarFile.size > MAX_IMAGE_BYTES)}>
                {savingProfile ? "Guardando…" : "Guardar perfil"}
              </Button>
            </form>
          </section>

          {creator && (
            <section className="space-y-5 border-t border-border pt-7">
              <div>
                <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Creator studio
                </p>
                <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">Tus archivos</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sube audio, podcasts, audiolibros o vídeo. El límite por archivo es 500 MB.
                </p>
              </div>

              <form onSubmit={submitMedia} className="grid gap-4 rounded-xl border border-border p-5 md:grid-cols-2 md:p-6">
                <div className="space-y-2">
                  <Label htmlFor="media-title">Título</Label>
                  <Input
                    id="media-title"
                    value={mediaTitle}
                    onChange={(event) => setMediaTitle(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="media-artist">Artista o creador</Label>
                  <Input
                    id="media-artist"
                    value={mediaArtist}
                    onChange={(event) => setMediaArtist(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="media-kind">Tipo de contenido</Label>
                  <select
                    id="media-kind"
                    value={mediaKind}
                    onChange={(event) => {
                      const kind = MEDIA_KINDS.find((value) => value === event.currentTarget.value);
                      if (kind) setMediaKind(kind);
                    }}
                    className="border-input bg-input-background h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="AUDIO">Música / audio</option>
                    <option value="VIDEO">Vídeo</option>
                    <option value="PODCAST">Podcast</option>
                    <option value="AUDIOBOOK">Audiolibro</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="media-file">Archivo de audio o vídeo</Label>
                  <Input
                    id="media-file"
                    type="file"
                    accept="audio/*,video/*"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0] ?? null;
                      setMediaFile(file);
                      setMediaError(
                        file && file.size > MAX_MEDIA_BYTES
                          ? "El archivo supera el límite de 500 MB."
                          : null,
                      );
                      if (file) setMediaKind(file.type.startsWith("video/") ? "VIDEO" : "AUDIO");
                    }}
                  />
                  {mediaFile && (
                    <p className="truncate text-xs text-muted-foreground">{mediaFile.name}</p>
                  )}
                </div>
                {mediaError && (
                  <p role="alert" className="text-sm text-destructive md:col-span-2">{mediaError}</p>
                )}
                {mediaNotice && (
                  <p role="status" className="text-sm text-emerald-600 md:col-span-2">{mediaNotice}</p>
                )}
                <div className="md:col-span-2">
                  <Button
                    type="submit"
                    disabled={uploadingMedia || Boolean(mediaFile && mediaFile.size > MAX_MEDIA_BYTES)}
                  >
                    <Upload size={16} />
                    {uploadingMedia ? "Subiendo…" : "Subir archivo"}
                  </Button>
                </div>
              </form>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold">Mis lanzamientos</h4>
                  {releasesLoading && (
                    <span className="text-xs text-muted-foreground">Actualizando…</span>
                  )}
                </div>
                {releasesError && (
                  <p role="alert" className="mb-3 text-sm text-destructive">{releasesError}</p>
                )}
                {!releasesLoading && releases.length === 0 && !releasesError ? (
                  <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
                    Todavía no has subido ningún archivo.
                  </p>
                ) : (
                  releases.length > 0 && (
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {releases.map((release) => (
                        <li key={release.id} className="flex items-center justify-between gap-4 p-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <FileAudio className="shrink-0 text-muted-foreground" size={18} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{release.title}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {release.artist} · {release.media_kind} · {formatDuration(release.duration_secs)}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-border px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase">
                            {release.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
