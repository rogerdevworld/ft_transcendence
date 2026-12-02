import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, MapPin, Plus } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  createCreatorEvent,
  fetchMyEvents,
  type CreatorEvent,
} from "@/lib/auth-api";

const EVENT_TYPES = [
  ["CONCERT", "Concierto"],
  ["COMEDY", "Comedia"],
  ["THEATER", "Teatro"],
  ["SCREENING", "Proyección"],
  ["FESTIVAL", "Festival"],
  ["MEET_AND_GREET", "Encuentro"],
  ["OTHER", "Otro"],
];

function localDateTimeToIso(value: string): string {
  return new Date(value).toISOString();
}

export function ArtistEvents() {
  const [events, setEvents] = useState<CreatorEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setEvents(await fetchMyEvents());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar tus eventos.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const start = String(data.get("starts_at") ?? "");
    const end = String(data.get("ends_at") ?? "");
    if (!start || !end || new Date(end) <= new Date(start)) {
      setError("La hora de finalización debe ser posterior al inicio.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createCreatorEvent({
        title: String(data.get("title") ?? ""),
        description: String(data.get("description") ?? ""),
        event_type: String(data.get("event_type") ?? "CONCERT"),
        venue: String(data.get("venue") ?? ""),
        starts_at: localDateTimeToIso(start),
        ends_at: localDateTimeToIso(end),
      });
      form.reset();
      await refresh();
      setNotice(
        created.status === "APPROVED"
          ? "El evento ya está visible en el calendario."
          : "Evento enviado. Aparecerá públicamente cuando sea aprobado.",
      );
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo crear el evento.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form
        onSubmit={submit}
        className="space-y-4 rounded-xl border border-white/15 bg-[#101010] p-5"
      >
        <div>
          <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.2em] text-white/50">
            Calendario de artista
          </p>
          <h3 className="mt-2 text-xl font-semibold">Añadir concierto o evento</h3>
          <p className="mt-1 text-sm text-white/55">
            Los eventos nuevos se revisan antes de aparecer en el calendario público.
          </p>
        </div>
        <label className="block space-y-2 text-sm text-white/80">
          <span>Título</span>
          <Input name="title" maxLength={120} required className="border-white/15 bg-[#1a1a1a] text-white" />
        </label>
        <label className="block space-y-2 text-sm text-white/80">
          <span>Tipo</span>
          <select
            name="event_type"
            className="h-10 w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 text-sm text-white"
          >
            {EVENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block space-y-2 text-sm text-white/80">
          <span>Lugar</span>
          <Input name="venue" maxLength={200} required className="border-white/15 bg-[#1a1a1a] text-white" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-2 text-sm text-white/80">
            <span>Empieza</span>
            <Input name="starts_at" type="datetime-local" required className="border-white/15 bg-[#1a1a1a] text-white" />
          </label>
          <label className="block space-y-2 text-sm text-white/80">
            <span>Termina</span>
            <Input name="ends_at" type="datetime-local" required className="border-white/15 bg-[#1a1a1a] text-white" />
          </label>
        </div>
        <label className="block space-y-2 text-sm text-white/80">
          <span>Descripción</span>
          <textarea
            name="description"
            maxLength={4000}
            rows={3}
            className="w-full rounded-md border border-white/15 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
          />
        </label>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
        <Button type="submit" disabled={saving} className="bg-white text-black hover:bg-white/85">
          <Plus size={16} /> {saving ? "Enviando…" : "Enviar para aprobación"}
        </Button>
      </form>

      <div className="space-y-3">
        <div>
          <h3 className="text-xl font-semibold">Mis eventos</h3>
          <p className="mt-1 text-sm text-white/55">Los pendientes no son visibles para el público.</p>
        </div>
        {loading ? (
          <p className="rounded-xl border border-white/15 p-5 text-sm text-white/55">Cargando eventos…</p>
        ) : events.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/20 p-8 text-center text-sm text-white/55">
            Todavía no has añadido eventos.
          </p>
        ) : events.map((item) => (
          <article key={item.id} className="rounded-xl border border-white/15 bg-[#101010] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="font-medium">{item.title}</h4>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-white/55">
                  <MapPin size={13} /> {item.venue}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-white/55">
                  <CalendarDays size={13} /> {new Date(item.starts_at).toLocaleString()}
                </p>
              </div>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] uppercase tracking-wide ${
                item.status === "APPROVED"
                  ? "border-emerald-400/30 text-emerald-300"
                  : item.status === "REJECTED"
                    ? "border-red-400/30 text-red-300"
                    : "border-sky-400/30 text-sky-300"
              }`}>
                {item.status}
              </span>
            </div>
            {item.moderation_note && <p className="mt-3 text-sm text-white/55">{item.moderation_note}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
