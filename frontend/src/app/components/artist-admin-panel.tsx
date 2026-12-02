import { useCallback, useEffect, useState } from "react";
import {
  fetchAdminArtistApplications,
  fetchAdminReviewAlbums,
  fetchAdminReviewTracks,
  moderateAlbum,
  moderateArtistApplication,
  moderateTrack,
  type AdminReviewTrack,
  type ArtistApplication,
  type StudioAlbum,
} from "@/lib/auth-api";
import { Button } from "@/app/components/ui/button";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function ArtistAdminPanel() {
  const [applications, setApplications] = useState<ArtistApplication[]>([]);
  const [tracks, setTracks] = useState<AdminReviewTrack[]>([]);
  const [albums, setAlbums] = useState<StudioAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [applicationsResult, tracksResult, albumsResult] = await Promise.allSettled([
      fetchAdminArtistApplications(),
      fetchAdminReviewTracks(),
      fetchAdminReviewAlbums(),
    ]);

    const errors: string[] = [];
    if (applicationsResult.status === "fulfilled") {
      setApplications(applicationsResult.value);
    } else {
      setApplications([]);
      errors.push(errorMessage(applicationsResult.reason));
    }
    if (tracksResult.status === "fulfilled") {
      setTracks(tracksResult.value);
    } else {
      setTracks([]);
      errors.push(errorMessage(tracksResult.reason));
    }
    if (albumsResult.status === "fulfilled") {
      setAlbums(albumsResult.value);
    } else {
      setAlbums([]);
      errors.push(errorMessage(albumsResult.reason));
    }
    setError(errors.length ? errors.join(" ") : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function reviewApplication(id: number, decision: "APPROVE" | "REJECT") {
    const action = `artist:${id}`;
    setBusyAction(action);
    setError(null);
    setNotice(null);
    try {
      await moderateArtistApplication(id, decision);
      setNotice(decision === "APPROVE" ? "Artista aprobado." : "Solicitud rechazada.");
      await reload();
    } catch (reviewError) {
      setError(errorMessage(reviewError));
    } finally {
      setBusyAction(null);
    }
  }

  async function reviewTrack(trackId: number, action: "APPROVE" | "REJECT") {
    const busyKey = `track:${trackId}`;
    setBusyAction(busyKey);
    setError(null);
    setNotice(null);
    try {
      await moderateTrack(trackId, action);
      setNotice(action === "APPROVE" ? "Contenido publicado." : "Contenido rechazado.");
      await reload();
    } catch (reviewError) {
      setError(errorMessage(reviewError));
    } finally {
      setBusyAction(null);
    }
  }

  async function reviewAlbum(albumId: number, status: "PUBLISHED" | "REJECTED") {
    const busyKey = `album:${albumId}`;
    setBusyAction(busyKey);
    setError(null);
    setNotice(null);
    try {
      await moderateAlbum(albumId, status);
      setNotice(status === "PUBLISHED" ? "Álbum publicado." : "Álbum rechazado.");
      await reload();
    } catch (reviewError) {
      setError(errorMessage(reviewError));
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
          Moderación
        </p>
        <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
          Revisiones pendientes
        </h3>
        <p className="mt-1 text-sm text-white/60">
          Aprueba los perfiles antes de permitirles publicar y revisa cada lanzamiento antes de hacerlo público.
        </p>
      </header>

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}

      <section className="space-y-3">
        <h4 className="text-lg font-semibold">Solicitudes de artista</h4>
        {loading ? (
          <p className="text-sm text-white/55">Cargando solicitudes…</p>
        ) : applications.length === 0 ? (
          <p className="rounded-lg border border-white/10 p-4 text-sm text-white/55">
            No hay solicitudes pendientes.
          </p>
        ) : (
          applications.map((application) => {
            const busy = busyAction === `artist:${application.id}`;
            return (
              <article
                key={application.id}
                className="rounded-lg border border-white/15 bg-[#101010] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h5 className="font-semibold">{application.display_name}</h5>
                    <p className="text-xs text-white/50">{application.email}</p>
                    <p className="mt-3 whitespace-pre-wrap text-sm text-white/75">
                      {application.message}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => void reviewApplication(application.id, "REJECT")}
                      variant="outline"
                      className="border-white/20 bg-transparent text-white hover:bg-white/10"
                    >
                      Rechazar
                    </Button>
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => void reviewApplication(application.id, "APPROVE")}
                      className="bg-white text-black hover:bg-white/85"
                    >
                      Aprobar artista
                    </Button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h4 className="text-lg font-semibold">Álbumes por aprobar</h4>
        {loading ? (
          <p className="text-sm text-white/55">Cargando álbumes…</p>
        ) : albums.length === 0 ? (
          <p className="rounded-lg border border-white/10 p-4 text-sm text-white/55">
            No hay álbumes pendientes.
          </p>
        ) : (
          albums.map((album) => {
            const busy = busyAction === `album:${album.id}`;
            return (
              <article
                key={album.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/15 bg-[#101010] p-4"
              >
                <div>
                  <h5 className="font-semibold">{album.title}</h5>
                  <p className="mt-1 text-xs text-white/55">
                    {album.artist} · {album.tracks_count} pista(s) · ID {album.id}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void reviewAlbum(album.id, "REJECTED")}
                    variant="outline"
                    className="border-white/20 bg-transparent text-white hover:bg-white/10"
                  >
                    Rechazar
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void reviewAlbum(album.id, "PUBLISHED")}
                    className="bg-white text-black hover:bg-white/85"
                  >
                    Publicar
                  </Button>
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h4 className="text-lg font-semibold">Contenido por aprobar</h4>
        {loading ? (
          <p className="text-sm text-white/55">Cargando contenido…</p>
        ) : tracks.length === 0 ? (
          <p className="rounded-lg border border-white/10 p-4 text-sm text-white/55">
            No hay lanzamientos pendientes.
          </p>
        ) : (
          tracks.map((track) => {
            const busy = busyAction === `track:${track.id}`;
            return (
              <article
                key={track.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/15 bg-[#101010] p-4"
              >
                <div>
                  <h5 className="font-semibold">{track.title}</h5>
                  <p className="mt-1 text-xs text-white/55">
                    {track.artist} · {track.media_kind} · ID {track.id}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void reviewTrack(track.id, "REJECT")}
                    variant="outline"
                    className="border-white/20 bg-transparent text-white hover:bg-white/10"
                  >
                    Rechazar
                  </Button>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void reviewTrack(track.id, "APPROVE")}
                    className="bg-white text-black hover:bg-white/85"
                  >
                    Publicar
                  </Button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
