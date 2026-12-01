import { useEffect, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  ChevronLeft,
  CircleUserRound,
  FileAudio,
  Settings2,
  Upload,
  UserRound,
  type LucideIcon,
} from "lucide-react";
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

type ProfileSection = "profile" | "creator" | "settings";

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

export function UserProfile({ onClose }: { onClose: () => void }) {
  const [activeSection, setActiveSection] = useState<ProfileSection>("profile");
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
  }, []);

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
  const sections: { id: ProfileSection; label: string; icon: LucideIcon }[] = [
    { id: "profile", label: "Perfil personal", icon: UserRound },
    ...(creator ? [{ id: "creator" as const, label: "Crear contenido", icon: Upload }] : []),
    { id: "settings", label: "Ajustes de cuenta", icon: Settings2 },
  ];

  return (
    <div className="mx-auto w-full max-w-[1500px] text-[#f5f5f2]">
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-white/15 pb-5">
        <div>
          <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
            Cuenta / Personal
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Mi cuenta</h2>
          <p className="mt-2 max-w-xl text-sm text-white/60">
            Perfil, contenido y ajustes en un solo lugar.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          className="shrink-0 text-white/75 hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft size={16} />
          <span className="hidden sm:inline">Volver a explorar</span>
        </Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[210px_minmax(0,1fr)]">
        <nav
          aria-label="Navegación de cuenta"
          className="flex gap-2 overflow-x-auto border-b border-white/15 pb-2 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5"
        >
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              aria-current={activeSection === id ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
                activeSection === id
                  ? "bg-white text-black"
                  : "text-white/65 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>

        <div className="min-w-0">
          {profileLoading ? (
            <p className="rounded-xl border border-white/15 bg-[#101010] p-8 text-center text-sm text-white/60">
              Cargando tu perfil…
            </p>
          ) : profileError && !profile ? (
            <p
              role="alert"
              className="rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200"
            >
              {profileError}
            </p>
          ) : profile ? (
            <>
              {activeSection === "profile" && (
                <section className="grid gap-5 xl:grid-cols-[minmax(220px,0.65fr)_minmax(0,1.35fr)]">
                  <div className="flex flex-col items-center justify-center rounded-xl border border-white/15 bg-[#101010] p-6 text-center">
                    <div className="mb-4 grid size-24 place-items-center overflow-hidden rounded-full border border-white/15 bg-[#1a1a1a] text-white">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="Avatar actual" className="size-full object-cover" />
                      ) : (
                        <CircleUserRound size={42} strokeWidth={1.2} />
                      )}
                    </div>
                    <p className="max-w-full truncate text-sm font-semibold">
                      {displayName || profile.email}
                    </p>
                    <p className="mt-1 text-xs text-white/55">{profile.email}</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {profile.role && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase text-white/75">
                          <BadgeCheck size={12} />
                          {profile.role}
                        </span>
                      )}
                      {profile.subscription_plan && (
                        <span className="rounded-full border border-white/15 px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase text-white/75">
                          {profile.subscription_plan}
                        </span>
                      )}
                    </div>
                  </div>

                  <form
                    onSubmit={saveProfile}
                    className="space-y-5 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6"
                  >
                    <div>
                      <h3 className="text-base font-semibold">Información personal</h3>
                      <p className="mt-1 text-xs text-white/55">
                        El email, el rol y el plan son de solo lectura.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="profile-display-name" className="text-white/80">
                        Nombre visible
                      </Label>
                      <Input
                        id="profile-display-name"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        maxLength={100}
                        className="border-white/15 bg-[#1a1a1a] text-white focus-visible:border-white/50"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="profile-country" className="text-white/80">
                        País (código ISO)
                      </Label>
                      <Input
                        id="profile-country"
                        value={country}
                        onChange={(event) => setCountry(event.target.value)}
                        placeholder="ES"
                        maxLength={2}
                        className="border-white/15 bg-[#1a1a1a] text-white placeholder:text-white/35 focus-visible:border-white/50"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="profile-email" className="text-white/80">Email</Label>
                      <Input
                        id="profile-email"
                        value={profile.email ?? ""}
                        readOnly
                        disabled
                        className="border-white/10 bg-[#141414] text-white/45 disabled:opacity-100"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="profile-avatar" className="text-white/80">
                        Avatar (JPEG, PNG o WebP; máximo 10 MB)
                      </Label>
                      <Input
                        id="profile-avatar"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="border-white/15 bg-[#1a1a1a] text-white file:text-white"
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
                        <p className="text-xs text-white/55">Nuevo avatar: {avatarFile.name}</p>
                      )}
                    </div>
                    {profileError && (
                      <p role="alert" className="text-sm text-red-300">{profileError}</p>
                    )}
                    {profileNotice && (
                      <p role="status" className="text-sm text-emerald-300">{profileNotice}</p>
                    )}
                    <Button
                      type="submit"
                      disabled={savingProfile || Boolean(avatarFile && avatarFile.size > MAX_IMAGE_BYTES)}
                      className="bg-white text-black hover:bg-white/85"
                    >
                      {savingProfile ? "Guardando…" : "Guardar perfil"}
                    </Button>
                  </form>
                </section>
              )}

              {activeSection === "creator" && creator && (
                <section className="space-y-5">
                  <div>
                    <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
                      Creator studio
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                      Crear contenido
                    </h3>
                    <p className="mt-1 text-sm text-white/60">
                      Sube audio, podcasts, audiolibros o vídeo. Máximo 500 MB por archivo.
                    </p>
                  </div>

                  <form
                    onSubmit={submitMedia}
                    className="grid gap-4 rounded-xl border border-white/15 bg-[#101010] p-5 md:grid-cols-2 md:p-6"
                  >
                    <div className="space-y-2">
                      <Label htmlFor="media-title" className="text-white/80">Título</Label>
                      <Input
                        id="media-title"
                        value={mediaTitle}
                        onChange={(event) => setMediaTitle(event.target.value)}
                        className="border-white/15 bg-[#1a1a1a] text-white"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="media-artist" className="text-white/80">
                        Artista o creador
                      </Label>
                      <Input
                        id="media-artist"
                        value={mediaArtist}
                        onChange={(event) => setMediaArtist(event.target.value)}
                        className="border-white/15 bg-[#1a1a1a] text-white"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="media-kind" className="text-white/80">
                        Tipo de contenido
                      </Label>
                      <select
                        id="media-kind"
                        value={mediaKind}
                        onChange={(event) => {
                          const kind = MEDIA_KINDS.find(
                            (value) => value === event.currentTarget.value,
                          );
                          if (kind) setMediaKind(kind);
                        }}
                        className="h-9 w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white"
                      >
                        <option value="AUDIO">Música / audio</option>
                        <option value="VIDEO">Vídeo</option>
                        <option value="PODCAST">Podcast</option>
                        <option value="AUDIOBOOK">Audiolibro</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="media-file" className="text-white/80">
                        Archivo de audio o vídeo
                      </Label>
                      <Input
                        id="media-file"
                        type="file"
                        accept="audio/*,video/*"
                        className="border-white/15 bg-[#1a1a1a] text-white file:text-white"
                        onChange={(event) => {
                          const file = event.currentTarget.files?.[0] ?? null;
                          setMediaFile(file);
                          setMediaError(
                            file && file.size > MAX_MEDIA_BYTES
                              ? "El archivo supera el límite de 500 MB."
                              : null,
                          );
                          if (file) {
                            setMediaKind(file.type.startsWith("video/") ? "VIDEO" : "AUDIO");
                          }
                        }}
                      />
                      {mediaFile && (
                        <p className="truncate text-xs text-white/55">{mediaFile.name}</p>
                      )}
                    </div>
                    {mediaError && (
                      <p role="alert" className="text-sm text-red-300 md:col-span-2">
                        {mediaError}
                      </p>
                    )}
                    {mediaNotice && (
                      <p role="status" className="text-sm text-emerald-300 md:col-span-2">
                        {mediaNotice}
                      </p>
                    )}
                    <div className="md:col-span-2">
                      <Button
                        type="submit"
                        disabled={uploadingMedia || Boolean(mediaFile && mediaFile.size > MAX_MEDIA_BYTES)}
                        className="bg-white text-black hover:bg-white/85"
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
                        <span className="text-xs text-white/55">Actualizando…</span>
                      )}
                    </div>
                    {releasesError && (
                      <p role="alert" className="mb-3 text-sm text-red-300">{releasesError}</p>
                    )}
                    {!releasesLoading && releases.length === 0 && !releasesError ? (
                      <p className="rounded-lg border border-dashed border-white/20 p-5 text-sm text-white/55">
                        Todavía no has subido ningún archivo.
                      </p>
                    ) : (
                      releases.length > 0 && (
                        <ul className="divide-y divide-white/10 rounded-lg border border-white/15 bg-[#101010]">
                          {releases.map((release) => (
                            <li key={release.id} className="flex items-center justify-between gap-4 p-4">
                              <div className="flex min-w-0 items-center gap-3">
                                <FileAudio className="shrink-0 text-white/55" size={18} />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">{release.title}</p>
                                  <p className="truncate text-xs text-white/55">
                                    {release.artist} · {release.media_kind} · {formatDuration(release.duration_secs)}
                                  </p>
                                </div>
                              </div>
                              <span className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase text-white/70">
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

              {activeSection === "settings" && (
                <section className="space-y-5">
                  <div>
                    <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
                      Cuenta / Preferencias
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                      Ajustes de cuenta
                    </h3>
                    <p className="mt-1 text-sm text-white/60">
                      Información de cuenta protegida y opciones disponibles.
                    </p>
                  </div>
                  <div className="divide-y divide-white/10 rounded-xl border border-white/15 bg-[#101010]">
                    {[
                      ["Email", profile.email || "No disponible"],
                      ["Rol", profile.role || "LISTENER"],
                      ["Plan", profile.subscription_plan || "FREE"],
                      ["País", profile.country || "Sin especificar"],
                      ["ID de usuario", String(profile.id)],
                    ].map(([label, value]) => (
                      <div key={label} className="flex flex-wrap items-center justify-between gap-2 p-4">
                        <span className="text-sm text-white/55">{label}</span>
                        <span className="text-sm font-medium">{value}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-white/45">
                    El tema de la aplicación se puede cambiar desde el control de apariencia del encabezado.
                  </p>
                </section>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
