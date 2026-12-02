import { useEffect, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronLeft,
  CircleUserRound,
  Disc3,
  Settings2,
  Moon,
  Sun,
  Upload,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { CreatorStudio } from "@/app/components/creator-studio";
import { ArtistAdminPanel } from "@/app/components/artist-admin-panel";
import { ArtistEvents } from "@/app/components/artist-events";
import { CreatorAnalytics } from "@/app/components/creator-analytics";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  applyForArtist,
  checkArtistSlugAvailability,
  fetchMyProfile,
  fetchMyFollowing,
  saveCurrentUser,
  updateMyProfile,
  uploadProfileImage,
  type ArtistDirectoryItem,
  type AuthUser,
} from "@/lib/auth-api";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

type ProfileSection = "profile" | "artist" | "events" | "creator" | "albums" | "analytics" | "admin" | "settings";

const CREATOR_TYPES = [
  ["SINGER", "Cantante"],
  ["MUSICIAN", "Músico/a"],
  ["COMEDIAN", "Comediante"],
  ["ACTOR", "Actor / actriz"],
  ["FILMMAKER", "Cineasta"],
  ["DANCER", "Bailarín/a"],
  ["PODCASTER", "Podcaster"],
  ["CREATOR", "Creador/a"],
  ["OTHER", "Otro"],
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function UserProfile({
  onClose,
  initialSection = "profile",
  darkMode,
  onToggleTheme,
}: {
  onClose: () => void;
  initialSection?: ProfileSection;
  darkMode: boolean;
  onToggleTheme: () => void;
}) {
  const [activeSection, setActiveSection] = useState<ProfileSection>(initialSection);
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [following, setFollowing] = useState<ArtistDirectoryItem[]>([]);
  const [followingError, setFollowingError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [artistBio, setArtistBio] = useState("");
  const [creatorType, setCreatorType] = useState("MUSICIAN");
  const [allowDirectMessages, setAllowDirectMessages] = useState(true);
  const [publicSlug, setPublicSlug] = useState("");
  const [slugStatus, setSlugStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [applicationMessage, setApplicationMessage] = useState("");
  const [artistError, setArtistError] = useState<string | null>(null);
  const [artistNotice, setArtistNotice] = useState<string | null>(null);
  const [savingArtist, setSavingArtist] = useState(false);
  const [profileLoading, setProfileLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!bannerFile) {
      setBannerPreviewUrl(null);
      return;
    }

    const previewUrl = URL.createObjectURL(bannerFile);
    setBannerPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [bannerFile]);
  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const user = await fetchMyProfile();
        if (!active) return;
        setProfile(user);
        setDisplayName(user.display_name ?? "");
        setCountry(user.country ?? "");
        setArtistBio(user.artist_bio ?? "");
        setCreatorType(user.creator_type ?? "MUSICIAN");
        setAllowDirectMessages(user.allow_direct_messages ?? true);
        setPublicSlug(user.public_slug ?? "");
        saveCurrentUser(user);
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

  useEffect(() => {
    if (!profile || !publicSlug.trim()) {
      setSlugStatus("idle");
      return;
    }
    const slug = publicSlug.trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) {
      setSlugStatus("invalid");
      return;
    }
    setSlugStatus("checking");
    let active = true;
    const timer = window.setTimeout(() => {
      void checkArtistSlugAvailability(slug)
        .then((available) => { if (active) setSlugStatus(available ? "available" : "taken"); })
        .catch(() => { if (active) setSlugStatus("idle"); });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [profile?.id, profile?.role, profile?.artist_application_status, publicSlug]);

  useEffect(() => {
    if (profileLoading) return;
    const role = profile?.role?.toUpperCase();
    const canPublish = role === "ARTIST" || role === "ADMIN";
    setActiveSection(
      (initialSection === "creator" || initialSection === "albums") && !canPublish
        ? "artist"
        : initialSection,
    );
  }, [initialSection, profile?.role, profileLoading]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    const refresh = () => {
      void fetchMyFollowing()
        .then((items) => {
          if (active) {
            setFollowing(items);
            setFollowingError(null);
          }
        })
        .catch((error: unknown) => {
          if (active) setFollowingError(errorMessage(error));
        });
    };
    refresh();
    window.addEventListener("following-updated", refresh);
    return () => {
      active = false;
      window.removeEventListener("following-updated", refresh);
    };
  }, [profile?.id]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setProfileError("El nombre visible es obligatorio.");
      return;
    }
    if (publicSlug.trim() && slugStatus !== "available") {
      setProfileError(slugStatus === "taken" ? "Ese enlace ya está en uso." : "Espera a que se valide el enlace público.");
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
        public_slug: publicSlug.trim().toLowerCase(),
        ...(images ? { images } : {}),
      });
      setProfile(updated);
      setDisplayName(updated.display_name ?? "");
      setCountry(updated.country ?? "");
      setPublicSlug(updated.public_slug ?? "");
      setAvatarFile(null);
      saveCurrentUser(updated);
      setProfileNotice("Tu perfil y los ajustes de cuenta se han actualizado.");
    } catch (error) {
      setProfileError(errorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitArtistApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setArtistError(null);
    setArtistNotice(null);
    setSavingArtist(true);
    try {
      const updated = await applyForArtist(applicationMessage, creatorType);
      setProfile(updated);
      saveCurrentUser(updated);
      setArtistNotice("Tu solicitud de artista se ha enviado para revisión.");
    } catch (error) {
      setArtistError(errorMessage(error));
    } finally {
      setSavingArtist(false);
    }
  }

  async function saveArtistProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setArtistError(null);
    setArtistNotice(null);
    setSavingArtist(true);
    try {
      const uploaded = bannerFile ? await uploadProfileImage(bannerFile) : null;
      const updated = await updateMyProfile(profile.id, {
        display_name: profile.display_name ?? "",
        country: profile.country ?? "",
        artist_bio: artistBio,
        creator_type: creatorType,
        allow_direct_messages: allowDirectMessages,
        ...(uploaded ? { banner_image: uploaded.image.url } : {}),
      });
      setProfile(updated);
      setArtistBio(updated.artist_bio ?? "");
      setAllowDirectMessages(updated.allow_direct_messages ?? true);
      setBannerFile(null);
      saveCurrentUser(updated);
      setArtistNotice("Tu perfil público se ha actualizado.");
    } catch (error) {
      setArtistError(errorMessage(error));
    } finally {
      setSavingArtist(false);
    }
  }

  const avatarUrl = profile?.images?.[0]?.url;
  const role = profile?.role?.toUpperCase();
  const isArtist =
    role === "ARTIST" && profile?.artist_application_status === "APPROVED";
  const canPublish = isArtist || role === "ADMIN";
  const isAdmin = role === "ADMIN";
  const sections: { id: ProfileSection; label: string; icon: LucideIcon }[] = [
    { id: "profile", label: "Perfil personal", icon: UserRound },
    ...(canPublish ? [{ id: "analytics" as const, label: "Dashboard musical", icon: ChartNoAxesCombined }] : []),
    ...(!isAdmin
      ? [
          {
            id: "artist" as const,
            label: isArtist
              ? "Perfil público"
              : profile?.artist_application_status === "PENDING"
                ? "Solicitud de artista"
                : "Ser artista",
            icon: BadgeCheck,
          },
        ]
      : []),
    ...(canPublish
      ? [
          { id: "creator" as const, label: "Crear contenido", icon: Upload },
          { id: "albums" as const, label: "Gestionar álbumes", icon: Disc3 },
        ]
      : []),
    ...(isArtist
      ? [{ id: "events" as const, label: "Conciertos y eventos", icon: CalendarDays }]
      : []),
    ...(isAdmin
      ? [{ id: "admin" as const, label: "Revisiones", icon: BadgeCheck }]
      : []),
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
                <section className="max-w-3xl space-y-5">
                  <div className="flex flex-col items-center rounded-xl border border-white/15 bg-[#101010] p-8 text-center">
                    <div className="mb-4 grid size-24 place-items-center overflow-hidden rounded-full border border-white/15 bg-[#1a1a1a] text-white">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="Avatar actual" className="size-full object-cover" />
                      ) : (
                        <CircleUserRound size={42} strokeWidth={1.2} />
                      )}
                    </div>
                    <p className="max-w-full truncate text-xl font-semibold">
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
                    <p className="mt-6 max-w-md text-sm text-white/55">
                      Tu foto y los datos visibles de tu cuenta aparecen aquí. Para modificarlos, ve a Ajustes de cuenta.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/15 bg-[#101010] p-5">
                    <div className="mb-4 flex items-end justify-between gap-4">
                      <div>
                        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-white/45">
                          Tu biblioteca social
                        </p>
                        <h3 className="mt-1 text-lg font-semibold">Artistas que sigues</h3>
                      </div>
                      <span className="font-[DM_Mono] text-xs text-white/45">{following.length}</span>
                    </div>
                    {followingError && (
                      <p role="alert" className="mb-3 text-xs text-red-300">
                        No se pudieron cargar los artistas que sigues: {followingError}
                      </p>
                    )}
                    {following.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-white/15 p-4 text-sm text-white/55">
                        Aún no sigues a ningún artista. Descubre creadores para ver sus novedades aquí.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {following.map((artist) => (
                          <a
                            key={artist.id}
                            href={`/artists/${artist.slug}`}
                            className="flex min-w-0 items-center gap-3 rounded-lg border border-white/10 p-3 transition hover:bg-white/5"
                          >
                            <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 text-sm font-semibold">
                              {artist.images[0]?.url ? (
                                <img src={artist.images[0].url} alt="" className="size-full object-cover" />
                              ) : (
                                artist.display_name.slice(0, 1).toUpperCase()
                              )}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">{artist.display_name}</span>
                              <span className="mt-1 block truncate text-[10px] uppercase text-white/45">
                                {artist.creator_type}
                              </span>
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {activeSection === "analytics" && canPublish && <CreatorAnalytics />}

              {activeSection === "artist" && (
                isArtist ? (
                  <section className="space-y-5">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
                          Perfil de artista verificado
                        </p>
                        <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                          Tu perfil público
                        </h3>
                        <p className="mt-1 text-sm text-white/60">
                          Personaliza tu banner y biografía. Solo se mostrarán lanzamientos aprobados.
                        </p>
                      </div>
                      <a
                        href={profile.public_slug || profile.artist_slug ? `/artists/${profile.public_slug ?? profile.artist_slug}` : `/artists/${profile.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sm font-medium text-red-400 hover:text-red-300"
                      >
                        Ver perfil público
                      </a>
                    </div>
                    <form
                      onSubmit={saveArtistProfile}
                      className="space-y-5 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6"
                    >
                      {(bannerPreviewUrl || profile.banner_image) && (
                        <div className="aspect-[3/1] overflow-hidden rounded-lg border border-white/10 bg-[#1a1a1a]">
                          <img
                            src={bannerPreviewUrl ?? profile.banner_image ?? ""}
                            alt="Vista previa del banner"
                            className="size-full object-cover"
                          />
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="artist-banner" className="text-white/80">
                          Banner público (JPEG, PNG o WebP; máximo 10 MB)
                        </Label>
                        <Input
                          id="artist-banner"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0] ?? null;
                            setBannerFile(file);
                            setArtistError(
                              file && file.size > MAX_IMAGE_BYTES
                                ? "La imagen supera el límite de 10 MB."
                                : null,
                            );
                          }}
                          className="border-white/15 bg-[#1a1a1a] text-white file:text-white"
                        />
                        {bannerFile && (
                          <p className="truncate text-xs text-white/55">{bannerFile.name}</p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="creator-type" className="text-white/80">
                          Tipo de creador
                        </Label>
                        <select
                          id="creator-type"
                          value={creatorType}
                          onChange={(event) => setCreatorType(event.target.value)}
                          className="h-10 w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white"
                        >
                          {CREATOR_TYPES.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="artist-bio" className="text-white/80">
                          Biografía pública
                        </Label>
                        <textarea
                          id="artist-bio"
                          value={artistBio}
                          onChange={(event) => setArtistBio(event.target.value)}
                          maxLength={2000}
                          rows={5}
                          className="w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 py-2 text-sm text-white outline-none focus-visible:border-white/50"
                          placeholder="Cuéntale al público quién eres y qué creas."
                        />
                      </div>
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4">
                        <input type="checkbox" checked={allowDirectMessages} onChange={(event) => setAllowDirectMessages(event.target.checked)} className="mt-1 accent-white" />
                        <span>
                          <span className="block text-sm font-medium text-white">Aceptar mensajes directos</span>
                          <span className="mt-1 block text-xs leading-5 text-white/55">Si desactivas esta opción, otros usuarios no podrán iniciar una conversación desde tu perfil.</span>
                        </span>
                      </label>
                      {artistError && (
                        <p role="alert" className="text-sm text-red-300">{artistError}</p>
                      )}
                      {artistNotice && (
                        <p role="status" className="text-sm text-emerald-300">{artistNotice}</p>
                      )}
                      <Button
                        type="submit"
                        disabled={savingArtist || Boolean(bannerFile && bannerFile.size > MAX_IMAGE_BYTES)}
                        className="bg-white text-black hover:bg-white/85"
                      >
                        {savingArtist ? "Guardando…" : "Guardar perfil público"}
                      </Button>
                    </form>
                  </section>
                ) : (
                  <section className="max-w-2xl space-y-5">
                    <div>
                      <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
                        Solicitud de artista
                      </p>
                      <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
                        Publica como artista
                      </h3>
                      <p className="mt-1 text-sm text-white/60">
                        Un administrador revisará tu solicitud. Cuando se apruebe, podrás crear tu perfil público y enviar contenido para revisión.
                      </p>
                    </div>
                    {profile.artist_application_status === "PENDING" ? (
                      <p className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-5 text-sm text-amber-100">
                        Tu solicitud está pendiente de revisión por un administrador.
                      </p>
                    ) : (
                      <form
                        onSubmit={submitArtistApplication}
                        className="space-y-4 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6"
                      >
                        {profile.artist_application_status === "REJECTED" && (
                          <p className="text-sm text-white/60">
                            La solicitud anterior no fue aprobada. Puedes enviar una nueva con más información.
                          </p>
                        )}
                        <div className="space-y-2">
                          <Label htmlFor="application-creator-type" className="text-white/80">
                            Tipo de creador
                          </Label>
                          <select
                            id="application-creator-type"
                            value={creatorType}
                            onChange={(event) => setCreatorType(event.target.value)}
                            className="h-10 w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white"
                          >
                            {CREATOR_TYPES.map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="artist-application-message" className="text-white/80">
                            Cuéntanos sobre tu proyecto
                          </Label>
                          <textarea
                            id="artist-application-message"
                            value={applicationMessage}
                            onChange={(event) => setApplicationMessage(event.target.value)}
                            minLength={20}
                            maxLength={2000}
                            required
                            rows={5}
                            className="w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 py-2 text-sm text-white outline-none focus-visible:border-white/50"
                            placeholder="Describe qué tipo de contenido creas y comparte enlaces o contexto relevante."
                          />
                        </div>
                        {artistError && (
                          <p role="alert" className="text-sm text-red-300">{artistError}</p>
                        )}
                        {artistNotice && (
                          <p role="status" className="text-sm text-emerald-300">{artistNotice}</p>
                        )}
                        <Button
                          type="submit"
                          disabled={savingArtist || applicationMessage.trim().length < 20}
                          className="bg-white text-black hover:bg-white/85"
                        >
                          {savingArtist ? "Enviando…" : "Solicitar aprobación"}
                        </Button>
                      </form>
                    )}
                  </section>
                )
              )}

              {activeSection === "admin" && isAdmin && <ArtistAdminPanel />}

              {activeSection === "events" && isArtist && <ArtistEvents />}

              {activeSection === "creator" && (
                canPublish && <CreatorStudio user={profile} initialView="upload" />
              )}

              {activeSection === "albums" && (
                canPublish && <CreatorStudio user={profile} initialView="albums" />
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
                      Modifica tu nombre, país y foto de perfil. El email, el rol y el plan son de solo lectura.
                    </p>
                  </div>
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(240px,0.7fr)]">
                    <form
                      onSubmit={saveProfile}
                      className="space-y-5 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6"
                    >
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
                        <Label htmlFor="user-public-slug" className="text-white/80">Enlace de tu perfil</Label>
                        <div className="flex items-center rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white/55">
                          <span className="shrink-0">42base/artists/</span>
                          <Input id="user-public-slug" value={publicSlug} onChange={(event) => setPublicSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"))} maxLength={40} placeholder="mi-perfil" className="border-0 bg-transparent text-white shadow-none focus-visible:ring-0" />
                        </div>
                        <p aria-live="polite" className={`text-xs ${slugStatus === "available" ? "text-emerald-300" : slugStatus === "taken" || slugStatus === "invalid" ? "text-red-300" : "text-white/45"}`}>
                          {slugStatus === "checking" ? "Comprobando disponibilidad…" : slugStatus === "available" ? "Este enlace está disponible." : slugStatus === "taken" ? "Este enlace ya está en uso." : slugStatus === "invalid" ? "Usa 3–40 letras minúsculas, números o guiones; sin guion al principio o al final." : publicSlug ? "Comprueba el enlace antes de guardar." : "Elige un nombre para tu enlace público."}
                        </p>
                        {(profile.public_slug || profile.artist_slug) && <a href={`/artists/${profile.public_slug ?? profile.artist_slug}`} target="_blank" rel="noreferrer" className="inline-block text-sm text-red-300 hover:text-red-200">Ver mi perfil público</a>}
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
                          Foto de perfil (JPEG, PNG o WebP; máximo 10 MB)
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
                          <p className="text-xs text-white/55">Nueva foto: {avatarFile.name}</p>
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
                        disabled={savingProfile || Boolean(avatarFile && avatarFile.size > MAX_IMAGE_BYTES) || slugStatus === "checking" || slugStatus === "taken" || slugStatus === "invalid"}
                        className="bg-white text-black hover:bg-white/85"
                      >
                        {savingProfile ? "Guardando…" : "Guardar cambios"}
                      </Button>
                    </form>
                    <div className="divide-y divide-white/10 rounded-xl border border-white/15 bg-[#101010]">
                      {[
                        ["Rol", profile.role || "LISTENER"],
                        ["Plan", profile.subscription_plan || "FREE"],
                        ["ID de usuario", String(profile.id)],
                      ].map(([label, value]) => (
                        <div key={label} className="flex flex-wrap items-center justify-between gap-2 p-4">
                          <span className="text-sm text-white/55">{label}</span>
                          <span className="text-sm font-medium">{value}</span>
                        </div>
                      ))}
                      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="text-sm font-medium">Apariencia</p>
                          <p className="mt-1 text-xs text-white/50">{darkMode ? "Modo oscuro" : "Modo claro"}</p>
                        </div>
                        <Button type="button" variant="outline" onClick={onToggleTheme}>
                          {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                          Cambiar tema
                        </Button>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
