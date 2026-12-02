import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LoaderCircle, MessageCircle, Send, X } from "lucide-react";
import {
  fetchArtistDirectory,
  fetchConversation,
  getCurrentUser,
  sendDirectMessage,
  type ArtistDirectoryItem,
  type AuthUser,
  type DirectMessage,
} from "@/lib/auth-api";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ha ocurrido un error inesperado.";
}

export function DirectMessagesPanel({ onClose }: { onClose: () => void }) {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [contacts, setContacts] = useState<ArtistDirectoryItem[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageText, setMessageText] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedContact = useMemo(
    () => contacts.find((contact) => contact.id === selectedContactId) ?? null,
    [contacts, selectedContactId],
  );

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
      .then((items) => {
        if (!active) return;
        const available = user
          ? items.filter((artist) => artist.id !== Number(user.id))
          : items;
        setContacts(available);
        setSelectedContactId((current) => current ?? available[0]?.id ?? null);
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
  }, [user?.id]);

  useEffect(() => {
    if (!user || !selectedContactId) {
      setMessages([]);
      return;
    }

    let active = true;
    const refresh = async () => {
      try {
        const history = await fetchConversation(Number(user.id), selectedContactId);
        if (active) {
          setMessages(history);
          setError(null);
        }
      } catch (loadError) {
        if (active) setError(errorMessage(loadError));
      } finally {
        if (active) setLoadingMessages(false);
      }
    };

    setLoadingMessages(true);
    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 5_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [user?.id, selectedContactId]);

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
      className="fixed bottom-[100px] right-4 z-50 flex h-[min(620px,calc(100dvh-120px))] w-[min(400px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl"
    >
      <header className="flex items-center gap-3 border-b border-border p-4">
        <div className="grid size-9 place-items-center rounded-full bg-foreground text-background">
          <MessageCircle size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="direct-messages-title" className="text-sm font-semibold">Mensajes</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Chat directo con creadores</p>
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
          <div className="flex h-[72px] shrink-0 gap-2 overflow-x-auto border-b border-border p-3">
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
                  className={`flex w-[76px] shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-1 text-[10px] transition ${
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
            <div className="border-b border-border px-4 py-3">
              <p className="text-sm font-semibold">{selectedContact?.display_name ?? "Selecciona un creador"}</p>
              {selectedContact && (
                <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {selectedContact.creator_type}
                </p>
              )}
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {loadingMessages && messages.length === 0 ? (
                <p className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
                  <LoaderCircle size={14} className="animate-spin" /> Cargando conversación…
                </p>
              ) : messages.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Todavía no hay mensajes. Inicia la conversación.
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
                        className={`max-w-[85%] rounded-xl px-3 py-2 ${
                          isOwnMessage
                            ? "bg-foreground text-background"
                            : "border border-border bg-card"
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
            </div>
            {error && (
              <p role="alert" className="border-t border-red-500/20 px-4 py-2 text-[11px] text-red-500">
                {error}
              </p>
            )}
            <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-border p-3">
              <label htmlFor="direct-message-input" className="sr-only">Escribe un mensaje</label>
              <input
                id="direct-message-input"
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                disabled={!selectedContact || sending}
                maxLength={4000}
                placeholder="Escribe un mensaje…"
                className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-xs outline-none focus:border-foreground disabled:opacity-50"
              />
              <button
                type="submit"
                aria-label="Enviar mensaje"
                disabled={!messageText.trim() || !selectedContact || sending}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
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
