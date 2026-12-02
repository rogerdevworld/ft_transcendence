'use client';

import { useEffect, useMemo, useState } from 'react';
import { Circle, CheckCheck } from 'lucide-react';
import PageContainer from '@/components/layout/page-container';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { apiFetch } from '@/lib/api-client';
import { useRouter } from 'next/navigation';

type Notification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  resource_type: string | null;
  resource_id: number | null;
  read_at: string | null;
  created_at: string;
};

const resourceRoutes: Record<string, (id: number | null) => string> = {
  ARTIST_APPLICATION: () => '/artists',
  TRACK: () => '/music',
  ALBUM: () => '/music',
  EVENT: () => '/calendar',
  TICKET: () => '/support',
  MESSAGE: () => '/chat'
};

function dotColor(kind: string) {
  if (kind === 'APPROVAL_REQUIRED' || kind === 'APPROVAL_REJECTED') return 'text-red-500';
  if (kind === 'APPROVAL_RESULT') return 'text-emerald-500';
  return 'text-sky-500';
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    async function loadNotifications() {
      try {
        const response = await apiFetch('/api/notifications');
        if (!response.ok) throw new Error(`No se pudieron cargar las notificaciones (${response.status}).`);
        const items = (await response.json()) as Notification[];
        if (active) {
          setNotifications(items);
          setError(null);
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar las notificaciones.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadNotifications();
    return () => {
      active = false;
    };
  }, []);

  const unread = useMemo(() => notifications.filter((item) => !item.read_at), [notifications]);
  const read = useMemo(() => notifications.filter((item) => item.read_at), [notifications]);

  async function markAsRead(id: number) {
    const response = await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    if (!response.ok) throw new Error(`No se pudo marcar la notificación (${response.status}).`);
    setNotifications((items) => items.map((item) =>
      item.id === id ? { ...item, read_at: new Date().toISOString() } : item
    ));
    window.dispatchEvent(new Event('notifications-updated'));
  }

  async function markAllAsRead() {
    const response = await apiFetch('/api/notifications/read-all', { method: 'POST' });
    if (!response.ok) throw new Error(`No se pudieron marcar las notificaciones (${response.status}).`);
    const now = new Date().toISOString();
    setNotifications((items) => items.map((item) => ({ ...item, read_at: item.read_at ?? now })));
    window.dispatchEvent(new Event('notifications-updated'));
  }

  const list = (items: Notification[]) => {
    if (loading) return <p className='text-muted-foreground py-12 text-center text-sm'>Cargando notificaciones…</p>;
    if (items.length === 0) return <p className='text-muted-foreground py-12 text-center text-sm'>No hay notificaciones.</p>;
    return (
      <div className='grid gap-2'>
        {items.map((item) => (
          <Card key={item.id} className={`p-4 ${item.read_at ? 'opacity-65' : ''}`}>
            <div className='flex items-start gap-3'>
              <Circle className={`mt-1 size-3 shrink-0 fill-current ${dotColor(item.kind)}`} />
              <div className='min-w-0 flex-1'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <h3 className='font-medium'>{item.title}</h3>
                  <time className='text-muted-foreground text-xs'>{new Date(item.created_at).toLocaleString()}</time>
                </div>
                <p className='text-muted-foreground mt-1 whitespace-pre-wrap text-sm'>{item.body}</p>
                <div className='mt-3 flex flex-wrap gap-2'>
                  {item.resource_type && resourceRoutes[item.resource_type] && (
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={async () => {
                        try {
                          if (!item.read_at) await markAsRead(item.id);
                          router.push(resourceRoutes[item.resource_type!](item.resource_id));
                        } catch (actionError) {
                          setError(actionError instanceof Error ? actionError.message : 'No se pudo abrir la notificación.');
                        }
                      }}
                    >
                      Ver
                    </Button>
                  )}
                  {!item.read_at && (
                    <Button
                      size='sm'
                      variant='ghost'
                      onClick={() => void markAsRead(item.id).catch((actionError: unknown) =>
                        setError(actionError instanceof Error ? actionError.message : 'No se pudo actualizar la notificación.')
                      )}
                    >
                      Marcar como leída
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  };

  return (
    <PageContainer
      pageTitle='Notificaciones'
      pageDescription='Aprobaciones, mensajes y novedades de la plataforma.'
      pageHeaderAction={unread.length > 0 ? (
        <Button
          variant='outline'
          size='sm'
          onClick={() => void markAllAsRead().catch((actionError: unknown) =>
            setError(actionError instanceof Error ? actionError.message : 'No se pudo actualizar las notificaciones.')
          )}
        >
          <CheckCheck className='mr-2 size-4' />
          Marcar todas como leídas
        </Button>
      ) : undefined}
    >
      {error && <p role='alert' className='mb-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive'>{error}</p>}
      <Tabs defaultValue='all'>
        <TabsList>
          <TabsTrigger value='all'>Todas ({notifications.length})</TabsTrigger>
          <TabsTrigger value='unread'>Sin leer ({unread.length})</TabsTrigger>
          <TabsTrigger value='read'>Leídas ({read.length})</TabsTrigger>
        </TabsList>
        <TabsContent value='all' className='mt-4'>{list(notifications)}</TabsContent>
        <TabsContent value='unread' className='mt-4'>{list(unread)}</TabsContent>
        <TabsContent value='read' className='mt-4'>{list(read)}</TabsContent>
      </Tabs>
    </PageContainer>
  );
}
