'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { jsonBody, musicRequest } from '@/lib/music-api';

type CreatorEvent = {
  id: number;
  owner_id: number;
  title: string;
  description: string | null;
  event_type: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  moderation_note: string | null;
};

const EVENT_TYPES = [
  ['CONCERT', 'Concierto'],
  ['COMEDY', 'Comedia'],
  ['THEATER', 'Teatro'],
  ['SCREENING', 'Proyección'],
  ['FESTIVAL', 'Festival'],
  ['MEET_AND_GREET', 'Encuentro'],
  ['OTHER', 'Otro']
];

const statusVariant: Record<CreatorEvent['status'], 'default' | 'secondary' | 'destructive'> = {
  APPROVED: 'default',
  PENDING: 'secondary',
  REJECTED: 'destructive'
};

export default function CalendarAdminPage() {
  const [events, setEvents] = useState<CreatorEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setEvents(await musicRequest<CreatorEvent[]>('/api/admin/events'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron cargar los eventos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedEvents = useMemo(() => {
    if (!selectedDate) return events;
    return events.filter((event) => {
      const date = new Date(event.starts_at);
      return date.getFullYear() === selectedDate.getFullYear()
        && date.getMonth() === selectedDate.getMonth()
        && date.getDate() === selectedDate.getDate();
    });
  }, [events, selectedDate]);

  const eventDates = useMemo(() => events.map((event) => new Date(event.starts_at)), [events]);

  async function createEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const start = String(data.get('starts_at') ?? '');
    const end = String(data.get('ends_at') ?? '');
    if (!start || !end || new Date(end) <= new Date(start)) {
      toast.error('La hora de finalización debe ser posterior al inicio.');
      return;
    }
    setSaving(true);
    try {
      await musicRequest('/api/events', {
        method: 'POST',
        body: jsonBody({
          title: data.get('title'),
          description: data.get('description'),
          event_type: data.get('event_type'),
          venue: data.get('venue'),
          starts_at: new Date(start).toISOString(),
          ends_at: new Date(end).toISOString()
        })
      });
      form.reset();
      toast.success('Evento añadido al calendario.');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el evento.');
    } finally {
      setSaving(false);
    }
  }

  async function moderate(event: CreatorEvent, decision: 'APPROVE' | 'REJECT') {
    try {
      await musicRequest(`/api/events/${event.id}/moderate`, {
        method: 'POST',
        body: jsonBody({ decision })
      });
      toast.success(decision === 'APPROVE' ? 'Evento aprobado.' : 'Evento rechazado.');
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo actualizar el evento.');
    }
  }

  return (
    <PageContainer
      pageTitle='Calendario'
      pageDescription='Agenda global de conciertos, comedia, teatro y eventos de creadores.'
    >
      <div className='grid gap-5 xl:grid-cols-[minmax(300px,0.75fr)_minmax(0,1.25fr)]'>
        <div className='grid content-start gap-5'>
          <Card>
            <CardHeader>
              <CardTitle>Fechas</CardTitle>
              <CardDescription>Los días marcados tienen eventos registrados.</CardDescription>
            </CardHeader>
            <CardContent className='flex justify-center'>
              <Calendar
                mode='single'
                selected={selectedDate}
                onSelect={setSelectedDate}
                modifiers={{ hasEvent: eventDates }}
                modifiersClassNames={{ hasEvent: 'font-bold underline decoration-primary decoration-2 underline-offset-4' }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Crear evento</CardTitle>
              <CardDescription>Los eventos creados por administración se publican directamente.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className='grid gap-3' onSubmit={createEvent}>
                <Input name='title' placeholder='Nombre del evento' maxLength={120} required />
                <select name='event_type' className='h-10 rounded-md border bg-background px-3 text-sm'>
                  {EVENT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <Input name='venue' placeholder='Lugar' maxLength={200} required />
                <div className='grid gap-3 sm:grid-cols-2'>
                  <label className='grid gap-1 text-xs text-muted-foreground'>
                    Empieza
                    <Input name='starts_at' type='datetime-local' required />
                  </label>
                  <label className='grid gap-1 text-xs text-muted-foreground'>
                    Termina
                    <Input name='ends_at' type='datetime-local' required />
                  </label>
                </div>
                <Textarea name='description' placeholder='Descripción (opcional)' maxLength={4000} rows={3} />
                <Button type='submit' disabled={saving}>
                  <CalendarDays className='mr-2 size-4' />
                  {saving ? 'Guardando…' : 'Añadir evento'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {selectedDate?.toLocaleDateString('es-ES', { dateStyle: 'full' }) ?? 'Eventos'}
            </CardTitle>
            <CardDescription>
              {selectedEvents.length} evento{selectedEvents.length === 1 ? '' : 's'} en esta fecha
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-3'>
            {loading ? (
              <p className='text-muted-foreground py-8 text-center text-sm'>Cargando calendario…</p>
            ) : selectedEvents.length === 0 ? (
              <p className='text-muted-foreground rounded-lg border border-dashed py-10 text-center text-sm'>
                No hay eventos en esta fecha.
              </p>
            ) : selectedEvents.map((event) => (
              <article key={event.id} className='grid gap-3 rounded-xl border p-4'>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='text-muted-foreground text-xs uppercase tracking-wide'>
                      {event.event_type} · creador #{event.owner_id}
                    </p>
                    <h3 className='mt-1 font-semibold'>{event.title}</h3>
                    <p className='text-muted-foreground mt-1 flex items-center gap-1.5 text-sm'>
                      <MapPin className='size-3.5' /> {event.venue}
                    </p>
                  </div>
                  <Badge variant={statusVariant[event.status]}>{event.status}</Badge>
                </div>
                <p className='text-muted-foreground text-sm'>
                  {new Date(event.starts_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                  {' – '}
                  {new Date(event.ends_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                </p>
                {event.description && <p className='text-sm'>{event.description}</p>}
                {event.moderation_note && (
                  <p className='text-muted-foreground border-l-2 pl-3 text-sm'>{event.moderation_note}</p>
                )}
                {event.status === 'PENDING' && (
                  <div className='flex gap-2'>
                    <Button size='sm' onClick={() => void moderate(event, 'APPROVE')}>Aprobar</Button>
                    <Button size='sm' variant='destructive' onClick={() => void moderate(event, 'REJECT')}>Rechazar</Button>
                  </div>
                )}
              </article>
            ))}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
