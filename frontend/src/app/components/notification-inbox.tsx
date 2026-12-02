import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCheck, Circle } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import {
  fetchMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from "@/lib/auth-api";

function colorFor(kind: string): string {
  if (kind === "APPROVAL_REQUIRED" || kind === "APPROVAL_REJECTED") return "text-red-400";
  if (kind === "APPROVAL_RESULT") return "text-emerald-400";
  return "text-sky-400";
}

export function NotificationInbox({ onClose }: { onClose: () => void }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setNotifications(await fetchMyNotifications());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las notificaciones.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function markRead(id: number) {
    try {
      await markNotificationRead(id);
      setNotifications((items) => items.map((item) =>
        item.id === id ? { ...item, read_at: new Date().toISOString() } : item,
      ));
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "No se pudo actualizar la notificación.");
    }
  }

  async function markAllRead() {
    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
      window.dispatchEvent(new Event("notifications-updated"));
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "No se pudieron actualizar las notificaciones.");
    }
  }

  const unread = notifications.filter((item) => !item.read_at).length;

  return (
    <section className="mx-auto w-full max-w-3xl text-[#f5f5f2]">
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-white/15 pb-5">
        <div>
          <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
            Cuenta / Actividad
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.05em]">Notificaciones</h2>
          <p className="mt-1 text-sm text-white/60">Aprobaciones, mensajes y novedades de tu cuenta.</p>
        </div>
        <Button type="button" variant="ghost" onClick={onClose} className="text-white/75 hover:bg-white/10">
          <ArrowLeft size={16} /> Volver
        </Button>
      </header>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-white/60">{unread} sin leer</p>
        {unread > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={() => void markAllRead()}>
            <CheckCheck size={15} /> Marcar todas como leídas
          </Button>
        )}
      </div>
      {error && <p role="alert" className="mb-3 rounded-lg border border-red-400/25 p-3 text-sm text-red-200">{error}</p>}
      {loading ? (
        <p className="rounded-xl border border-white/15 p-8 text-center text-sm text-white/55">Cargando notificaciones…</p>
      ) : notifications.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/20 p-10 text-center text-sm text-white/55">
          No tienes notificaciones.
        </p>
      ) : (
        <div className="grid gap-2">
          {notifications.map((item) => (
            <article key={item.id} className={`rounded-xl border border-white/15 bg-[#101010] p-4 ${item.read_at ? "opacity-65" : ""}`}>
              <div className="flex items-start gap-3">
                <Circle size={10} className={`mt-1.5 shrink-0 fill-current ${colorFor(item.kind)}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="font-medium">{item.title}</h3>
                    <time className="text-xs text-white/45">{new Date(item.created_at).toLocaleString()}</time>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-white/65">{item.body}</p>
                  {!item.read_at && (
                    <button
                      type="button"
                      onClick={() => void markRead(item.id)}
                      className="mt-3 text-xs font-medium text-sky-300 hover:text-sky-200"
                    >
                      Marcar como leída
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
