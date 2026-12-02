'use client';

import { useEffect, useState, type FormEvent } from 'react';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { jsonBody, musicRequest } from '@/lib/music-api';

type AdminUser = { id: number; display_name: string; email: string };
type DirectMessage = {
  id: number;
  sender_id: number;
  receiver_id: number;
  body: string;
  created_at: string;
};

export default function AdminChatPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userId, setUserId] = useState<number | null>(null);
  const [contactId, setContactId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadUsers() {
      try {
        const [current, allUsers] = await Promise.all([
          musicRequest<AdminUser>('/api/users/me'),
          musicRequest<AdminUser[]>('/api/admin/users')
        ]);
        if (!active) return;
        setUserId(current.id);
        const contacts = allUsers.filter((item) => item.id !== current.id);
        setUsers(contacts);
        setContactId((selected) => selected ?? contacts[0]?.id ?? null);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el chat.');
      }
    }
    void loadUsers();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (userId === null || contactId === null) return;
    let active = true;
    async function loadConversation() {
      try {
        const history = await musicRequest<DirectMessage[]>(
          `/api/dm/${userId}?with_user_id=${contactId}`
        );
        if (active) {
          setMessages(history);
          setError(null);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar la conversación.');
      }
    }
    void loadConversation();
    const timer = window.setInterval(() => void loadConversation(), 3000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [contactId, userId]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || contactId === null || userId === null) return;
    setSending(true);
    try {
      const message = await musicRequest<DirectMessage>(`/api/dm/${contactId}`, {
        method: 'POST',
        body: jsonBody({ sender_id: userId, body: draft.trim() })
      });
      setMessages((current) => [...current, message]);
      setDraft('');
      setError(null);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'No se pudo enviar el mensaje.');
    } finally {
      setSending(false);
    }
  }

  const selectedContact = users.find((item) => item.id === contactId);

  return (
    <PageContainer
      pageTitle='Chat'
      pageDescription='Mensajes directos persistidos en el backend.'
    >
      <Card className='flex min-h-[65vh] flex-col'>
        <CardHeader>
          <CardTitle>Conversaciones</CardTitle>
          <CardDescription>Los mensajes se actualizan automáticamente cada pocos segundos.</CardDescription>
        </CardHeader>
        <CardContent className='grid min-h-0 flex-1 gap-4 md:grid-cols-[240px_1fr]'>
          <nav className='grid content-start gap-2' aria-label='Usuarios'>
            {users.map((item) => (
              <Button
                key={item.id}
                type='button'
                variant={contactId === item.id ? 'default' : 'outline'}
                className='h-auto justify-start py-3 text-left'
                onClick={() => setContactId(item.id)}
              >
                <span className='grid min-w-0'>
                  <span className='truncate'>{item.display_name}</span>
                  <span className='text-muted-foreground truncate text-xs'>{item.email}</span>
                </span>
              </Button>
            ))}
            {!users.length && <p className='text-muted-foreground text-sm'>No hay otros usuarios.</p>}
          </nav>

          <section className='flex min-h-[50vh] min-w-0 flex-col rounded-lg border'>
            <header className='flex items-center justify-between border-b p-3'>
              <h2 className='font-semibold'>{selectedContact?.display_name ?? 'Selecciona un usuario'}</h2>
              {selectedContact && <Badge variant='outline'>ID {selectedContact.id}</Badge>}
            </header>
            <div className='flex-1 space-y-3 overflow-y-auto p-4' aria-live='polite'>
              {messages.map((message) => {
                const ownMessage = message.sender_id === userId;
                return (
                  <div key={message.id} className={`flex ${ownMessage ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-lg px-3 py-2 ${ownMessage ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                      <p className='whitespace-pre-wrap text-sm'>{message.body}</p>
                      <time className='mt-1 block text-[10px] opacity-70'>
                        {new Date(message.created_at).toLocaleString()}
                      </time>
                    </div>
                  </div>
                );
              })}
              {!messages.length && <p className='text-muted-foreground text-center text-sm'>Aún no hay mensajes.</p>}
              {error && <p role='alert' className='text-destructive text-sm'>{error}</p>}
            </div>
            <form onSubmit={sendMessage} className='flex gap-2 border-t p-3'>
              <Input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder='Escribe un mensaje…' disabled={contactId === null} />
              <Button type='submit' disabled={sending || contactId === null || !draft.trim()}>
                {sending ? 'Enviando…' : 'Enviar'}
              </Button>
            </form>
          </section>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
