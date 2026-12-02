import { useEffect, useState, type FormEvent } from "react";
import { Heart, LoaderCircle, MessageCircle, Send, Trash2 } from "lucide-react";
import {
  createTrackComment,
  deleteTrackComment,
  fetchTrackComments,
  fetchTrackEngagement,
  getCurrentUser,
  likeTrack,
  unlikeTrack,
  type TrackComment,
  type TrackEngagement,
} from "@/lib/auth-api";

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la acción.";
}

export function TrackEngagementControls({ trackId, video = false }: { trackId: number; video?: boolean }) {
  const [engagement, setEngagement] = useState<TrackEngagement | null>(null);
  const [comments, setComments] = useState<TrackComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = getCurrentUser();

  useEffect(() => {
    let active = true;
    fetchTrackEngagement(trackId)
      .then((result) => { if (active) setEngagement(result); })
      .catch((loadError: unknown) => { if (active) setError(errorText(loadError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [trackId]);

  useEffect(() => {
    if (!commentsOpen) return;
    let active = true;
    fetchTrackComments(trackId)
      .then((result) => { if (active) setComments(result); })
      .catch((loadError: unknown) => { if (active) setError(errorText(loadError)); });
    return () => { active = false; };
  }, [commentsOpen, trackId]);

  async function toggleLike() {
    if (!user || !engagement) return;
    setBusy(true);
    setError(null);
    try {
      if (engagement.viewer_liked) {
        await unlikeTrack(trackId);
        setEngagement({ ...engagement, viewer_liked: false, likes: Math.max(0, engagement.likes - 1) });
      } else {
        await likeTrack(trackId);
        setEngagement({ ...engagement, viewer_liked: true, likes: engagement.likes + 1 });
      }
    } catch (actionError) {
      setError(errorText(actionError));
    } finally {
      setBusy(false);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = commentText.trim();
    if (!body || !user) return;
    setBusy(true);
    setError(null);
    try {
      const comment = await createTrackComment(trackId, body);
      setComments((current) => [...current, comment]);
      setEngagement((current) => current ? { ...current, comments: current.comments + 1 } : current);
      setCommentText("");
    } catch (actionError) {
      setError(errorText(actionError));
    } finally {
      setBusy(false);
    }
  }

  async function removeComment(commentId: number) {
    setBusy(true);
    setError(null);
    try {
      await deleteTrackComment(trackId, commentId);
      setComments((current) => current.filter((comment) => comment.id !== commentId));
      setEngagement((current) => current ? { ...current, comments: Math.max(0, current.comments - 1) } : current);
    } catch (actionError) {
      setError(errorText(actionError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 border-t border-white/10 pt-3">
      <div className="flex items-center gap-3 text-[11px] text-white/55">
        <span>{loading ? "…" : `${video ? engagement?.views ?? 0 : engagement?.plays ?? 0} ${video ? "vistas" : "reproducciones"}`}</span>
        <button type="button" disabled={!user || busy || !engagement} onClick={() => void toggleLike()} aria-pressed={engagement?.viewer_liked ?? false} title={!user ? "Inicia sesión para indicar que te gusta" : "Me gusta"} className={`inline-flex items-center gap-1 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${engagement?.viewer_liked ? "text-red-400" : ""}`}>
          <Heart size={13} fill={engagement?.viewer_liked ? "currentColor" : "none"} /> {engagement?.likes ?? 0}
        </button>
        <button type="button" onClick={() => setCommentsOpen((open) => !open)} aria-expanded={commentsOpen} className="inline-flex items-center gap-1 transition hover:text-white">
          <MessageCircle size={13} /> {engagement?.comments ?? 0} comentarios
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-[11px] text-red-400">{error}</p>}
      {commentsOpen && (
        <div className="mt-3 space-y-3 rounded-lg border border-white/10 bg-black/20 p-3">
          <div className="max-h-52 space-y-3 overflow-y-auto">
            {comments.map((comment) => (
              <article key={comment.id} className="flex items-start gap-2 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-white/85">{comment.display_name}<span className="ml-2 font-normal text-white/35">{new Date(comment.created_at).toLocaleDateString()}</span></p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-white/65">{comment.body}</p>
                </div>
                {user && Number(user.id) === comment.user_id && <button type="button" title="Eliminar comentario" disabled={busy} onClick={() => void removeComment(comment.id)} className="text-white/40 hover:text-red-400"><Trash2 size={13} /></button>}
              </article>
            ))}
            {!comments.length && <p className="text-center text-xs text-white/40">Aún no hay comentarios.</p>}
          </div>
          {user ? (
            <form onSubmit={(event) => void submitComment(event)} className="flex items-end gap-2 border-t border-white/10 pt-3">
              <textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} maxLength={2000} rows={2} placeholder="Escribe un comentario…" className="min-h-10 flex-1 resize-y rounded-md border border-white/15 bg-black/30 px-3 py-2 text-xs outline-none focus:border-white/35" />
              <button type="submit" disabled={busy || !commentText.trim()} aria-label="Publicar comentario" className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-black transition hover:bg-red-400 disabled:opacity-40">{busy ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}</button>
            </form>
          ) : <p className="border-t border-white/10 pt-3 text-xs text-white/45">Inicia sesión para comentar.</p>}
        </div>
      )}
    </div>
  );
}
