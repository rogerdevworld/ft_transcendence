import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Bot,
  LoaderCircle,
  Search,
  Send,
  Sparkles,
  UserRoundCheck,
  UserRoundPlus,
} from "lucide-react";
import { ImageWithFallback } from "@/app/components/figma/ImageWithFallback";
import {
  askDiscoverAssistant,
  fetchArtistDirectory,
  fetchCatalogTracks,
  fetchMyFollowing,
  fetchPromptRecommendations,
  followArtist,
  getCurrentUser,
  unfollowArtist,
  type ArtistDirectoryItem,
  type CatalogTrack,
} from "@/lib/auth-api";

type ChatMessage = {
  role: "assistant" | "user";
  text: string;
  tracks?: CatalogTrack[];
  source?: "ia" | "catalogo";
  sources?: { id: string; title: string; score: number }[];
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function DiscoverPage({
  onChoose,
}: {
  onChoose: (track: CatalogTrack) => void;
}) {
  const [user, setUser] = useState(() => getCurrentUser());
  const [catalog, setCatalog] = useState<CatalogTrack[]>([]);
  const [artists, setArtists] = useState<ArtistDirectoryItem[]>([]);
  const [following, setFollowing] = useState<Set<number>>(new Set());
  const [artistQuery, setArtistQuery] = useState("");
  const [loadingArtists, setLoadingArtists] = useState(true);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [followingArtistId, setFollowingArtistId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [discoverMode, setDiscoverMode] = useState<"assistant" | "artists">("assistant");
  const endOfChatRef = useRef<HTMLDivElement>(null);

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
    Promise.all([fetchCatalogTracks(), fetchArtistDirectory()])
      .then(([tracks, directory]) => {
        if (!active) return;
        setCatalog(tracks);
        setArtists(directory);
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingArtists(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setFollowing(new Set());
      return;
    }

    let active = true;
    fetchMyFollowing()
      .then((items) => {
        if (active) setFollowing(new Set(items.map((artist) => artist.id)));
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loadingRecommendations]);

  async function searchArtists(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoadingArtists(true);
    setError(null);
    try {
      setArtists(await fetchArtistDirectory(artistQuery));
    } catch (searchError) {
      setError(errorMessage(searchError));
    } finally {
      setLoadingArtists(false);
    }
  }

  async function toggleFollow(artist: ArtistDirectoryItem) {
    if (!user) {
      setError("Inicia sesión desde tu perfil para seguir artistas.");
      return;
    }

    setFollowingArtistId(artist.id);
    setError(null);
    try {
      if (following.has(artist.id)) {
        await unfollowArtist(artist.id);
        setFollowing((current) => {
          const next = new Set(current);
          next.delete(artist.id);
          return next;
        });
      } else {
        await followArtist(artist.id);
        setFollowing((current) => new Set(current).add(artist.id));
      }
      window.dispatchEvent(new Event("following-updated"));
    } catch (followError) {
      setError(errorMessage(followError));
    } finally {
      setFollowingArtistId(null);
    }
  }

  async function askQuestion(questionText: string) {
    const prompt = questionText.trim();
    if (!prompt || loadingRecommendations) return;

    setQuestion("");
    setError(null);
    setAssistantError(null);
    setMessages((current) => [...current, { role: "user", text: prompt }]);
    setLoadingRecommendations(true);

    const [assistantResult, recommendationsResult] = await Promise.allSettled([
      askDiscoverAssistant(prompt),
      fetchPromptRecommendations(prompt),
    ]);

    const recommendedTracks =
      recommendationsResult.status === "fulfilled"
        ? recommendationsResult.value
            .map((recommendation) =>
              catalog.find((track) => track.id === Number(recommendation.id)),
            )
            .filter((track): track is CatalogTrack => Boolean(track))
        : [];
    const aiAnswer = assistantResult.status === "fulfilled"
      ? assistantResult.value.answer.trim()
      : "";
    if (assistantResult.status === "rejected") {
      setAssistantError(errorMessage(assistantResult.reason));
    }
    if (aiAnswer || recommendedTracks.length > 0) {
      const assistantText = aiAnswer || "La IA no está disponible ahora; te dejo coincidencias del catálogo publicado.";
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: assistantText,
          tracks: recommendedTracks,
          source: aiAnswer ? "ia" : "catalogo",
          sources: assistantResult.status === "fulfilled" ? assistantResult.value.sources : [],
        },
      ]);
    }
    if (recommendationsResult.status === "rejected") {
      setError(
        `No se pudieron cargar las coincidencias del catálogo. ${errorMessage(recommendationsResult.reason)}`,
      );
    }
    setLoadingRecommendations(false);
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  return (
    <div className="space-y-8">
      <header className="border-b border-border pb-6">
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Descubrir / Recomendaciones
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.05em]">Discover</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Cuéntale a la IA qué quieres aprender, escuchar o ver. También puedes buscar artistas y seguir sus novedades.
        </p>
      </header>

      <nav aria-label="Opciones de Discover" className="flex gap-2">
        <button type="button" onClick={() => setDiscoverMode("assistant")} aria-pressed={discoverMode === "assistant"} className={`rounded-full border px-4 py-2 text-sm font-medium transition ${discoverMode === "assistant" ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:bg-secondary"}`}>
          <span className="inline-flex items-center gap-2"><Bot size={15} /> Hablar con la IA</span>
        </button>
        <button type="button" onClick={() => setDiscoverMode("artists")} aria-pressed={discoverMode === "artists"} className={`rounded-full border px-4 py-2 text-sm font-medium transition ${discoverMode === "artists" ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:bg-secondary"}`}>
          <span className="inline-flex items-center gap-2"><Search size={15} /> Explorar artistas</span>
        </button>
      </nav>

      {error && (
        <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-500">
          {error}
        </p>
      )}

      <div className={`grid gap-8 ${discoverMode === "assistant" ? "xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]" : ""}`}>
        {discoverMode === "assistant" && (
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/5">
          <div className="flex items-center gap-3 border-b border-border bg-gradient-to-r from-secondary/70 via-card to-card p-4 md:p-5">
            <div className="grid size-10 place-items-center rounded-xl bg-foreground text-background shadow-sm">
              <Bot size={19} />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Asistente de descubrimiento</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">IA conversacional y recomendaciones del catálogo</p>
            </div>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-[10px] font-medium text-muted-foreground">
              <Sparkles size={12} className={assistantError ? "text-amber-500" : "text-red-500"} />
              {assistantError ? "IA · error" : "IA · Ollama"}
            </span>
          </div>

          {assistantError && (
            <p role="alert" className="border-b border-amber-500/20 bg-amber-500/5 px-4 py-2.5 text-xs leading-5 text-amber-700 dark:text-amber-300">
              La IA no respondió: {assistantError}
            </p>
          )}

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-6">
            {messages.length === 0 && (
              <div className="flex min-h-[320px] flex-col items-center justify-center text-center">
                <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-secondary text-foreground">
                  <Sparkles size={23} />
                </div>
                <h3 className="text-lg font-semibold tracking-tight">¿Qué quieres descubrir?</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                  Escribe una petición. La IA responderá y buscará contenido publicado relacionado.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {["Recomiéndame música", "Quiero aprender algo nuevo", "Busca podcasts para mí", "Sorpréndeme"].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => void askQuestion(suggestion)}
                      className="rounded-full border border-border bg-background px-3 py-2 text-xs text-muted-foreground transition hover:border-foreground hover:text-foreground"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex gap-3 ${message.role === "user" ? "justify-end" : ""}`}
              >
                {message.role === "assistant" && (
                  <div className="grid size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground">
                    <Bot size={15} />
                  </div>
                )}
                <div className={`min-w-0 max-w-[88%] ${message.role === "user" ? "order-first" : ""}`}>
                  {message.source && (
                    <p className={`mb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground ${message.role === "user" ? "text-right" : ""}`}>
                      {message.source === "ia" ? "Respuesta de IA" : "Coincidencia de catálogo"}
                    </p>
                  )}
                  <p
                    className={`whitespace-pre-wrap rounded-xl px-4 py-3 text-sm leading-6 ${
                      message.role === "user"
                        ? "bg-foreground text-background"
                        : "border border-border bg-background text-foreground"
                    }`}
                  >
                    {message.text}
                  </p>
                  {message.sources && message.sources.length > 0 && (
                    <p className="mt-2 text-[10px] text-muted-foreground">
                      Contexto: {message.sources.map((source) => source.title).join(" · ")}
                    </p>
                  )}
                  {message.tracks && message.tracks.length > 0 && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {message.tracks.map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => onChoose(track)}
                          className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-background p-2 text-left transition hover:border-foreground"
                        >
                          <ImageWithFallback
                            src={track.images[0]?.url ?? ""}
                            alt=""
                            className="size-12 shrink-0 rounded-md object-cover"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-semibold">{track.title}</span>
                            <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                              {track.media_kind} · {track.artist}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-[9px] uppercase text-muted-foreground">
                            Reproducir
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {message.role === "assistant" && index === messages.length - 1 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {["Dame más opciones", "Algo diferente", "¿Por qué me recomiendas esto?"].map((reply) => (
                        <button key={reply} type="button" disabled={loadingRecommendations} onClick={() => void askQuestion(reply)} className="rounded-full border border-border px-3 py-1.5 text-[11px] text-muted-foreground transition hover:border-foreground hover:text-foreground disabled:opacity-40">
                          {reply}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {message.role === "user" && (
                  <div className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
                    <span className="text-xs font-semibold">
                      {user?.display_name?.slice(0, 1).toUpperCase() ?? "T"}
                    </span>
                  </div>
                )}
              </div>
            ))}
            {loadingRecommendations && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle size={16} className="animate-spin" />
                Buscando recomendaciones…
              </div>
            )}
            <div ref={endOfChatRef} />
          </div>

          <form onSubmit={submitQuestion} className="border-t border-border bg-background/70 p-3 md:p-4">
            <label htmlFor="discover-question" className="sr-only">
              ¿Qué quieres descubrir?
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-1.5 pl-4 shadow-sm transition focus-within:border-foreground focus-within:ring-2 focus-within:ring-foreground/10">
              <input
                id="discover-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ej. Quiero aprender fotografía con podcasts"
                className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                disabled={!question.trim() || loadingRecommendations}
                aria-label="Enviar pregunta"
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-foreground text-background transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send size={16} />
              </button>
            </div>
          </form>
        </section>
        )}

        <section className={`min-w-0 ${discoverMode === "artists" ? "max-w-4xl" : ""}`}>
          <div className="mb-4">
            <p className="mb-1 font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              Comunidad / Creadores aprobados
            </p>
            <h2 className="text-2xl font-semibold tracking-[-0.045em]">Artistas</h2>
          </div>
          <form onSubmit={searchArtists} className="mb-4 flex gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-border bg-card px-4">
              <Search size={16} className="shrink-0 text-muted-foreground" />
              <input
                value={artistQuery}
                onChange={(event) => setArtistQuery(event.target.value)}
                placeholder="Nombre o tipo de artista"
                className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
            <button
              type="submit"
              aria-label="Buscar artistas"
              className="grid size-10 shrink-0 place-items-center rounded-full border border-border transition hover:bg-secondary"
            >
              <Search size={16} />
            </button>
          </form>

          <div className="space-y-2">
            {loadingArtists ? (
              <p className="rounded-lg border border-border p-5 text-sm text-muted-foreground">
                Cargando artistas…
              </p>
            ) : artists.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">
                No se encontraron artistas aprobados.
              </p>
            ) : (
              artists.map((artist) => {
                const isFollowing = following.has(artist.id);
                return (
                  <article
                    key={artist.id}
                    className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card p-3"
                  >
                    <a
                      href={`/artists/${artist.slug}`}
                      className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-semibold"
                    >
                      {artist.images[0]?.url ? (
                        <img src={artist.images[0].url} alt="" className="size-full object-cover" />
                      ) : (
                        artist.display_name.slice(0, 1).toUpperCase()
                      )}
                    </a>
                    <div className="min-w-0 flex-1">
                      <a href={`/artists/${artist.slug}`} className="flex items-center gap-1 truncate text-sm font-semibold hover:underline">
                        <span className="truncate">{artist.display_name}</span>
                        {artist.is_verified && <BadgeCheck size={14} className="shrink-0 text-sky-500" />}
                      </a>
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">
                        {artist.creator_type} · {artist.followers_total} seguidores
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!user || followingArtistId === artist.id}
                      onClick={() => void toggleFollow(artist)}
                      title={!user ? "Inicia sesión para seguir" : isFollowing ? "Dejar de seguir" : "Seguir"}
                      aria-label={isFollowing ? `Dejar de seguir a ${artist.display_name}` : `Seguir a ${artist.display_name}`}
                      className="grid size-9 shrink-0 place-items-center rounded-full border border-border transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isFollowing ? <UserRoundCheck size={16} /> : <UserRoundPlus size={16} />}
                    </button>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
