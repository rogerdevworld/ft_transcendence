'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { jsonBody, musicRequest } from '@/lib/music-api';

type UserRole = 'LISTENER' | 'ARTIST' | 'CREATOR' | 'ADMIN';

type AdminUser = {
  id: number;
  email: string;
  display_name: string;
  role: UserRole;
  artist_application_status: string;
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
  total_rooms: number;
  total_plays: number;
  external_api_calls: number;
  monthly_activity: { month: string; plays: number; external_api_calls: number }[];
  top_tracks: { track_id: number; title: string; artist: string; plays: number }[];
  top_artists: { artist: string; plays: number }[];
  top_listeners: { user_id: number; display_name: string; plays: number }[];
  external_api_usage: { provider: string; action: string; calls: number }[];
};

const EMPTY_ANALYTICS: Analytics = {
  total_users: 0,
  total_artists: 0,
  total_tracks: 0,
  total_rooms: 0,
  total_plays: 0,
  external_api_calls: 0,
  monthly_activity: [],
  top_tracks: [],
  top_artists: [],
  top_listeners: [],
  external_api_usage: []
};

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

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader className='pb-2'>
        <CardDescription>{label}</CardDescription>
        <CardTitle className='text-3xl tabular-nums'>{value.toLocaleString('es-ES')}</CardTitle>
      </CardHeader>
    </Card>
  );
}

