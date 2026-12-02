import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import {
  fetchArtistDirectory,
  fetchConversation,
  getCurrentUser,
  fetchPublicUserById,
  sendDirectMessage,
  type ArtistDirectoryItem,
  type AuthUser,
  type DirectMessage,
} from "@/lib/auth-api";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function DirectMessagesPanel({ onClose, initialContactId }: { onClose: () => void; initialContactId?: number }) {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [contacts, setContacts] = useState<ArtistDirectoryItem[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<number | null>(initialContactId ?? null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contactsRetry, setContactsRetry] = useState(0);
  const [conversationRetry, setConversationRetry] = useState(0);
  const endOfMessagesRef = useRef<HTMLDivElement>(null);

  const selectedContact = useMemo(
    () => contacts.find((contact) => contact.id === selectedContactId) ?? null,
    [contacts, selectedContactId],
  );

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, selectedContactId]);

  useEffect(() => {
    const syncUser = () => setUser(getCurrentUser());
    window.addEventListener("auth-session-changed", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("auth-session-changed", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchArtistDirectory()
      .then(async (items) => {
        if (!active) return;
        let directory = items;
        if (initialContactId && !directory.some((item) => item.id === initialContactId)) {
          try {
            const profile = await fetchPublicUserById(initialContactId);
            directory = [...directory, {
              id: profile.id,
              slug: profile.public_slug ?? `user-${profile.id}`,
              display_name: profile.display_name,
              artist_bio: null,
              banner_image: null,
              images: profile.images,
              country: profile.country,
              creator_type: profile.role,
              followers_total: profile.followers_total,
              is_verified: false,
              allow_direct_messages: profile.allow_direct_messages,
            }];
          } catch {
            // The profile can still have an open conversation even if public details are unavailable.
          }
        }
        const available = user
          ? directory.filter((artist) => artist.id !== Number(user.id))
          : directory;
        setContacts(available);
        const savedContactId = user
          ? Number(localStorage.getItem(`music-room-dm-contact:${user.id}`))
          : NaN;
        setSelectedContactId((current) => {
          if (current !== null && available.some((artist) => artist.id === current)) return current;
          return initialContactId && available.some((artist) => artist.id === initialContactId)
            ? initialContactId
            : available.some((artist) => artist.id === savedContactId)
            ? savedContactId
            : available[0]?.id ?? null;
        });
      })
      .catch((loadError: unknown) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setLoadingContacts(false);
      });
    return () => {
      active = false;
    };
  }, [contactsRetry, initialContactId, user?.id]);

  useEffect(() => {
    if (user && selectedContactId !== null) {
      localStorage.setItem(`music-room-dm-contact:${user.id}`, String(selectedContactId));
    }
  }, [selectedContactId, user?.id]);

  useEffect(() => {
    if (!user || !selectedContactId) {
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    let active = true;
    let timer: number | undefined;
    const refresh = async () => {
      try {
        const history = await fetchConversation(Number(user.id), selectedContactId);
        if (active) {
          setMessages(history);
          setError(null);
          timer = window.setTimeout(() => void refresh(), 5_000);
        }
      } catch (loadError) {
        if (active) setError(errorMessage(loadError));
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    setLoadingMessages(true);
    void refresh();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [conversationRetry, user?.id, selectedContactId]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !selectedContact || !messageText.trim() || sending) return;

    setSending(true);
    setError(null);
    try {
      const sent = await sendDirectMessage(
        Number(user.id),
        selectedContact.id,
        messageText.trim(),
      );
      setMessages((current) => [...current, sent]);
      setMessageText("");
    } catch (sendError) {
      setError(errorMessage(sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="direct-messages-title"
      className="fixed bottom-[100px] right-4 z-50 flex h-[min(660px,calc(100dvh-120px))] w-[min(420px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-2xl shadow-black/30"
    >
      <header className="flex items-center gap-3 border-b border-border bg-card px-4 py-3.5">
        <div className="grid size-10 place-items-center rounded-xl bg-foreground text-background">
          <MessageCircle size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="direct-messages-title" className="text-sm font-semibold tracking-tight">Mensajes</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Conversación directa</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar mensajes"
          className="grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
        >
          <X size={17} />
        </button>
      </header>

      {!user ? (
        <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <MessageCircle size={25} className="mx-auto text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold">Inicia sesión para chatear</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Abre el menú de tu perfil para iniciar sesión y enviar mensajes.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex min-h-[76px] shrink-0 gap-2 overflow-x-auto border-b border-border px-3 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {loadingContacts ? (
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <LoaderCircle size={14} className="animate-spin" /> Cargando creadores…
              </span>
            ) : contacts.length === 0 ? (
              <span className="text-xs text-muted-foreground">No hay creadores disponibles.</span>
            ) : (
              contacts.map((contact) => (
                <button
                  type="button"
                  key={contact.id}
                  onClick={() => setSelectedContactId(contact.id)}
                  aria-pressed={selectedContactId === contact.id}
                  className={`flex w-[72px] shrink-0 flex-col items-center gap-1.5 rounded-xl px-1.5 py-1.5 text-[10px] transition ${
                    selectedContactId === contact.id
                      ? "bg-secondary text-foreground"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  }`}
                >
                  <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-semibold text-foreground">
                    {contact.images[0]?.url ? (
                      <img src={contact.images[0].url} alt="" className="size-full object-cover" />
                    ) : (
                      contact.display_name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="w-full truncate">{contact.display_name}</span>
                </button>
              ))
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-3 border-b border-border bg-card/60 px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-xs font-semibold">
                {selectedContact?.images[0]?.url ? (
                  <img src={selectedContact.images[0].url} alt="" className="size-full object-cover" />
                ) : selectedContact?.display_name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{selectedContact?.display_name ?? "Selecciona un creador"}</p>
              {selectedContact && (
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  {selectedContact.creator_type}
                </p>
              )}
              </div>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto bg-gradient-to-b from-secondary/30 via-background to-background p-4">
              {loadingMessages && messages.length === 0 ? (
                <p className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                  <LoaderCircle size={14} className="animate-spin" /> Cargando conversación…
                </p>
              ) : messages.length === 0 ? (
                <p className="mx-auto mt-8 max-w-[230px] rounded-2xl border border-dashed border-border bg-background/80 px-5 py-4 text-center text-xs leading-5 text-muted-foreground">
                  Aquí aparecerán tus mensajes. Escribe abajo para iniciar la conversación.
                </p>
              ) : (
                messages.map((message) => {
                  const isOwnMessage = message.sender_id === Number(user.id);
                  return (
                    <div
                      key={message.id}
                      className={`flex ${isOwnMessage ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                          isOwnMessage
                            ? "rounded-br-md bg-foreground text-background"
                            : "rounded-bl-md border border-border bg-card"
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words text-xs leading-5">{message.body}</p>
                        <time className={`mt-1 block text-right text-[9px] ${isOwnMessage ? "text-background/60" : "text-muted-foreground"}`}>
                          {new Date(message.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endOfMessagesRef} />
            </div>
            {error && (
              <div role="alert" className="flex items-center justify-between gap-3 border-t border-red-500/20 bg-red-500/5 px-4 py-2.5">
                <p className="text-xs leading-5 text-red-500">{error}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoadingContacts(true);
                    setLoadingMessages(true);
                    setContactsRetry((current) => current + 1);
                    setConversationRetry((current) => current + 1);
                  }}
                  disabled={loadingMessages || loadingContacts}
                  className="shrink-0 rounded-full border border-red-500/30 px-3 py-1 text-[10px] font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  Reintentar
                </button>
              </div>
            )}
            <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-border bg-card/70 p-3.5">
              <label htmlFor="direct-message-input" className="sr-only">Escribe un mensaje</label>
              <input
                id="direct-message-input"
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                disabled={!selectedContact || sending}
                maxLength={4000}
                placeholder="Escribe un mensaje…"
                className="h-11 min-w-0 flex-1 rounded-2xl border border-border bg-background px-4 text-sm outline-none transition focus:border-foreground focus:ring-2 focus:ring-foreground/10 disabled:opacity-50"
              />
              <button
                type="submit"
                aria-label="Enviar mensaje"
                disabled={!messageText.trim() || !selectedContact || sending}
                className="grid size-11 shrink-0 place-items-center rounded-2xl bg-foreground text-background transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? <LoaderCircle size={15} className="animate-spin" /> : <Send size={15} />}
              </button>
            </form>
          </div>
        </>
      )}
    </section>
  );
}
