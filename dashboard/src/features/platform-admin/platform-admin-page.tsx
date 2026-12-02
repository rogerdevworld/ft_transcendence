'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart';
import { Input } from '@/components/ui/input';
import { jsonBody, musicRequest } from '@/lib/music-api';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis
} from 'recharts';

export type PlatformSection =
  | 'overview'
  | 'users'
  | 'artists'
  | 'music'
  | 'podcasts'
  | 'videos'
  | 'audiobooks'
  | 'live';

type UserRole = 'LISTENER' | 'ARTIST' | 'CREATOR' | 'ADMIN';

type AdminUser = {
  id: number;
  email: string;
  display_name: string;
  role: UserRole;
  artist_application_status: string;
  creator_type: string;
};

type ArtistApplication = {
  id: number;
  display_name: string;
  email: string;
  creator_type: string;
  message: string | null;
  created_at: string;
};

type AdminTrack = {
  id: number;
  title: string;
  artist: string;
  status: string;
  media_kind: string;
  duration_secs: number;
};

type MusicRoom = {
  id: number;
  owner_id: number;
  title: string;
  visibility: string;
  vote_license: string;
};

type Analytics = {
  total_users: number;
  total_artists: number;
  total_tracks: number;
  total_music_tracks: number;
  total_videos: number;
  total_podcasts: number;
  total_audiobooks: number;
  total_rooms: number;
  live_users_now: number;
  live_rooms_now: number;
  live_rooms: { id: number; title: string; users_now: number }[];
  total_plays: number;
  total_views: number;
  external_api_calls: number;
  monthly_activity: {
    month: string;
    new_users: number;
    new_artists: number;
    music_content: number;
    video_content: number;
    podcast_content: number;
    audiobook_content: number;
    plays: number;
    views: number;
    live_joins: number;
    external_api_calls: number;
    new_tickets: number;
  }[];
  top_tracks: { track_id: number; title: string; artist: string; plays: number }[];
  top_artists: { artist: string; plays: number }[];
  top_listeners: { user_id: number; display_name: string; plays: number }[];
  external_api_usage: { provider: string; action: string; calls: number }[];
};

const EMPTY_ANALYTICS: Analytics = {
  total_users: 0,
  total_artists: 0,
  total_tracks: 0,
  total_music_tracks: 0,
  total_videos: 0,
  total_podcasts: 0,
  total_audiobooks: 0,
  total_rooms: 0,
  live_users_now: 0,
  live_rooms_now: 0,
  live_rooms: [],
  total_plays: 0,
  total_views: 0,
  external_api_calls: 0,
  monthly_activity: [],
  top_tracks: [],
  top_artists: [],
  top_listeners: [],
  external_api_usage: []
};

const ACTIVITY_CHART_CONFIG = {
  plays: { label: 'Escuchas', color: 'var(--chart-1)' },
  views: { label: 'Visualizaciones', color: 'var(--chart-2)' },
  live_joins: { label: 'Entradas a salas live', color: 'var(--chart-3)' },
  external_api_calls: { label: 'APIs externas', color: 'var(--chart-4)' }
} satisfies ChartConfig;

const SUPPORT_CHART_CONFIG = {
  new_tickets: { label: 'Tickets creados', color: 'var(--chart-5)' }
} satisfies ChartConfig;

const INTERACTION_CHART_CONFIG = {
  plays: { label: 'Escuchas', color: 'var(--chart-1)' },
  views: { label: 'Visualizaciones', color: 'var(--chart-2)' },
  live_joins: { label: 'Entradas Live', color: 'var(--chart-3)' }
} satisfies ChartConfig;

const FORMAT_CHART_CONFIG = {
  music: { label: 'Música', color: 'var(--chart-1)' },
  podcasts: { label: 'Podcasts', color: 'var(--chart-2)' },
  videos: { label: 'Vídeos', color: 'var(--chart-3)' },
  audiobooks: { label: 'Audiolibros', color: 'var(--chart-4)' }
} satisfies ChartConfig;

function percentageChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 100);
}

function OverviewMetric({
  label,
  value,
  change,
  note
}: {
  label: string;
  value: number;
  change: number;
  note: string;
}) {
  const positive = change >= 0;
  return (
    <Card className='gap-0 overflow-hidden'>
      <CardHeader className='pb-3'>
        <div className='flex items-center justify-between gap-2'>
          <CardDescription>{label}</CardDescription>
          <Badge variant={positive ? 'secondary' : 'destructive'}>
            {positive ? '+' : ''}{change}%
          </Badge>
        </div>
        <CardTitle className='text-3xl tabular-nums'>{value.toLocaleString('es-ES')}</CardTitle>
      </CardHeader>
      <CardContent className='border-t pt-3'>
        <p className='text-sm font-medium'>{note}</p>
        <p className='text-muted-foreground mt-1 text-xs'>Comparado con el mes anterior</p>
      </CardContent>
    </Card>
  );
}

const SECTION_DETAILS: Record<PlatformSection, { title: string; description: string }> = {
  overview: {
    title: 'Resumen general',
    description: 'Analítica global de usuarios, música, podcasts, vídeos y actividad en directo.'
  },
  users: {
    title: 'Usuarios',
    description: 'Cuentas registradas y gestión de acceso a la plataforma.'
  },
  artists: {
    title: 'Artistas y creadores',
    description: 'Perfiles aprobados y solicitudes pendientes de revisión.'
  },
  music: {
    title: 'Música',
    description: 'Canciones, artistas y escuchas de audio musical.'
  },
  podcasts: {
    title: 'Podcasts',
    description: 'Episodios de podcast y sus creadores.'
  },
  videos: {
    title: 'Vídeos',
    description: 'Vídeos publicados y contenido pendiente de aprobación.'
  },
  audiobooks: {
    title: 'Audiolibros',
    description: 'Audiolibros y sus creadores.'
  },
  live: {
    title: 'Live',
    description: 'Salas y usuarios conectados ahora mismo.'
  }
};

const MEDIA_KIND: Partial<Record<PlatformSection, string>> = {
  music: 'AUDIO',
  podcasts: 'PODCAST',
  videos: 'VIDEO',
  audiobooks: 'AUDIOBOOK'
};

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <Card className='xl:col-span-8'>
      <CardHeader className='pb-2'>
        <CardDescription>{label}</CardDescription>
        <CardTitle className='text-3xl tabular-nums'>{value.toLocaleString('es-ES')}</CardTitle>
      </CardHeader>
    </Card>
  );
}

function Field({
  label,
  ...props
}: React.ComponentProps<typeof Input> & { label: string }) {
  return (
    <label className='grid gap-1.5 text-sm'>
      <span className='text-muted-foreground'>{label}</span>
      <Input {...props} />
    </label>
  );
}

