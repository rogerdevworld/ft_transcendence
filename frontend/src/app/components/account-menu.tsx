import { useEffect, useState } from "react";
import {
  BadgeCheck,
  CircleUserRound,
  LogIn,
  LogOut,
  Mail,
  Circle,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/app/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
} from "@/app/components/ui/dialog";
import { AuthPage } from "@/app/components/auth-page";
import {
  clearSession,
  fetchMyNotifications,
  getCurrentUser,
  type AppNotification,
  type AuthUser,
} from "@/lib/auth-api";

export function AccountMenu({
  onOpenProfile,
  onOpenNotifications,
}: {
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
}) {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [loginOpen, setLoginOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    const syncSession = () => setUser(getCurrentUser());
    window.addEventListener("storage", syncSession);
    window.addEventListener("auth-session-changed", syncSession);
    return () => {
      window.removeEventListener("storage", syncSession);
      window.removeEventListener("auth-session-changed", syncSession);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }

    let active = true;
    const refresh = () => {
      void fetchMyNotifications()
        .then((items) => {
          if (active) setNotifications(items);
        })
        .catch((error: unknown) => {
          console.error("Unable to load account notifications:", error);
        });
    };
    refresh();
    const intervalId = window.setInterval(refresh, 45_000);
    window.addEventListener("notifications-updated", refresh);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener("notifications-updated", refresh);
    };
  }, [user]);

  const displayName = user?.display_name || user?.email || "Mi cuenta";
  const avatarUrl = user?.images?.[0]?.url;
  const unreadNotifications = notifications.filter((item) => !item.read_at);
  const notificationTone = unreadNotifications.some((item) => item.kind === "APPROVAL_REQUIRED" || item.kind === "APPROVAL_REJECTED")
    ? "bg-red-500"
    : unreadNotifications.some((item) => item.kind === "MESSAGE")
      ? "bg-sky-500"
      : unreadNotifications.length > 0
        ? "bg-emerald-500"
        : null;

  function signOut() {
    clearSession();
    setUser(null);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={user ? `Cuenta de ${displayName}` : "Iniciar sesión"}
            title={user ? displayName : "Cuenta"}
            className="relative ml-1 grid size-9 place-items-center overflow-hidden rounded-full border border-foreground bg-foreground text-background transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="size-full object-cover" />
            ) : user ? (
              <span className="font-[DM_Mono] text-xs font-medium">
                {displayName.charAt(0).toUpperCase()}
              </span>
            ) : (
              <CircleUserRound size={20} />
            )}
            {notificationTone && (
              <span
                aria-label={`${unreadNotifications.length} notificaciones sin leer`}
                className={`absolute top-0 right-0 size-2.5 rounded-full ring-2 ring-background ${notificationTone}`}
              />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          className="dark w-72 rounded-xl border-white/15 bg-[#090909] p-2 text-[#f5f5f2]"
        >
          <DropdownMenuLabel className="px-2 py-2 font-normal">
            {user ? (
              <div className="flex items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-foreground">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="size-full object-cover" />
                  ) : (
                    <span className="font-[DM_Mono] text-sm">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                  {user.email && (
                    <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <Mail size={12} />
                      {user.email}
                    </p>
                  )}
                  {user.role && (
                    <p className="mt-1 flex items-center gap-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <BadgeCheck size={12} />
                      {user.role}
                    </p>
                  )}
                  {user.subscription_plan && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Plan {user.subscription_plan}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-foreground">Tu perfil</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Inicia sesión para gestionar tu cuenta personal.
                </p>
              </div>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {user ? (
            <>
              <DropdownMenuItem onSelect={onOpenProfile}>
                <CircleUserRound />
                Mi perfil
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  onOpenNotifications();
                }}
              >
                <Circle className={notificationTone ?? "text-muted-foreground"} />
                Notificaciones
                {unreadNotifications.length > 0 && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {unreadNotifications.length}
                  </span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  signOut();
                }}
                className="text-destructive focus:text-destructive"
              >
                <LogOut />
                Cerrar sesión
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem
              onSelect={(event) => {
                event.preventDefault();
                setLoginOpen(true);
              }}
            >
              <LogIn />
              Iniciar sesión
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
        <DialogContent className="!fixed !inset-0 !left-0 !top-0 !z-[60] !grid !h-dvh !w-full !max-w-none !translate-x-0 !translate-y-0 !place-items-center !gap-0 !overflow-y-auto !rounded-none !border-0 !bg-muted/40 !p-4 !shadow-none sm:!p-8 [&>button]:!fixed [&>button]:!right-5 [&>button]:!top-5 [&>button]:!z-[70]">
          <AuthPage
            onAuthenticated={(authenticatedUser) => {
              setUser(authenticatedUser ?? getCurrentUser());
              setLoginOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>

    </>
  );
}
