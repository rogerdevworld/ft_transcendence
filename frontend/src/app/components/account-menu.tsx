import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  CircleUserRound,
  LogIn,
  LogOut,
  Mail,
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
import { UserProfile } from "@/app/components/user-profile";
import {
  clearSession,
  getCurrentUser,
  type AuthUser,
} from "@/lib/auth-api";

export function AccountMenu() {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [loginOpen, setLoginOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleProfileUpdated = useCallback((updatedUser: AuthUser) => {
    setUser(updatedUser);
  }, []);

  useEffect(() => {
    const syncSession = () => setUser(getCurrentUser());
    window.addEventListener("storage", syncSession);
    window.addEventListener("auth-session-changed", syncSession);
    return () => {
      window.removeEventListener("storage", syncSession);
      window.removeEventListener("auth-session-changed", syncSession);
    };
  }, []);

  const displayName = user?.display_name || user?.email || "Mi cuenta";
  const avatarUrl = user?.images?.[0]?.url;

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
            className="ml-1 grid size-9 place-items-center overflow-hidden rounded-full border border-foreground bg-foreground text-background transition-opacity hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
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
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={10} className="w-72 rounded-xl p-2">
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
              <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
                <CircleUserRound />
                Mi perfil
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

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="!fixed !inset-0 !left-0 !top-0 !z-[60] !grid !h-dvh !w-full !max-w-none !translate-x-0 !translate-y-0 !place-items-center !gap-0 !overflow-y-auto !rounded-none !border-0 !bg-background !p-5 !shadow-none sm:!p-10 [&>button]:!fixed [&>button]:!right-5 [&>button]:!top-5 [&>button]:!z-[70]">
          <div className="max-h-full w-full overflow-y-auto py-6">
            <UserProfile onProfileUpdated={handleProfileUpdated} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