export default function MusicAdminPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [tracks, setTracks] = useState<AdminTrack[]>([]);
  const [rooms, setRooms] = useState<MusicRoom[]>([]);
  const [analytics, setAnalytics] = useState<Analytics>(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState<UserRole>('LISTENER');
  const [trackTitle, setTrackTitle] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackKind, setTrackKind] = useState('AUDIO');
  const [roomTitle, setRoomTitle] = useState('');
  const [spotifyId, setSpotifyId] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [nextAnalytics, nextUsers, nextTracks, nextRooms] = await Promise.all([
        musicRequest<Analytics>('/api/admin/analytics'),
        musicRequest<AdminUser[]>('/api/admin/users'),
        musicRequest<AdminTrack[]>('/api/admin/tracks'),
        musicRequest<MusicRoom[]>('/api/admin/rooms')
      ]);
      setAnalytics(nextAnalytics);
      setUsers(nextUsers);
      setTracks(nextTracks);
      setRooms(nextRooms);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cargar el dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submitAction(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'La operación no se completó');
    } finally {
      setBusy(false);
    }
  }

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitAction(
      () =>
        musicRequest('/api/admin/users', {
          method: 'POST',
          body: jsonBody({
            display_name: userName,
            email: userEmail,
            password: userPassword,
            role: userRole
          })
        }),
      'Usuario creado'
    );
    setUserName('');
    setUserEmail('');
    setUserPassword('');
  }

  async function createTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitAction(
      () =>
        musicRequest('/api/tracks', {
          method: 'POST',
          body: jsonBody({
            title: trackTitle,
            artist: trackArtist,
            media_kind: trackKind,
            status: 'UNDER_REVIEW',
            duration_secs: 0
          })
        }),
      'Canción añadida a revisión'
    );
    setTrackTitle('');
    setTrackArtist('');
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitAction(
      () =>
        musicRequest('/api/rooms', {
          method: 'POST',
          body: jsonBody({ title: roomTitle, visibility: 'PUBLIC', vote_license: 'EVERYONE' })
        }),
      'Sala creada'
    );
    setRoomTitle('');
  }

  async function importSpotifyTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitAction(
      () =>
        musicRequest('/api/spotify/tracks/import', {
          method: 'POST',
          body: jsonBody({ external_id: spotifyId.trim(), album_id: null, index_in_rag: false })
        }),
      'Pista importada desde Spotify'
    );
    setSpotifyId('');
  }

  const chartMax = Math.max(
    1,
    ...analytics.monthly_activity.flatMap((item) => [item.plays, item.external_api_calls])
  );

  return (
    <PageContainer
      pageTitle='Dashboard musical'
      pageDescription='Gestión de música, artistas, usuarios, salas e integración externa.'
    >
      <div className='grid gap-6'>
        <div className='flex justify-end'>
          <Button type='button' variant='outline' onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Actualizando…' : 'Actualizar datos'}
          </Button>
        </div>

        <section className='grid gap-3 sm:grid-cols-2 xl:grid-cols-6' aria-label='Métricas'>
          <MetricCard label='Usuarios' value={analytics.total_users} />
          <MetricCard label='Artistas aprobados' value={analytics.total_artists} />
          <MetricCard label='Canciones' value={analytics.total_tracks} />
          <MetricCard label='Salas' value={analytics.total_rooms} />
          <MetricCard label='Escuchas registradas' value={analytics.total_plays} />
          <MetricCard label='Llamadas externas' value={analytics.external_api_calls} />
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Escuchas y uso de APIs externas</CardTitle>
            <CardDescription>Actividad mensual registrada por el backend.</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.monthly_activity.length === 0 ? (
              <p className='text-muted-foreground text-sm'>Aún no hay actividad registrada.</p>
            ) : (
              <>
                <div className='flex h-56 items-end gap-3 overflow-x-auto border-b pb-2'>
                  {analytics.monthly_activity.map((month) => (
                    <div key={month.month} className='flex h-full min-w-14 flex-col justify-end gap-1'>
                      <div
                        title={`${month.plays} escuchas`}
                        className='bg-primary min-h-0.5 w-5 rounded-t'
                        style={{ height: `${(month.plays / chartMax) * 100}%` }}
                      />
                      <div
                        title={`${month.external_api_calls} llamadas externas`}
                        className='bg-chart-2 min-h-0.5 w-5 rounded-t'
                        style={{ height: `${(month.external_api_calls / chartMax) * 100}%` }}
                      />
                      <span className='text-muted-foreground text-[10px]'>{month.month}</span>
                    </div>
                  ))}
                </div>
                <div className='text-muted-foreground mt-3 flex gap-5 text-xs'>
                  <span><i className='bg-primary mr-2 inline-block size-2 rounded-full' />Escuchas</span>
                  <span><i className='bg-chart-2 mr-2 inline-block size-2 rounded-full' />APIs externas</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className='grid gap-4 xl:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>Crear usuario</CardTitle>
              <CardDescription>Alta administrativa de oyentes, artistas o administradores.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className='grid gap-3 sm:grid-cols-2' onSubmit={createUser}>
                <Field label='Nombre visible' value={userName} onChange={(e) => setUserName(e.target.value)} required />
                <Field label='Correo' type='email' value={userEmail} onChange={(e) => setUserEmail(e.target.value)} required />
                <Field label='Contraseña' type='password' value={userPassword} onChange={(e) => setUserPassword(e.target.value)} required />
                <label className='grid gap-1.5 text-sm'>
                  <span className='text-muted-foreground'>Rol</span>
                  <select className='border-input bg-background h-9 rounded-md border px-3' value={userRole} onChange={(e) => setUserRole(e.target.value as UserRole)}>
                    <option value='LISTENER'>Oyente</option>
                    <option value='ARTIST'>Artista aprobado</option>
                    <option value='CREATOR'>Creador</option>
                    <option value='ADMIN'>Administrador</option>
                  </select>
                </label>
                <Button className='sm:col-span-2' disabled={busy}>Crear usuario</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Importar canción externa</CardTitle>
              <CardDescription>Consulta e importa metadatos de Spotify. Cada llamada queda registrada.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className='flex flex-col gap-3 sm:flex-row' onSubmit={importSpotifyTrack}>
                <Field label='ID de pista de Spotify' value={spotifyId} onChange={(e) => setSpotifyId(e.target.value)} required />
                <Button className='self-end' disabled={busy}>Importar</Button>
              </form>
              <div className='mt-4 flex flex-wrap gap-2'>
                {analytics.external_api_usage.map((item) => (
                  <Badge key={`${item.provider}-${item.action}`} variant='secondary'>
                    {item.provider} / {item.action}: {item.calls}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 xl:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>Crear canción / contenido</CardTitle>
              <CardDescription>El contenido se crea en revisión y requiere aprobación antes de publicarse.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className='grid gap-3 sm:grid-cols-3' onSubmit={createTrack}>
                <Field label='Título' value={trackTitle} onChange={(e) => setTrackTitle(e.target.value)} required />
                <Field label='Artista' value={trackArtist} onChange={(e) => setTrackArtist(e.target.value)} required />
                <label className='grid gap-1.5 text-sm'>
                  <span className='text-muted-foreground'>Tipo</span>
                  <select className='border-input bg-background h-9 rounded-md border px-3' value={trackKind} onChange={(e) => setTrackKind(e.target.value)}>
                    <option value='AUDIO'>Audio</option>
                    <option value='VIDEO'>Vídeo</option>
                    <option value='PODCAST'>Podcast</option>
                    <option value='AUDIOBOOK'>Audiolibro</option>
                  </select>
                </label>
                <Button className='sm:col-span-3' disabled={busy}>Añadir a revisión</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Crear sala</CardTitle>
              <CardDescription>Las salas nuevas pertenecen al administrador autenticado.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className='flex flex-col gap-3 sm:flex-row' onSubmit={createRoom}>
                <Field label='Nombre de la sala' value={roomTitle} onChange={(e) => setRoomTitle(e.target.value)} required />
                <Button className='self-end' disabled={busy}>Crear sala</Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 xl:grid-cols-2'>
          <Card id='users'>
            <CardHeader>
              <CardTitle>Usuarios y artistas</CardTitle>
              <CardDescription>Modifica el rol o elimina una cuenta.</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3'>
              {users.map((item) => (
                <div key={item.id} className='grid gap-3 border-b pb-3 last:border-0'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <p className='font-medium'>{item.email}</p>
                    <Badge variant='outline'>{item.role}</Badge>
                    {item.artist_application_status === 'PENDING' && <Badge>Solicitud pendiente</Badge>}
                  </div>
                  <form className='flex flex-wrap items-center gap-2' onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void submitAction(
                      () => musicRequest(`/api/admin/users/${item.id}`, {
                        method: 'PATCH',
                        body: jsonBody({
                          display_name: form.get('display_name'),
                          role: form.get('role')
                        })
                      }),
                      'Usuario actualizado'
                    );
                  }}>
                    <Input name='display_name' defaultValue={item.display_name} aria-label={`Nombre de ${item.email}`} className='max-w-52' required />
                    <select name='role' className='border-input bg-background h-9 rounded-md border px-3 text-sm' defaultValue={item.role} aria-label={`Rol de ${item.email}`}>
                      <option value='LISTENER'>Oyente</option>
                      <option value='ARTIST'>Artista aprobado</option>
                      <option value='CREATOR'>Creador</option>
                      <option value='ADMIN'>Administrador</option>
                    </select>
                    <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                    <Button type='button' size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                      () => musicRequest(`/api/admin/users/${item.id}`, { method: 'DELETE' }),
                      'Usuario eliminado'
                    )}>
                      Eliminar
                    </Button>
                  </form>
                </div>
              ))}
              {!users.length && <p className='text-muted-foreground text-sm'>No hay usuarios.</p>}
            </CardContent>
          </Card>

          <Card id='tracks'>
            <CardHeader>
              <CardTitle>Canciones</CardTitle>
              <CardDescription>Aprueba contenido pendiente o elimínalo.</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3'>
              {tracks.map((item) => (
                <div key={item.id} className='grid gap-2 border-b pb-3 last:border-0'>
                  <p className='text-muted-foreground text-xs'>{item.media_kind} · {item.duration_secs}s · {item.status}</p>
                  <form className='flex flex-wrap items-center gap-2' onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void submitAction(
                      () => musicRequest(`/api/admin/tracks/${item.id}`, {
                        method: 'PATCH',
                        body: jsonBody({
                          title: form.get('title'),
                          artist: form.get('artist')
                        })
                      }),
                      'Canción actualizada'
                    );
                  }}>
                    <Input name='title' defaultValue={item.title} aria-label='Título' className='max-w-52' required />
                    <Input name='artist' defaultValue={item.artist} aria-label='Artista' className='max-w-44' required />
                    <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                  </form>
                  <div className='flex gap-2'>
                    {item.status !== 'PUBLISHED' && <Button size='sm' variant='outline' disabled={busy} onClick={() => void submitAction(
                      () => musicRequest(`/api/tracks/${item.id}/moderate`, {
                        method: 'POST',
                        body: jsonBody({ action: 'APPROVE' })
                      }),
                      'Canción publicada'
                    )}>Aprobar</Button>}
                    <Button size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                      () => musicRequest(`/api/admin/tracks/${item.id}`, { method: 'DELETE' }),
                      'Canción eliminada'
                    )}>Eliminar</Button>
                  </div>
                </div>
              ))}
              {!tracks.length && <p className='text-muted-foreground text-sm'>No hay canciones.</p>}
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 xl:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>Salas activas</CardTitle>
              <CardDescription>Gestión de salas de música.</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-3'>
              {rooms.map((room) => (
                <div key={room.id} className='grid gap-2 border-b pb-3 last:border-0'>
                  <p className='text-muted-foreground text-xs'>Sala #{room.id} · propietario {room.owner_id}</p>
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
                    <Input name='title' defaultValue={room.title} aria-label='Nombre de sala' className='max-w-52' required />
                    <select name='visibility' className='border-input bg-background h-9 rounded-md border px-3 text-sm' defaultValue={room.visibility} aria-label='Visibilidad'>
                      <option value='PUBLIC'>Pública</option>
                      <option value='PRIVATE'>Privada</option>
                    </select>
                    <Button size='sm' variant='outline' disabled={busy}>Guardar</Button>
                    <Button type='button' size='sm' variant='destructive' disabled={busy} onClick={() => void submitAction(
                      () => musicRequest(`/api/admin/rooms/${room.id}`, { method: 'DELETE' }),
                      'Sala eliminada'
                    )}>Eliminar</Button>
                  </form>
                </div>
              ))}
              {!rooms.length && <p className='text-muted-foreground text-sm'>No hay salas.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Más escuchadas</CardTitle>
              <CardDescription>Top de artistas, canciones y oyentes registrados.</CardDescription>
            </CardHeader>
            <CardContent className='grid gap-5 sm:grid-cols-3'>
              <div>
                <h3 className='mb-2 text-sm font-semibold'>Canciones</h3>
                {analytics.top_tracks.map((item) => <p key={item.track_id} className='text-muted-foreground mb-2 text-xs'>{item.title} · {item.plays}</p>)}
              </div>
              <div>
                <h3 className='mb-2 text-sm font-semibold'>Artistas</h3>
                {analytics.top_artists.map((item) => <p key={item.artist} className='text-muted-foreground mb-2 text-xs'>{item.artist} · {item.plays}</p>)}
              </div>
              <div>
                <h3 className='mb-2 text-sm font-semibold'>Oyentes</h3>
                {analytics.top_listeners.map((item) => <p key={item.user_id} className='text-muted-foreground mb-2 text-xs'>{item.display_name} · {item.plays}</p>)}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
