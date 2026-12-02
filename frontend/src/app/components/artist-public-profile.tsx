import { useEffect, useState } from "react";
import { ArrowLeft, BadgeCheck, UserRoundCheck, UserRoundPlus } from "lucide-react";
import { ImageWithFallback } from "@/app/components/figma/ImageWithFallback";
import {
  fetchPublicArtistEvents,
  fetchPublicArtistBySlug,
  fetchPublicArtistProfile,
  fetchMyFollowing,
  followArtist,
  getCurrentUser,
  unfollowArtist,
  type CreatorEvent,
  type ArtistPublicProfile,
  type AuthUser,
} from "@/lib/auth-api";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function ArtistPublicProfile({
  userId,
  slug,
}: {
  userId?: number;
  slug?: string;
}) {
  const [profile, setProfile] = useState<ArtistPublicProfile | null>(null);
  const [events, setEvents] = useState<CreatorEvent[]>([]);
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [isFollowing, setIsFollowing] = useState(false);
  const [followingLoading, setFollowingLoading] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [followError, setFollowError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const syncUser = () => setUser(getCurrentUser());
    window.addEventListener("auth-session-changed", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("auth-session-changed", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setEventError(null);
    const loadProfile = userId
      ? fetchPublicArtistProfile(userId)
      : slug
        ? fetchPublicArtistBySlug(slug)
        : Promise.reject(new Error("No se especificó el artista."));
    loadProfile
      .then((result) => {
        if (active) {
          setProfile(result);
          void fetchPublicArtistEvents(result.id)
            .then((items) => {
              if (active) setEvents(items);
            })
            .catch(() => {
              if (active) setEventError("No se pudieron cargar los eventos de este artista.");
            });
        }
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, slug]);

  useEffect(() => {
    if (!profile || !user) {
      setIsFollowing(false);
      return;
    }

    let active = true;
    fetchMyFollowing()
      .then((artists) => {
        if (active) setIsFollowing(artists.some((artist) => artist.id === profile.id));
      })
      .catch((loadError: unknown) => {
        if (active) setFollowError(errorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [profile?.id, user?.id]);

  async function toggleFollow() {
    if (!profile || !user) return;
    setFollowingLoading(true);
    setFollowError(null);
    try {
      if (isFollowing) {
        await unfollowArtist(profile.id);
        setIsFollowing(false);
        setProfile((current) =>
          current ? { ...current, followers_total: Math.max(0, current.followers_total - 1) } : current,
        );
      } else {
        await followArtist(profile.id);
        setIsFollowing(true);
        setProfile((current) =>
          current ? { ...current, followers_total: current.followers_total + 1 } : current,
        );
      }
      window.dispatchEvent(new Event("following-updated"));
    } catch (error) {
      setFollowError(errorMessage(error));
    } finally {
      setFollowingLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background text-foreground">
        <p className="text-sm text-muted-foreground">Cargando perfil de artista…</p>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-5 text-foreground">
        <section className="max-w-md text-center">
          <p role="alert" className="text-sm text-red-500">
            {error ?? "No se encontró el perfil de artista."}
          </p>
          <a href="/" className="mt-5 inline-flex items-center gap-2 text-sm hover:text-red-500">
            <ArrowLeft size={16} /> Volver a explorar
          </a>
        </section>
      </main>
    );
  }

  const avatar = profile.images[0]?.url;

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
        <a
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft size={16} /> Volver a explorar
        </a>

        <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="relative h-48 overflow-hidden bg-muted md:h-72">
            {profile.banner_image && (
              <img
                src={profile.banner_image}
                alt=""
                className="size-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-black/50 via-transparent to-transparent" />
          </div>
          <div className="relative px-5 pb-7 md:px-8">
            <div className="-mt-12 flex flex-wrap items-end gap-4 md:-mt-16">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-card bg-secondary text-3xl font-semibold md:size-32">
                {avatar ? (
                  <img src={avatar} alt="" className="size-full object-cover" />
                ) : (
                  profile.display_name.slice(0, 1).toUpperCase()
                )}
              </div>
              <div className="pb-2">
                <p className="mb-1 inline-flex items-center gap-1.5 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-red-500">
                  <BadgeCheck size={13} /> {profile.is_verified ? "Artista verificado" : "Artista"}
                </p>
                <h1 className="text-3xl font-semibold tracking-[-0.05em] md:text-5xl">
                  {profile.display_name}
                </h1>
                <p className="mt-1 text-xs uppercase tracking-wide text-muted-foreground">
                  {profile.creator_type}
                </p>
              </div>
              {profile.country && (
                <span className="ml-auto pb-3 text-xs text-muted-foreground">{profile.country}</span>
              )}
              <div className="ml-auto flex items-center gap-3 pb-2">
                <span className="text-xs text-muted-foreground">
                  {profile.followers_total} seguidores
                </span>
                {user && Number(user.id) !== profile.id && (
                  <button
                    type="button"
                    disabled={followingLoading}
                    onClick={() => void toggleFollow()}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-foreground px-4 text-xs font-semibold text-background transition hover:bg-red-500 disabled:opacity-50"
                  >
                    {isFollowing ? <UserRoundCheck size={15} /> : <UserRoundPlus size={15} />}
                    {isFollowing ? "Siguiendo" : "Seguir"}
                  </button>
                )}
              </div>
            </div>
            {followError && (
              <p role="alert" className="mt-4 text-sm text-red-500">{followError}</p>
            )}
            {profile.artist_bio && (
              <p className="mt-6 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {profile.artist_bio}
              </p>
            )}
          </div>
        </section>

        <section className="mt-10">
          <div className="mb-5">
            <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Próximas fechas
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.04em]">Conciertos y eventos</h2>
          </div>
          {eventError ? (
            <p role="alert" className="rounded-xl border border-red-500/30 p-5 text-sm text-red-400">
              {eventError}
            </p>
          ) : events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No hay eventos públicos próximos.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {events.map((event) => (
                <article key={event.id} className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs uppercase tracking-wide text-red-500">{event.event_type}</p>
                  <h3 className="mt-1 font-semibold">{event.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {new Date(event.starts_at).toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{event.venue}</p>
                  {event.description && (
                    <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">
                      {event.description}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-10">
          <div className="mb-5">
            <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Lanzamientos aprobados
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.04em]">Contenido</h2>
          </div>
          {profile.releases.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Este artista todavía no tiene lanzamientos publicados.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {profile.releases.map((release) => (
                <article key={release.id} className="min-w-0">
                  <div className="aspect-square overflow-hidden rounded-xl bg-muted">
                    <ImageWithFallback
                      src={release.images[0]?.url ?? ""}
                      alt={`${release.title} portada`}
                      className="size-full object-cover"
                    />
                  </div>
                  <h3 className="mt-3 truncate text-sm font-semibold">{release.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {release.media_kind} · {release.artist}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
