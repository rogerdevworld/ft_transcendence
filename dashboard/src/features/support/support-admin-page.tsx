'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { jsonBody, musicRequest } from '@/lib/music-api';

type TicketMessage = {
  id: number;
  ticket_id: number;
  sender_id: number | null;
  sender_role: string;
  body: string;
  created_at: string;
};

type SupportTicket = {
  id: number;
  user_id: number;
  assigned_admin_id: number | null;
  track_id: number | null;
  album_id: number | null;
  subject: string;
  category: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
  messages: TicketMessage[];
};

const ACTIVE_STATUSES = new Set(['OPEN', 'BOT_ANSWERED', 'NEEDS_ADMIN']);
const IN_PROGRESS_STATUSES = new Set(['IN_PROGRESS']);

function MetricCard({ title, count }: { title: string; count: number }) {
  return (
    <Card>
      <CardHeader className='pb-2'>
        <CardDescription>{title}</CardDescription>
        <CardTitle className='text-3xl tabular-nums'>{count.toLocaleString('es-ES')}</CardTitle>
      </CardHeader>
    </Card>
  );
}

export default function SupportAdminPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [reply, setReply] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const nextTickets = await musicRequest<SupportTicket[]>('/api/tickets');
      setTickets(nextTickets);
      setSelectedId((previous) =>
        previous !== null && nextTickets.some((ticket) => ticket.id === previous)
          ? previous
          : nextTickets[0]?.id ?? null
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudieron cargar los tickets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedTicket = tickets.find((ticket) => ticket.id === selectedId) ?? null;
  const normalizedSearch = search.trim().toLowerCase();
  const filteredTickets = useMemo(
    () =>
      tickets.filter((ticket) =>
        `${ticket.subject} ${ticket.category} ${ticket.status} ${ticket.user_id}`
          .toLowerCase()
          .includes(normalizedSearch)
      ),
    [normalizedSearch, tickets]
  );
  const activeTickets = filteredTickets.filter((ticket) => ACTIVE_STATUSES.has(ticket.status));
  const inProgressTickets = filteredTickets.filter((ticket) =>
    IN_PROGRESS_STATUSES.has(ticket.status)
  );
  const resolvedTickets = filteredTickets.filter((ticket) =>
    ['RESOLVED', 'CLOSED'].includes(ticket.status)
  );

  async function submitAction(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await action();
      toast.success(message);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'La operación no se completó');
    } finally {
      setBusy(false);
    }
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTicket || !reply.trim()) return;
    const sent = await sendMessage(selectedTicket.id, reply.trim());
    if (sent) setReply('');
  }

  async function sendMessage(ticketId: number, body: string): Promise<boolean> {
    setBusy(true);
    try {
      await musicRequest(`/api/tickets/${ticketId}/messages`, {
        method: 'POST',
        body: jsonBody({ body })
      });
      toast.success('Respuesta enviada');
      await refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo enviar la respuesta');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function updateStatus(ticket: SupportTicket, status: string) {
    void submitAction(
      () =>
        musicRequest(`/api/tickets/${ticket.id}`, {
          method: 'PATCH',
          body: jsonBody({ status })
        }),
      'Estado actualizado'
    );
  }

  return (
    <PageContainer
      pageTitle='Soporte'
      pageDescription='Gestiona tickets, responde a usuarios y revisa solicitudes pendientes.'
    >
      <div className='grid gap-6'>
        <section id='stats' className='grid gap-3 sm:grid-cols-3' aria-label='Métricas de soporte'>
          <MetricCard title='Pendientes de respuesta' count={tickets.filter((ticket) => ACTIVE_STATUSES.has(ticket.status)).length} />
          <MetricCard title='En progreso' count={tickets.filter((ticket) => IN_PROGRESS_STATUSES.has(ticket.status)).length} />
          <MetricCard title='Resueltos o cerrados' count={tickets.filter((ticket) => ['RESOLVED', 'CLOSED'].includes(ticket.status)).length} />
        </section>

        <div className='grid min-h-[32rem] gap-4 xl:grid-cols-[minmax(18rem,0.8fr)_minmax(0,1.5fr)]'>
          <Card id='inbox' className='min-w-0'>
            <CardHeader>
              <CardTitle>Bandeja de entrada</CardTitle>
              <CardDescription>{tickets.length} tickets · ordenados por última actualización</CardDescription>
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder='Buscar asunto, estado o usuario'
                aria-label='Buscar tickets'
              />
            </CardHeader>
            <CardContent className='grid max-h-[60vh] gap-2 overflow-y-auto'>
              {filteredTickets.map((ticket) => (
                <button
                  type='button'
                  key={ticket.id}
                  onClick={() => setSelectedId(ticket.id)}
                  className={`grid gap-2 rounded-md border p-3 text-left transition-colors hover:bg-muted/50 ${
                    selectedId === ticket.id ? 'border-primary bg-muted/40' : ''
                  }`}
                >
                  <span className='line-clamp-2 font-medium'>{ticket.subject}</span>
                  <span className='text-muted-foreground text-xs'>
                    #{ticket.id} · Usuario {ticket.user_id} · {ticket.category}
                  </span>
                  <span className='flex flex-wrap gap-2'>
                    <Badge variant={ticket.priority === 'HIGH' ? 'destructive' : 'outline'}>
                      {ticket.priority}
                    </Badge>
                    <Badge variant='secondary'>{ticket.status}</Badge>
                  </span>
                </button>
              ))}
              {!filteredTickets.length && (
                <p className='text-muted-foreground text-sm'>
                  {loading ? 'Cargando tickets…' : 'No hay tickets que coincidan.'}
                </p>
              )}
            </CardContent>
          </Card>

          <Card className='min-w-0'>
            {selectedTicket ? (
              <>
                <CardHeader className='border-b'>
                  <div className='flex flex-wrap items-start justify-between gap-3'>
                    <div className='grid gap-1'>
                      <CardTitle>{selectedTicket.subject}</CardTitle>
                      <CardDescription>
                        Ticket #{selectedTicket.id} · Usuario {selectedTicket.user_id} ·{' '}
                        {selectedTicket.category} · Creado{' '}
                        {new Date(selectedTicket.created_at).toLocaleDateString('es-ES')}
                      </CardDescription>
                    </div>
                    <Badge variant={selectedTicket.priority === 'HIGH' ? 'destructive' : 'outline'}>
                      {selectedTicket.priority}
                    </Badge>
                  </div>
                  <label className='grid max-w-56 gap-1.5 text-sm'>
                    <span className='text-muted-foreground'>Estado</span>
                    <select
                      value={selectedTicket.status}
                      onChange={(event) => updateStatus(selectedTicket, event.target.value)}
                      disabled={busy}
                      className='border-input bg-background h-9 rounded-md border px-3 text-sm'
                    >
                      <option value='OPEN'>Abierto</option>
                      <option value='BOT_ANSWERED'>Respondido por bot</option>
                      <option value='NEEDS_ADMIN'>Requiere administrador</option>
                      <option value='IN_PROGRESS'>En progreso</option>
                      <option value='RESOLVED'>Resuelto</option>
                      <option value='CLOSED'>Cerrado</option>
                    </select>
                  </label>
                </CardHeader>
                <CardContent className='flex min-h-[25rem] flex-col gap-4 pt-4'>
                  <div className='grid flex-1 content-start gap-3 overflow-y-auto'>
                    {selectedTicket.messages.map((message) => (
                      <div
                        key={message.id}
                        className={`max-w-[90%] rounded-lg border p-3 ${
                          message.sender_role === 'ADMIN' ? 'ml-auto bg-primary/5' : 'mr-auto'
                        }`}
                      >
                        <div className='mb-2 flex items-center justify-between gap-4'>
                          <Badge variant={message.sender_role === 'ADMIN' ? 'default' : 'outline'}>
                            {message.sender_role}
                          </Badge>
                          <span className='text-muted-foreground text-xs'>
                            {new Date(message.created_at).toLocaleString('es-ES')}
                          </span>
                        </div>
                        <p className='whitespace-pre-wrap text-sm'>{message.body}</p>
                      </div>
                    ))}
                    {!selectedTicket.messages.length && (
                      <p className='text-muted-foreground text-sm'>Este ticket aún no tiene mensajes.</p>
                    )}
                  </div>
                  <form className='flex items-end gap-2 border-t pt-4' onSubmit={sendReply}>
                    <label className='grid flex-1 gap-1.5 text-sm'>
                      <span className='text-muted-foreground'>Responder como administrador</span>
                      <textarea
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        rows={3}
                        required
                        className='border-input bg-background min-h-20 rounded-md border px-3 py-2 text-sm'
                      />
                    </label>
                    <Button disabled={busy || !reply.trim()}>Enviar</Button>
                  </form>
                </CardContent>
              </>
            ) : (
              <CardContent className='flex h-full min-h-80 items-center justify-center'>
                <p className='text-muted-foreground text-sm'>
                  {loading ? 'Cargando…' : 'Selecciona un ticket para ver la conversación.'}
                </p>
              </CardContent>
            )}
          </Card>
        </div>

        <section className='grid gap-4 md:grid-cols-2'>
          <TicketGroup title='Pendientes' tickets={activeTickets} />
          <TicketGroup id='resolved-tickets' title='Resueltos y cerrados' tickets={resolvedTickets} />
        </section>
      </div>
    </PageContainer>
  );
}

function TicketGroup({
  id,
  title,
  tickets
}: {
  id?: string;
  title: string;
  tickets: SupportTicket[];
}) {
  return (
    <Card id={id}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className='grid gap-2'>
        {tickets.slice(0, 6).map((ticket) => (
          <div key={ticket.id} className='flex items-center justify-between gap-3 border-b pb-2 last:border-0'>
            <div className='min-w-0'>
              <p className='truncate text-sm font-medium'>{ticket.subject}</p>
              <p className='text-muted-foreground text-xs'>#{ticket.id} · {ticket.category}</p>
            </div>
            <Badge variant='outline'>{ticket.status}</Badge>
          </div>
        ))}
        {!tickets.length && <p className='text-muted-foreground text-sm'>No hay tickets en esta sección.</p>}
      </CardContent>
    </Card>
  );
}