export default function PlatformAdminPage({ section }: { section: PlatformSection }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [applications, setApplications] = useState<ArtistApplication[]>([]);
  const [tracks, setTracks] = useState<AdminTrack[]>([]);
  const [rooms, setRooms] = useState<MusicRoom[]>([]);
  const [analytics, setAnalytics] = useState<Analytics>(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [roomTitle, setRoomTitle] = useState('');
  const [spotifyId, setSpotifyId] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextAnalytics, nextUsers, nextTracks, nextRooms, nextApplications] = await Promise.all([
        musicRequest<Analytics>('/api/admin/analytics'),
        musicRequest<AdminUser[]>('/api/admin/users'),
        musicRequest<AdminTrack[]>('/api/admin/tracks'),
        musicRequest<MusicRoom[]>('/api/admin/rooms'),
        musicRequest<ArtistApplication[]>('/api/admin/artist-applications')
      ]);
      setAnalytics(nextAnalytics);
      setUsers(nextUsers);
      setTracks(nextTracks);
      setRooms(nextRooms);
      setApplications(nextApplications);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron cargar los datos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submitAction(action: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'La operación no se completó');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await submitAction(
      () =>
        musicRequest('/api/admin/users', {
          method: 'POST',
          body: jsonBody({
            display_name: userName,
            email: userEmail,
            password: userPassword,
            role: 'LISTENER'
          })
        }),
      'Usuario creado'
    );
    if (created) {
      setUserName('');
      setUserEmail('');
      setUserPassword('');
    }
  }

  async function createTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const mediaKind = MEDIA_KIND[section];
    if (!mediaKind) return;
    const created = await submitAction(
      () =>
        musicRequest('/api/tracks', {
          method: 'POST',
          body: jsonBody({
            title: trackTitle,
            artist: trackArtist,
            media_kind: mediaKind,
            status: 'UNDER_REVIEW',
            duration_secs: 0
          })
        }),
      'Contenido añadido a revisión'
    );
    if (created) {
      setTrackTitle('');
      setTrackArtist('');
    }
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await submitAction(
      () =>
        musicRequest('/api/rooms', {
          method: 'POST',
          body: jsonBody({ title: roomTitle, visibility: 'PUBLIC', vote_license: 'EVERYONE' })
        }),
      'Sala creada'
    );
    if (created) setRoomTitle('');
  }

  async function importSpotifyTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const imported = await submitAction(
      () =>
        musicRequest('/api/spotify/tracks/import', {
          method: 'POST',
          body: jsonBody({ external_id: spotifyId.trim(), album_id: null, index_in_rag: false })
        }),
      'Pista importada desde Spotify'
    );
    if (imported) setSpotifyId('');
  }

  const mediaKind = MEDIA_KIND[section];
  const sectionTracks = useMemo(
    () => tracks.filter((track) => track.media_kind.toUpperCase() === mediaKind),
    [mediaKind, tracks]
  );
  const creators = useMemo(
    () => [...new Set(sectionTracks.map((track) => track.artist.trim()).filter(Boolean))].sort(),
    [sectionTracks]
  );
  const details = SECTION_DETAILS[section];
  const currentMonth = analytics.monthly_activity[analytics.monthly_activity.length - 1];
  const previousMonth = analytics.monthly_activity[analytics.monthly_activity.length - 2];
  const monthlyInteractions = (item: Analytics['monthly_activity'][number] | undefined) =>
    (item?.plays ?? 0) + (item?.views ?? 0);
  const formatDistribution = [
    { key: 'music', name: 'Música', value: analytics.total_music_tracks },
    { key: 'podcasts', name: 'Podcasts', value: analytics.total_podcasts },
    { key: 'videos', name: 'Vídeos', value: analytics.total_videos },
    { key: 'audiobooks', name: 'Audiolibros', value: analytics.total_audiobooks }
  ];

  return (
    <PageContainer pageTitle={details.title} pageDescription={details.description}>
      <div className='grid gap-6'>
        <div className='flex justify-end'>
          <Button type='button' variant='outline' onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Actualizando…' : 'Actualizar datos'}
          </Button>
        </div>

        {section === 'overview' && (
          <>
            <header>
              <p className='text-muted-foreground text-sm'>Hola, administrador 👋</p>
              <h2 className='mt-1 text-2xl font-semibold tracking-tight'>Resumen de la plataforma</h2>
            </header>
            <section className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4' aria-label='Analítica global'>
              <OverviewMetric
                label='Usuarios totales'
                value={analytics.total_users}
                change={percentageChange(currentMonth?.new_users ?? 0, previousMonth?.new_users ?? 0)}
                note={`${currentMonth?.new_users ?? 0} usuarios nuevos este mes`}
              />
              <OverviewMetric
                label='Artistas aprobados'
                value={analytics.total_artists}
                change={percentageChange(currentMonth?.new_artists ?? 0, previousMonth?.new_artists ?? 0)}
                note={`${currentMonth?.new_artists ?? 0} incorporados este mes`}
              />
              <OverviewMetric
                label='Personas en Live ahora'
                value={analytics.live_users_now}
                change={percentageChange(currentMonth?.live_joins ?? 0, previousMonth?.live_joins ?? 0)}
                note={`${analytics.live_rooms_now} salas activas`}
              />
              <OverviewMetric
                label='Escuchas y visualizaciones'
                value={analytics.total_plays + analytics.total_views}
                change={percentageChange(monthlyInteractions(currentMonth), monthlyInteractions(previousMonth))}
                note={`${analytics.external_api_calls} llamadas a APIs externas`}
              />
            </section>

            <div className='grid gap-4 xl:grid-cols-12'>
              <Card className='xl:col-span-8'>
                <CardHeader>
                  <CardTitle>Actividad de la plataforma</CardTitle>
                  <CardDescription>Escuchas y visualizaciones durante los últimos 12 meses.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={ACTIVITY_CHART_CONFIG} className='h-[330px] w-full'>
                    <AreaChart accessibilityLayer data={analytics.monthly_activity} margin={{ left: 8, right: 8 }}>
                      <defs>
                        <pattern id='area-dots' width='8' height='8' patternUnits='userSpaceOnUse'>
                          <circle cx='2' cy='2' r='1' fill='var(--color-plays)' fillOpacity='0.5' />
                        </pattern>
                      </defs>
                      <CartesianGrid vertical={false} strokeDasharray='2 5' />
                      <XAxis dataKey='month' tickLine={false} axisLine={false} tickFormatter={(value: string) => value.slice(5)} />
                      <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Area dataKey='plays' type='monotone' stroke='var(--color-plays)' strokeDasharray='3 4' fill='url(#area-dots)' fillOpacity={0.2} />
                      <Area dataKey='views' type='monotone' stroke='var(--color-views)' strokeDasharray='3 4' fill='var(--color-views)' fillOpacity={0.08} />
                    </AreaChart>
                  </ChartContainer>
                </CardContent>
              </Card>
              <Card className='xl:col-span-4'>
                <CardHeader>
                  <CardTitle>Contenido publicado</CardTitle>
                  <CardDescription>Distribución por formato.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={FORMAT_CHART_CONFIG} className='h-[330px] w-full'>
                    <PieChart>
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Pie data={formatDistribution} dataKey='value' nameKey='key' innerRadius={56} outerRadius={100} paddingAngle={3}>
                        {formatDistribution.map((item) => (
                          <Cell key={item.key} fill={`var(--color-${item.key})`} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ChartContainer>
                </CardContent>
              </Card>
            </div>

            <div className='grid gap-4 xl:grid-cols-2'>
              <Card>
                <CardHeader>
                  <CardTitle>Consumo mensual</CardTitle>
                  <CardDescription>Escuchas, visualizaciones y actividad Live.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={INTERACTION_CHART_CONFIG} className='h-64 w-full'>
                    <BarChart accessibilityLayer data={analytics.monthly_activity}>
                      <CartesianGrid vertical={false} strokeDasharray='3 3' />
                      <XAxis dataKey='month' tickLine={false} axisLine={false} tickFormatter={(value: string) => value.slice(5)} />
                      <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey='plays' fill='var(--color-plays)' radius={3} />
                      <Bar dataKey='views' fill='var(--color-views)' radius={3} />
                      <Bar dataKey='live_joins' fill='var(--color-live_joins)' radius={3} />
                    </BarChart>
                  </ChartContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Personas en directo</CardTitle>
                  <CardDescription>Usuarios autenticados conectados a salas mediante WebSocket.</CardDescription>
                </CardHeader>
                <CardContent className='grid gap-2'>
                  {analytics.live_rooms.map((room) => (
                    <div key={room.id} className='flex items-center justify-between border-b pb-2 last:border-0'>
                      <span>{room.title}</span>
                      <Badge variant='secondary'>{room.users_now} conectados</Badge>
                    </div>
                  ))}
                  {!analytics.live_rooms.length && (
                    <p className='text-muted-foreground text-sm'>No hay usuarios conectados a salas ahora.</p>
                  )}
                  <Link href='/live' className='text-primary mt-2 text-sm underline underline-offset-4'>
                    Gestionar Live
                  </Link>
                </CardContent>
              </Card>
            </div>

            <div className='grid gap-4 xl:grid-cols-2'>
              <Card>
                <CardHeader>
                  <CardTitle>Solicitudes de soporte</CardTitle>
                  <CardDescription>Tickets creados durante el último año.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ChartContainer config={SUPPORT_CHART_CONFIG} className='h-64 w-full'>
                    <LineChart accessibilityLayer data={analytics.monthly_activity}>
                      <CartesianGrid vertical={false} strokeDasharray='3 3' />
                      <XAxis dataKey='month' tickLine={false} axisLine={false} tickFormatter={(value: string) => value.slice(5)} />
                      <YAxis allowDecimals={false} width={32} tickLine={false} axisLine={false} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <Line dataKey='new_tickets' type='monotone' stroke='var(--color-new_tickets)' strokeWidth={2} dot />
                    </LineChart>
                  </ChartContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Uso de APIs externas</CardTitle>
                  <CardDescription>Llamadas registradas por proveedor y operación.</CardDescription>
                </CardHeader>
                <CardContent className='flex flex-wrap gap-2'>
                  {analytics.external_api_usage.map((item) => (
                    <Badge key={`${item.provider}-${item.action}`} variant='secondary'>
                      {item.provider} / {item.action}: {item.calls}
                    </Badge>
                  ))}
                  {!analytics.external_api_usage.length && (
                    <p className='text-muted-foreground text-sm'>Aún no hay llamadas externas registradas.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className='grid gap-4 xl:grid-cols-3'>
              <RankCard title='Más escuchadas' rows={analytics.top_tracks.map((item) => `${item.title} · ${item.plays}`)} />
              <RankCard title='Artistas destacados' rows={analytics.top_artists.map((item) => `${item.artist} · ${item.plays}`)} />
              <RankCard title='Oyentes destacados' rows={analytics.top_listeners.map((item) => `${item.display_name} · ${item.plays}`)} />
            </div>
          </>
        )}

        {section === 'users' && (
          <>
            <section className='grid gap-3 sm:grid-cols-2' aria-label='Métricas de usuarios'>
              <MetricCard label='Usuarios registrados' value={analytics.total_users} />
              <MetricCard label='Artistas aprobados' value={analytics.total_artists} />
            </section>
            <Card>
              <CardHeader>
                <CardTitle>Crear usuario</CardTitle>
                <CardDescription>Las cuentas nuevas se crean como oyentes.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className='grid gap-3 sm:grid-cols-4' onSubmit={createUser}>
                  <Field label='Nombre visible' value={userName} onChange={(event) => setUserName(event.target.value)} required />
                  <Field label='Correo' type='email' value={userEmail} onChange={(event) => setUserEmail(event.target.value)} required />
                  <Field label='Contraseña' type='password' value={userPassword} onChange={(event) => setUserPassword(event.target.value)} required />
                  <Button className='self-end' disabled={busy}>Crear usuario</Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Directorio de usuarios</CardTitle>
                <CardDescription>Actualiza el nombre o rol, o elimina una cuenta.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-3'>
                {users.map((item) => (
                  <div key={item.id} className='grid gap-2 border-b pb-3 last:border-0'>
                    <p className='text-muted-foreground text-xs'>{item.email}</p>
                    <form className='flex flex-wrap items-center gap-2' onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      void submitAction(
                        () => musicRequest(`/api/admin/users/${item.id}`, {
                          method: 'PATCH',
                          body: jsonBody({ display_name: form.get('display_name'), role: form.get('role') })
                        }),
                        'Usuario actualizado'
                      );
                    }}>
                      <Input name='display_name' defaultValue={item.display_name} aria-label={`Nombre de ${item.email}`} className='max-w-56' required />
                      <select name='role' className='border-input bg-background h-9 rounded-md border px-3 text-sm' defaultValue={item.role} aria-label={`Rol de ${item.email}`}>
                        <option value='LISTENER'>Oyente</option>
                        <option value='ARTIST'>Artista</option>
                        <option value='CREATOR'>Creador</option>
                        <option value='ADMIN'>Administrador</option>
                      </select>
                      <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                      <Button type='button' size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                        () => musicRequest(`/api/admin/users/${item.id}`, { method: 'DELETE' }),
                        'Usuario eliminado'
                      )}>Eliminar</Button>
                    </form>
                  </div>
                ))}
                {!users.length && <p className='text-muted-foreground text-sm'>No hay usuarios.</p>}
              </CardContent>
            </Card>
          </>
        )}

        {section === 'artists' && (
          <>
            <section className='grid gap-3 sm:grid-cols-2' aria-label='Métricas de artistas'>
              <MetricCard label='Artistas aprobados' value={analytics.total_artists} />
              <MetricCard label='Solicitudes pendientes' value={applications.length} />
            </section>
            <Card>
              <CardHeader>
                <CardTitle>Solicitudes de artista</CardTitle>
                <CardDescription>Los artistas requieren aprobación antes de publicar contenido.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-3'>
                {applications.map((application) => (
                  <div key={application.id} className='flex flex-wrap items-center justify-between gap-3 border-b pb-3 last:border-0'>
                    <div>
                      <p className='font-medium'>{application.display_name}</p>
                      <p className='text-muted-foreground text-sm'>{application.email}</p>
                      <Badge variant='outline' className='mt-1'>{application.creator_type}</Badge>
                      {application.message && <p className='mt-1 text-sm'>{application.message}</p>}
                    </div>
                    <div className='flex gap-2'>
                      <Button size='sm' disabled={busy} onClick={() => void submitAction(
                        () => musicRequest(`/api/admin/artist-applications/${application.id}`, {
                          method: 'POST',
                          body: jsonBody({ decision: 'APPROVE' })
                        }),
                        'Artista aprobado'
                      )}>Aprobar</Button>
                      <Button size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                        () => musicRequest(`/api/admin/artist-applications/${application.id}`, {
                          method: 'POST',
                          body: jsonBody({ decision: 'REJECT' })
                        }),
                        'Solicitud rechazada'
                      )}>Rechazar</Button>
                    </div>
                  </div>
                ))}
                {!applications.length && <p className='text-muted-foreground text-sm'>No hay solicitudes pendientes.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Artistas aprobados</CardTitle>
                <CardDescription>Perfiles de creador aprobados en la plataforma.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-2'>
                {users.filter((item) => item.role === 'ARTIST').map((artist) => (
                  <div key={artist.id} className='flex items-center justify-between border-b pb-2 last:border-0'>
                    <div>
                      <span className='font-medium'>{artist.display_name}</span>
                      <p className='text-muted-foreground text-xs'>{artist.creator_type}</p>
                    </div>
                    <Badge variant='outline'>{artist.artist_application_status}</Badge>
                  </div>
                ))}
                {!users.some((item) => item.role === 'ARTIST') && (
                  <p className='text-muted-foreground text-sm'>No hay artistas aprobados.</p>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {mediaKind && (
          <>
            <nav className='flex flex-wrap gap-4 text-sm' aria-label='Secciones de contenido'>
              <a className='text-primary underline underline-offset-4' href='#content'>Contenido</a>
              <a className='text-primary underline underline-offset-4' href='#creators'>Creadores</a>
            </nav>
            <section className='grid gap-3 sm:grid-cols-2' aria-label='Métricas de contenido'>
              <MetricCard label={`${details.title} publicados y pendientes`} value={sectionTracks.length} />
              {section === 'videos' && <MetricCard label='Visualizaciones registradas' value={analytics.total_views} />}
              <MetricCard label='Creadores de esta sección' value={creators.length} />
            </section>
            <Card>
              <CardHeader>
                <CardTitle>Añadir {details.title.toLowerCase()}</CardTitle>
                <CardDescription>El contenido se envía a revisión y no se publica hasta ser aprobado.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className='grid gap-3 sm:grid-cols-3' onSubmit={createTrack}>
                  <Field label='Título' value={trackTitle} onChange={(event) => setTrackTitle(event.target.value)} required />
                  <Field label='Artista / creador' value={trackArtist} onChange={(event) => setTrackArtist(event.target.value)} required />
                  <Button className='self-end' disabled={busy}>Añadir a revisión</Button>
                </form>
              </CardContent>
            </Card>
            {section === 'music' && (
              <Card>
                <CardHeader>
                  <CardTitle>Importar desde Spotify</CardTitle>
                  <CardDescription>Importa metadatos externos; las llamadas se reflejan en la analítica global.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form className='flex flex-col gap-3 sm:flex-row' onSubmit={importSpotifyTrack}>
                    <Field label='ID de pista de Spotify' value={spotifyId} onChange={(event) => setSpotifyId(event.target.value)} required />
                    <Button className='self-end' disabled={busy}>Importar</Button>
                  </form>
                </CardContent>
              </Card>
            )}
            <Card id='content'>
              <CardHeader>
                <CardTitle>Contenido</CardTitle>
                <CardDescription>Edita, aprueba o elimina elementos de esta sección.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-3'>
                {sectionTracks.map((item) => (
                  <div key={item.id} className='grid gap-2 border-b pb-3 last:border-0'>
                    <p className='text-muted-foreground text-xs'>{item.media_kind} · {item.duration_secs}s · {item.status}</p>
                    <form className='flex flex-wrap items-center gap-2' onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      void submitAction(
                        () => musicRequest(`/api/admin/tracks/${item.id}`, {
                          method: 'PATCH',
                          body: jsonBody({ title: form.get('title'), artist: form.get('artist') })
                        }),
                        'Contenido actualizado'
                      );
                    }}>
                      <Input name='title' defaultValue={item.title} aria-label='Título' className='max-w-56' required />
                      <Input name='artist' defaultValue={item.artist} aria-label='Creador' className='max-w-48' required />
                      <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                      {item.status !== 'PUBLISHED' && (
                        <Button type='button' size='sm' disabled={busy} onClick={() => void submitAction(
                          () => musicRequest(`/api/tracks/${item.id}/moderate`, {
                            method: 'POST',
                            body: jsonBody({ action: 'APPROVE' })
                          }),
                          'Contenido publicado'
                        )}>Aprobar</Button>
                      )}
                      <Button type='button' size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                        () => musicRequest(`/api/admin/tracks/${item.id}`, { method: 'DELETE' }),
                        'Contenido eliminado'
                      )}>Eliminar</Button>
                    </form>
                  </div>
                ))}
                {!sectionTracks.length && <p className='text-muted-foreground text-sm'>No hay contenido en esta sección.</p>}
              </CardContent>
            </Card>
            <Card id='creators'>
              <CardHeader>
                <CardTitle>Creadores</CardTitle>
                <CardDescription>Artistas y creadores presentes en el contenido de esta sección.</CardDescription>
              </CardHeader>
              <CardContent className='flex flex-wrap gap-2'>
                {creators.map((creator) => <Badge key={creator} variant='secondary'>{creator}</Badge>)}
                {!creators.length && <p className='text-muted-foreground text-sm'>Aún no hay creadores asociados.</p>}
                <Link href='/artists' className='text-primary text-sm underline underline-offset-4'>
                  Gestionar perfiles y solicitudes
                </Link>
              </CardContent>
            </Card>
          </>
        )}

        {section === 'live' && (
          <>
            <section className='grid gap-3 sm:grid-cols-3' aria-label='Métricas en directo'>
              <MetricCard label='Usuarios conectados ahora' value={analytics.live_users_now} />
              <MetricCard label='Salas con gente' value={analytics.live_rooms_now} />
              <MetricCard label='Salas registradas' value={analytics.total_rooms} />
            </section>
            <Card>
              <CardHeader>
                <CardTitle>Crear sala live</CardTitle>
                <CardDescription>Una sala queda en directo cuando hay usuarios conectados.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className='flex flex-col gap-3 sm:flex-row' onSubmit={createRoom}>
                  <Field label='Nombre de la sala' value={roomTitle} onChange={(event) => setRoomTitle(event.target.value)} required />
                  <Button className='self-end' disabled={busy}>Crear sala</Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Salas</CardTitle>
                <CardDescription>Las conexiones en directo reflejan usuarios WebSocket autenticados.</CardDescription>
              </CardHeader>
              <CardContent className='grid gap-3'>
                {rooms.map((room) => {
                  const liveRoom = analytics.live_rooms.find((item) => item.id === room.id);
                  return (
                    <div key={room.id} className='grid gap-3 border-b pb-3 last:border-0 sm:grid-cols-[1fr_auto]'>
                      <div className='flex items-center justify-between gap-3'>
                        <div>
                        <p className='font-medium'>{room.title}</p>
                        <p className='text-muted-foreground text-xs'>
                          Sala #{room.id} · {room.visibility}
                        </p>
                      </div>
                        <Badge variant={liveRoom ? 'default' : 'outline'}>
                          {liveRoom ? `${liveRoom.users_now} conectados` : 'Sin conexiones'}
                        </Badge>
                      </div>
                      <div className='flex flex-wrap items-center gap-2'>
                        <form className='flex flex-wrap gap-2' onSubmit={(event) => {
                          event.preventDefault();
                          const form = new FormData(event.currentTarget);
                          void submitAction(
                            () => musicRequest(`/api/rooms/${room.id}`, {
                              method: 'PATCH',
                              body: jsonBody({
                                title: form.get('title'),
                                visibility: form.get('visibility')
                              })
                            }),
                            'Sala actualizada'
                          );
                        }}>
                          <Input name='title' defaultValue={room.title} aria-label='Nombre de sala' className='max-w-48' required />
                          <select name='visibility' className='border-input bg-background h-9 rounded-md border px-3 text-sm' defaultValue={room.visibility} aria-label='Visibilidad'>
                            <option value='PUBLIC'>Pública</option>
                            <option value='PRIVATE'>Privada</option>
                          </select>
                          <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                        </form>
                        <Button size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                          () => musicRequest(`/api/admin/rooms/${room.id}`, { method: 'DELETE' }),
                          'Sala eliminada'
                        )}>Eliminar</Button>
                      </div>
                    </div>
                  );
                })}
                {!rooms.length && <p className='text-muted-foreground text-sm'>No hay salas creadas.</p>}
              </CardContent>
            </Card>
          </>
        )}

        {loading && <p className='text-muted-foreground text-sm'>Cargando información…</p>}
      </div>
    </PageContainer>
  );
}

function RankCard({ title, rows }: { title: string; rows: string[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-2'>
        {rows.map((row) => <p key={row} className='text-muted-foreground text-sm'>{row}</p>)}
        {!rows.length && <p className='text-muted-foreground text-sm'>Sin datos todavía.</p>}
      </CardContent>
    </Card>
  );
}
