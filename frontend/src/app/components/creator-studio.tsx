import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Disc3, ImagePlus, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  createAlbum,
  deleteAlbum,
  fetchAlbums,
  fetchStudioReleases,
  uploadCreatorMedia,
  uploadProfileImage,
  updateAlbum,
  type AuthUser,
  type StudioAlbum,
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

export type StudioView = "upload" | "albums";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

function statusLabel(status: StudioRelease["status"]): string {
  switch (status) {
    case "UNDER_REVIEW":
      return "PENDIENTE DE REVISIÓN";
    case "PUBLISHED":
      return "PUBLICADO";
    case "REJECTED":
      return "RECHAZADO";
    default:
      return status;
  }
}

function validImageFiles(files: File[]): boolean {
  return files.every((file) => file.size <= MAX_IMAGE_BYTES);
}

export function CreatorStudio({
  user,
  initialView = "upload",
}: {
  user: AuthUser;
  initialView?: StudioView;
}) {
  const [releases, setReleases] = useState<StudioRelease[]>([]);
  const [albums, setAlbums] = useState<StudioAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [releasesError, setReleasesError] = useState<string | null>(null);
  const [albumsError, setAlbumsError] = useState<string | null>(null);
  const [albumError, setAlbumError] = useState<string | null>(null);
  const [albumNotice, setAlbumNotice] = useState<string | null>(null);
  const [savingAlbum, setSavingAlbum] = useState(false);

  const [mediaTitle, setMediaTitle] = useState("");
  const [mediaArtist, setMediaArtist] = useState(user.display_name ?? "");
  const [mediaKind, setMediaKind] = useState<StudioRelease["media_kind"]>("AUDIO");
  const [isPpv, setIsPpv] = useState(false);
  const [ppvPrice, setPpvPrice] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaImageFiles, setMediaImageFiles] = useState<File[]>([]);
  const [mediaAlbumId, setMediaAlbumId] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const [editingAlbumId, setEditingAlbumId] = useState<number | null>(null);
  const [albumTitle, setAlbumTitle] = useState("");
  const [albumArtist, setAlbumArtist] = useState(user.display_name ?? "");
  const [albumImageFiles, setAlbumImageFiles] = useState<File[]>([]);
  const [albumTrackIds, setAlbumTrackIds] = useState<number[]>([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const isAdmin = user.role?.toUpperCase() === "ADMIN";
  const ownerId = Number(user.id);

  const availableTracks = useMemo(
    () =>
      releases.filter(
        (release) =>
          release.album_id === null ||
          release.album_id === editingAlbumId,
      ),
    [editingAlbumId, releases],
  );

  const reloadStudio = useCallback(async () => {
    setLoading(true);
    setReleasesError(null);
    setAlbumsError(null);
    const [releasesResult, albumsResult] = await Promise.allSettled([
      fetchStudioReleases(),
      fetchAlbums(),
    ]);

    if (releasesResult.status === "fulfilled") {
      setReleases(releasesResult.value);
    } else {
      setReleasesError(errorMessage(releasesResult.reason));
    }

    if (albumsResult.status === "fulfilled") {
      setAlbums(
        albumsResult.value.filter(
          (album) => isAdmin || album.owner_id === ownerId,
        ),
      );
    } else {
      setAlbumsError(errorMessage(albumsResult.reason));
    }
    setLoading(false);
  }, [isAdmin, ownerId]);

  useEffect(() => {
    void reloadStudio();
  }, [reloadStudio]);

  function resetAlbumForm() {
    setEditingAlbumId(null);
    setAlbumTitle("");
    setAlbumArtist(user.display_name ?? "");
    setAlbumImageFiles([]);
    setAlbumTrackIds([]);
    setAlbumError(null);
    setAlbumNotice(null);
    setDeleteConfirmId(null);
  }

  function editAlbum(album: StudioAlbum) {
    setEditingAlbumId(album.id);
    setAlbumTitle(album.title);
    setAlbumArtist(album.artist);
    setAlbumImageFiles([]);
    setAlbumTrackIds(album.tracks.map((track) => track.id));
    setAlbumError(null);
    setAlbumNotice(null);
    setDeleteConfirmId(null);
  }

  async function uploadImages(files: File[]) {
    const uploaded = await Promise.all(files.map((file) => uploadProfileImage(file)));
    return uploaded.map(({ image }) => image);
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
    if (isPpv && (!Number.isFinite(Number(ppvPrice)) || Number(ppvPrice) <= 0)) {
      setMediaError("Indica un precio PPV mayor que cero.");
      return;
    }
    if (!validImageFiles(mediaImageFiles)) {
      setMediaError("Cada imagen debe pesar 10 MB como máximo.");
      return;
    }

    setUploadingMedia(true);
    setMediaError(null);
    setMediaNotice(null);
    try {
      const images = await uploadImages(mediaImageFiles);
      const result = await uploadCreatorMedia({
        file: mediaFile,
        title: mediaTitle.trim(),
        artist: mediaArtist.trim(),
        mediaKind,
        isPpv,
        ...(isPpv ? { priceCents: Math.round(Number(ppvPrice) * 100) } : {}),
        ...(mediaAlbumId ? { albumId: Number(mediaAlbumId) } : {}),
        ...(images.length ? { images } : {}),
      });
      setMediaNotice(`"${result.title}" se ha subido y está pendiente de aprobación.`);
      setMediaTitle("");
      setMediaFile(null);
      setMediaImageFiles([]);
      setIsPpv(false);
      setPpvPrice("");
      await reloadStudio();
    } catch (error) {
      setMediaError(errorMessage(error));
    } finally {
      setUploadingMedia(false);
    }
  }

  async function submitAlbum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!albumTitle.trim() || !albumArtist.trim()) {
      setAlbumError("El título y el artista son obligatorios.");
      return;
    }
    if (!validImageFiles(albumImageFiles)) {
      setAlbumError("Cada imagen debe pesar 10 MB como máximo.");
      return;
    }

    setSavingAlbum(true);
    setAlbumError(null);
    setAlbumNotice(null);
    try {
      const images = await uploadImages(albumImageFiles);
      const notice = editingAlbumId !== null
        ? "El álbum se ha actualizado."
        : "El álbum se ha creado.";
      if (editingAlbumId !== null) {
        const existing = albums.find((album) => album.id === editingAlbumId);
        if (!existing) throw new Error("No se encontró el álbum que quieres editar.");
        const previousTrackIds = existing.tracks.map((track) => track.id);
        await updateAlbum(editingAlbumId, {
          title: albumTitle.trim(),
          artist: albumArtist.trim(),
          ...(images.length ? { images } : {}),
          add_track_ids: albumTrackIds.filter((id) => !previousTrackIds.includes(id)),
          remove_track_ids: previousTrackIds.filter((id) => !albumTrackIds.includes(id)),
        });
      } else {
        await createAlbum({
          title: albumTitle.trim(),
          artist: albumArtist.trim(),
          images,
          track_ids: albumTrackIds,
        });
      }
      resetAlbumForm();
      setAlbumNotice(notice);
      await reloadStudio();
    } catch (error) {
      setAlbumError(errorMessage(error));
    } finally {
      setSavingAlbum(false);
    }
  }

  async function removeAlbum(albumId: number) {
    setAlbumError(null);
    try {
      await deleteAlbum(albumId);
      setAlbums((current) => current.filter((album) => album.id !== albumId));
      setDeleteConfirmId(null);
      if (mediaAlbumId === String(albumId)) setMediaAlbumId("");
      if (editingAlbumId === albumId) resetAlbumForm();
    } catch (error) {
      setAlbumError(errorMessage(error));
    }
  }

  function toggleTrack(trackId: number, checked: boolean) {
    setAlbumTrackIds((current) =>
      checked
        ? [...new Set([...current, trackId])]
        : current.filter((id) => id !== trackId),
    );
  }

  return (
    <section className="space-y-5">
      <div>
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
          Creator studio
        </p>
        <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
          {initialView === "albums" ? "Gestionar álbumes" : "Crear contenido"}
        </h3>
        <p className="mt-1 text-sm text-white/60">
          {initialView === "albums"
            ? "Organiza tus lanzamientos y portadas en álbumes."
            : "Crea y publica audio, vídeo, podcasts o audiolibros desde tu cuenta. Organízalos en álbumes."}
        </p>
      </div>

      {initialView === "upload" ? (
        <div className="space-y-5">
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
              <Label htmlFor="media-album" className="text-white/80">
                Añadir al álbum
              </Label>
              <select
                id="media-album"
                value={mediaAlbumId}
                onChange={(event) => setMediaAlbumId(event.currentTarget.value)}
                className="h-9 w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white"
              >
                <option value="">Sin álbum</option>
                {albums.map((album) => (
                  <option key={album.id} value={album.id}>
                    {album.title}
                  </option>
                ))}
              </select>
              {albumsError && <p role="alert" className="text-xs text-red-300">{albumsError}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="media-file" className="text-white/80">
                Archivo de audio o vídeo (máximo 500 MB)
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
                  if (file?.type.startsWith("video/")) setMediaKind("VIDEO");
                  else if (file && mediaKind === "VIDEO") setMediaKind("AUDIO");
                }}
              />
              {mediaFile && <p className="truncate text-xs text-white/55">{mediaFile.name}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="media-images" className="text-white/80">
                Imágenes de la pista (máximo 10 MB cada una)
              </Label>
              <Input
                id="media-images"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="border-white/15 bg-[#1a1a1a] text-white file:text-white"
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  setMediaImageFiles(files);
                  setMediaError(validImageFiles(files) ? null : "Cada imagen debe pesar 10 MB como máximo.");
                }}
              />
              {mediaImageFiles.length > 0 && (
                <p className="text-xs text-white/55">{mediaImageFiles.length} imagen(es) seleccionada(s)</p>
              )}
            </div>
            <div className="space-y-3 rounded-lg border border-white/10 bg-white/[0.03] p-4">
              <label className="flex items-center gap-3 text-sm text-white/85">
                <input type="checkbox" checked={isPpv} onChange={(event) => setIsPpv(event.target.checked)} className="size-4 accent-red-500" />
                Contenido PPV (pago por visión)
              </label>
              {isPpv && (
                <div className="space-y-2">
                  <Label htmlFor="media-ppv-price" className="text-white/75">Precio en EUR</Label>
                  <Input id="media-ppv-price" type="number" min="0.01" step="0.01" required value={ppvPrice} onChange={(event) => setPpvPrice(event.target.value)} placeholder="2.99" className="border-white/15 bg-[#1a1a1a] text-white" />
                  <p className="text-xs text-white/45">Se guarda como precio en céntimos. La plataforma aún no incluye cobro ni compra automática.</p>
                </div>
              )}
            </div>
            {mediaError && (
              <p role="alert" className="text-sm text-red-300 md:col-span-2">{mediaError}</p>
            )}
            {mediaNotice && (
              <p role="status" className="text-sm text-emerald-300 md:col-span-2">{mediaNotice}</p>
            )}
            <div className="md:col-span-2">
              <Button
                type="submit"
                disabled={
                  uploadingMedia ||
                  Boolean(mediaFile && mediaFile.size > MAX_MEDIA_BYTES) ||
                  !validImageFiles(mediaImageFiles)
                }
                className="bg-white text-black hover:bg-white/85"
              >
                <Upload size={16} />
                {uploadingMedia ? "Subiendo…" : "Subir contenido"}
              </Button>
            </div>
          </form>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold">Mis lanzamientos</h4>
              {loading && <span className="text-xs text-white/55">Actualizando…</span>}
            </div>
            {releasesError && <p role="alert" className="mb-3 text-sm text-red-300">{releasesError}</p>}
            {!loading && releases.length === 0 && !releasesError ? (
              <p className="rounded-lg border border-dashed border-white/20 p-5 text-sm text-white/55">
                Todavía no has subido ningún archivo.
              </p>
            ) : (
              releases.length > 0 && (
                <ul className="divide-y divide-white/10 rounded-lg border border-white/15 bg-[#101010]">
                  {releases.map((release) => (
                    <li key={release.id} className="flex items-center justify-between gap-4 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        {release.images[0]?.url ? (
                          <img
                            src={release.images[0].url}
                            alt=""
                            className="size-10 rounded object-cover"
                          />
                        ) : (
                          <Disc3 className="shrink-0 text-white/55" size={18} />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{release.title}</p>
                          <p className="truncate text-xs text-white/55">
                            {release.artist} · {release.media_kind}
                            {release.is_ppv && ` · PPV €${((release.price_cents ?? 0) / 100).toFixed(2)}`}
                            {release.album_id !== null &&
                              ` · ${albums.find((album) => album.id === release.album_id)?.title ?? "Álbum"}`}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 font-[DM_Mono] text-[10px] uppercase text-white/70">
                        {statusLabel(release.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(300px,0.9fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold">Mis álbumes</h4>
              <Button
                type="button"
                onClick={resetAlbumForm}
                className="bg-white text-black hover:bg-white/85"
              >
                <Plus size={15} />
                Crear álbum
              </Button>
            </div>
            {albumError && !editingAlbumId && (
              <p role="alert" className="text-sm text-red-300">{albumError}</p>
            )}
            {albumsError && <p role="alert" className="text-sm text-red-300">{albumsError}</p>}
            {loading ? (
              <p className="rounded-lg border border-white/15 bg-[#101010] p-5 text-sm text-white/55">
                Cargando álbumes…
              </p>
            ) : albums.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/20 p-5 text-sm text-white/55">
                Todavía no tienes álbumes. Crea uno para organizar tus pistas.
              </p>
            ) : (
              albums.map((album) => (
                <article
                  key={album.id}
                  className="flex items-center gap-4 rounded-xl border border-white/15 bg-[#101010] p-4"
                >
                  {album.images[0]?.url ? (
                    <img
                      src={album.images[0].url}
                      alt=""
                      className="size-16 shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="grid size-16 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5">
                      <Disc3 className="text-white/50" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{album.title}</p>
                    <p className="truncate text-xs text-white/55">
                      {album.artist} · {album.tracks_count} pista(s) · {statusLabel(album.status)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => editAlbum(album)}
                    aria-label={`Editar ${album.title}`}
                    className="border-white/20 text-white"
                  >
                    <Pencil size={15} />
                  </Button>
                  {deleteConfirmId === album.id ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => void removeAlbum(album.id)}
                      >
                        Confirmar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setDeleteConfirmId(null)}
                        className="border-white/20 text-white"
                      >
                        Cancelar
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setDeleteConfirmId(album.id)}
                      aria-label={`Eliminar ${album.title}`}
                      className="border-white/20 text-white"
                    >
                      <Trash2 size={15} />
                    </Button>
                  )}
                </article>
              ))
            )}
          </section>

          <form
            onSubmit={submitAlbum}
            className="space-y-4 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-semibold">
                  {editingAlbumId ? "Editar álbum" : "Nuevo álbum"}
                </h4>
                <p className="mt-1 text-xs text-white/55">
                  Añade portada y organiza las pistas de audio o vídeo.
                </p>
              </div>
              {editingAlbumId !== null && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetAlbumForm}
                  className="text-white/70 hover:bg-white/10"
                >
                  Cancelar edición
                </Button>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="album-title" className="text-white/80">Título del álbum</Label>
              <Input
                id="album-title"
                value={albumTitle}
                onChange={(event) => setAlbumTitle(event.target.value)}
                maxLength={150}
                required
                className="border-white/15 bg-[#1a1a1a] text-white"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="album-artist" className="text-white/80">Artista</Label>
              <Input
                id="album-artist"
                value={albumArtist}
                onChange={(event) => setAlbumArtist(event.target.value)}
                maxLength={150}
                required
                className="border-white/15 bg-[#1a1a1a] text-white"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="album-images" className="text-white/80">
                Imágenes de portada (JPEG, PNG o WebP; máximo 10 MB cada una)
              </Label>
              <Input
                id="album-images"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="border-white/15 bg-[#1a1a1a] text-white file:text-white"
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  setAlbumImageFiles(files);
                  setAlbumError(validImageFiles(files) ? null : "Cada imagen debe pesar 10 MB como máximo.");
                }}
              />
              {albumImageFiles.length > 0 && (
                <p className="text-xs text-white/55">{albumImageFiles.length} imagen(es) seleccionada(s)</p>
              )}
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm text-white/80">Pistas del álbum</legend>
              {availableTracks.length === 0 ? (
                <p className="rounded-md border border-dashed border-white/15 p-3 text-xs text-white/50">
                  No hay pistas sin álbum para añadir todavía.
                </p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-white/10 p-3">
                  {availableTracks.map((track) => (
                    <label key={track.id} className="flex items-center gap-3 text-sm text-white/75">
                      <input
                        type="checkbox"
                        checked={albumTrackIds.includes(track.id)}
                        onChange={(event) => toggleTrack(track.id, event.currentTarget.checked)}
                        className="accent-white"
                      />
                      <span className="min-w-0 truncate">
                        {track.title} · {track.artist} · {track.media_kind}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            {albumError && <p role="alert" className="text-sm text-red-300">{albumError}</p>}
            {albumNotice && <p role="status" className="text-sm text-emerald-300">{albumNotice}</p>}
            <Button
              type="submit"
              disabled={savingAlbum || !validImageFiles(albumImageFiles)}
              className="bg-white text-black hover:bg-white/85"
            >
              <ImagePlus size={15} />
              {savingAlbum ? "Guardando…" : editingAlbumId ? "Guardar cambios" : "Crear álbum"}
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
