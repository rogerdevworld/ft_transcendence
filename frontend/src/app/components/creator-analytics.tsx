import { useEffect, useState } from "react";
import { Eye, Heart, MessageCircle, Music2 } from "lucide-react";
import { fetchMyCreatorAnalytics, type CreatorAnalytics } from "@/lib/auth-api";

const series = [
  { key: "views", label: "Vistas", color: "#fb7185" },
  { key: "plays", label: "Reproducciones", color: "#60a5fa" },
  { key: "likes", label: "Me gusta", color: "#fbbf24" },
  { key: "comments", label: "Comentarios", color: "#34d399" },
] as const;

function ActivityChart({ data }: { data: CreatorAnalytics["monthly_activity"] }) {
  const width = 720;
  const height = 220;
  const max = Math.max(1, ...data.flatMap((item) => series.map(({ key }) => item[key])));
  const pointsFor = (key: (typeof series)[number]["key"]) => data.map((item, index) => {
    const x = data.length <= 1 ? width / 2 : (index / (data.length - 1)) * width;
    const y = height - (item[key] / max) * (height - 16) - 8;
    return `${x},${y}`;
  }).join(" ");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4">
        {series.map((item) => <span key={item.key} className="inline-flex items-center gap-2 text-xs text-white/65"><span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span>)}
      </div>
      <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/20 p-3">
        <svg role="img" aria-label="Actividad mensual de vistas, reproducciones, me gusta y comentarios" viewBox={`0 0 ${width} ${height + 32}`} className="h-56 min-w-[560px] w-full">
          {[0, 1, 2, 3].map((line) => <line key={line} x1="0" x2={width} y1={8 + (line * height) / 3} y2={8 + (line * height) / 3} stroke="rgba(255,255,255,.09)" strokeDasharray="4 6" />)}
          {series.map((item) => <polyline key={item.key} fill="none" stroke={item.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={pointsFor(item.key)} />)}
          {data.map((item, index) => <text key={item.month} x={data.length <= 1 ? width / 2 : (index / (data.length - 1)) * width} y={height + 28} fill="rgba(255,255,255,.45)" fontSize="11" textAnchor="middle">{item.month.slice(5)}</text>)}
        </svg>
      </div>
    </div>
  );
}

export function CreatorAnalytics() {
  const [analytics, setAnalytics] = useState<CreatorAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setAnalytics(await fetchMyCreatorAnalytics());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las estadísticas.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  if (loading) return <p className="rounded-xl border border-white/15 bg-[#101010] p-8 text-center text-sm text-white/55">Cargando estadísticas…</p>;
  if (error || !analytics) return <div className="rounded-xl border border-red-400/30 bg-[#101010] p-5 text-sm text-red-200"><p>{error ?? "No hay estadísticas disponibles."}</p><button type="button" onClick={() => void load()} className="mt-3 rounded-md border border-white/20 px-3 py-1.5 text-xs hover:bg-white/10">Reintentar</button></div>;

  const cards = [
    { label: "Vistas de vídeo", value: analytics.total_views, icon: Eye, color: "text-rose-300" },
    { label: "Reproducciones", value: analytics.total_plays, icon: Music2, color: "text-sky-300" },
    { label: "Me gusta", value: analytics.total_likes, icon: Heart, color: "text-amber-300" },
    { label: "Comentarios", value: analytics.total_comments, icon: MessageCircle, color: "text-emerald-300" },
  ];

  return (
    <section className="space-y-5">
      <header className="border-b border-white/15 pb-4">
        <p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.18em] text-white/45">Rendimiento de tu contenido publicado</p>
        <h3 className="mt-1 text-2xl font-semibold tracking-[-0.04em]">Dashboard musical</h3>
        <p className="mt-1 text-sm text-white/55">Métricas agregadas de tus lanzamientos. La gráfica muestra los últimos 12 meses.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, color }) => <article key={label} className="rounded-xl border border-white/15 bg-[#101010] p-4"><div className="flex items-center justify-between gap-3"><span className="text-xs text-white/55">{label}</span><Icon size={16} className={color} /></div><p className="mt-3 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</p></article>)}
      </div>
      <section className="rounded-xl border border-white/15 bg-[#101010] p-4 md:p-5">
        <div className="mb-4"><p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.16em] text-white/45">Tendencia</p><h4 className="mt-1 font-semibold">Actividad mensual</h4></div>
        <ActivityChart data={analytics.monthly_activity} />
      </section>
      <section className="overflow-hidden rounded-xl border border-white/15 bg-[#101010]">
        <div className="border-b border-white/10 p-4"><p className="font-[DM_Mono] text-[10px] uppercase tracking-[0.16em] text-white/45">Por lanzamiento</p><h4 className="mt-1 font-semibold">Rendimiento del contenido</h4></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs text-white/45"><tr className="border-b border-white/10"><th className="px-4 py-3 font-medium">Contenido</th><th className="px-4 py-3 font-medium">Formato</th><th className="px-4 py-3 font-medium">Vistas</th><th className="px-4 py-3 font-medium">Reproducciones</th><th className="px-4 py-3 font-medium">Me gusta</th><th className="px-4 py-3 font-medium">Comentarios</th></tr></thead>
            <tbody>{analytics.tracks.map((track) => <tr key={track.track_id} className="border-b border-white/5 last:border-0"><td className="px-4 py-3 font-medium">{track.title}</td><td className="px-4 py-3 text-white/55">{track.media_kind}</td><td className="px-4 py-3 tabular-nums">{track.views}</td><td className="px-4 py-3 tabular-nums">{track.plays}</td><td className="px-4 py-3 tabular-nums">{track.likes}</td><td className="px-4 py-3 tabular-nums">{track.comments}</td></tr>)}</tbody>
          </table>
          {!analytics.tracks.length && <p className="p-8 text-center text-sm text-white/45">Cuando publiques contenido aprobado, sus estadísticas aparecerán aquí.</p>}
        </div>
      </section>
    </section>
  );
}
