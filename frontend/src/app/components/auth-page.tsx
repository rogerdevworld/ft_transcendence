import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Music2,
  UserRound,
} from "lucide-react";
import { Button, buttonVariants } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  loginWithCredentials,
  registerAccount,
  verifyTwoFactor,
  type AuthUser,
} from "@/lib/auth-api";

type AuthMode = "login" | "register" | "otp";

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

export function AuthPage({
  onAuthenticated,
}: {
  onAuthenticated: (user?: AuthUser) => void;
}) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isRegister = mode === "register";
  const oauthEnabled = mode !== "otp";

  function clearMessages() {
    setError(null);
    setNotice(null);
  }

  async function onLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      const response = await loginWithCredentials(email.trim(), password);
      setChallengeId(response.challenge_id);
      setMode("otp");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Error al iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  async function onRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      const response = await registerAccount({
        display_name: displayName.trim(),
        email: email.trim(),
        password,
      });

      if (response.access_token) {
        onAuthenticated(response.user);
        return;
      }

      if (response.challenge_id) {
        setChallengeId(response.challenge_id);
        setMode("otp");
        return;
      }

      setPassword("");
      setMode("login");
      setNotice("Cuenta creada. Ya puedes iniciar sesión con tu correo y contraseña.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Error al crear la cuenta.");
    } finally {
      setLoading(false);
    }
  }

  async function onOtpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearMessages();
    setLoading(true);

    try {
      const user = await verifyTwoFactor(challengeId, code.trim());
      onAuthenticated(user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Código 2FA inválido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid w-full max-w-5xl overflow-hidden rounded-xl border border-border/70 bg-card shadow-xl shadow-foreground/5 md:min-h-[620px] md:grid-cols-[0.9fr_1.1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground md:flex lg:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-28 size-96 rounded-full border border-current/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -bottom-16 size-72 rounded-full border border-current/10"
        />
        <div className="relative z-10 inline-flex w-fit items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary-foreground/10">
            <Music2 className="size-5" />
          </span>
          <span className="text-sm font-semibold tracking-[0.18em]">PLAIN / MEDIA</span>
        </div>

        <div className="relative z-10 max-w-sm">
          <div className="mb-6 flex h-16 items-end gap-1.5" aria-hidden="true">
            {[28, 44, 34, 58, 42, 64, 36, 52, 28, 46, 34, 60, 40, 28].map(
              (height, index) => (
                <span
                  key={index}
                  className="w-2 rounded-full bg-primary-foreground/75"
                  style={{ height }}
                />
              ),
            )}
          </div>
          <p className="mb-3 text-xs font-medium tracking-[0.2em] text-primary-foreground/65 uppercase">
            Tu espacio creativo
          </p>
          <h1 className="text-4xl leading-tight font-semibold tracking-tight lg:text-5xl">
            La música empieza aquí.
          </h1>
          <p className="mt-5 max-w-xs text-sm leading-6 text-primary-foreground/70">
            Entra para descubrir, crear y compartir música con la comunidad.
          </p>
        </div>

        <p className="relative z-10 text-xs text-primary-foreground/55">
          Hecho para quienes viven la música.
        </p>
      </section>

      <section className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-md">
          <div className="mb-8 md:hidden">
            <div className="inline-flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Music2 className="size-4" />
              </span>
              <span className="text-xs font-semibold tracking-[0.16em]">PLAIN / MEDIA</span>
            </div>
          </div>

          <div className="mb-7">
            <p className="mb-2 text-sm text-muted-foreground">Te damos la bienvenida</p>
            <h2 className="text-3xl font-semibold tracking-tight">
              {mode === "otp"
                ? "Verifica tu acceso"
                : isRegister
                  ? "Crea tu cuenta"
                  : "Inicia sesión"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {mode === "otp"
                ? "Introduce el código de 6 dígitos para continuar."
                : isRegister
                  ? "Regístrate para empezar a explorar PLAIN / MEDIA."
                  : "Accede a tu cuenta para continuar."}
            </p>
          </div>

          {oauthEnabled && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <a
                  href={`${API_BASE_URL}/auth/google`}
                  className={`${buttonVariants({ variant: "outline", size: "lg" })} h-11 gap-2`}
                >
                  <span
                    aria-hidden="true"
                    className="text-sm font-semibold text-muted-foreground"
                  >
                    G
                  </span>
                  <span>Google</span>
                </a>
                <a
                  href={`${API_BASE_URL}/auth/42`}
                  className={`${buttonVariants({ variant: "outline", size: "lg" })} h-11 gap-2`}
                >
                  <span className="flex size-5 items-center justify-center rounded-full bg-foreground text-[10px] leading-none font-bold text-background">
                    42
                  </span>
                  <span>42</span>
                </a>
              </div>

              <div className="my-6 flex items-center gap-4">
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">o continúa con tu correo</span>
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}

          {mode === "login" && (
            <form onSubmit={onLoginSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="client-login-email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nombre@ejemplo.com"
                    className="h-11 pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-login-password">Contraseña</Label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Tu contraseña"
                    className="h-11 pl-10"
                  />
                </div>
              </div>

              {notice && (
                <p role="status" className="text-sm text-muted-foreground">
                  {notice}
                </p>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={loading} className="h-11 w-full">
                {loading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Comprobando...
                  </>
                ) : (
                  <>
                    Iniciar sesión
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                className="h-11 w-full"
                onClick={() => {
                  setMode("register");
                  clearMessages();
                }}
              >
                ¿No tienes cuenta? Regístrate
              </Button>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={onRegisterSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="client-register-name">Nombre</Label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-register-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="Tu nombre"
                    className="h-11 pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-register-email">Correo electrónico</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-register-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nombre@ejemplo.com"
                    className="h-11 pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="client-register-password">Contraseña</Label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-register-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Al menos 6 caracteres"
                    className="h-11 pl-10"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={loading} className="h-11 w-full">
                {loading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Creando cuenta...
                  </>
                ) : (
                  <>
                    Crear cuenta
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                ¿Ya tienes cuenta?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    clearMessages();
                  }}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Inicia sesión
                </button>
              </p>
            </form>
          )}

          {mode === "otp" && (
            <form onSubmit={onOtpSubmit} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="client-otp-code">Código de verificación</Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="client-otp-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    className="h-11 pl-10 tracking-[0.25em]"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}

              <Button
                type="submit"
                disabled={loading || code.length !== 6}
                className="h-11 w-full"
              >
                {loading ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Verificando...
                  </>
                ) : (
                  <>
                    Verificar e iniciar sesión
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setMode("login");
                  setChallengeId("");
                  setCode("");
                  clearMessages();
                }}
                className="w-full text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
              >
                Volver atrás
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
