'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  loginWithCredentials,
  registerAccount,
  verifyTwoFactor,
} from '@/lib/auth-api';

type Mode = 'login' | 'otp' | 'register';

export default function LoginPage() {
  const router = useRouter();

  const [mode, setMode] = useState<Mode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onLoginSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await loginWithCredentials({ email, password });
      setChallengeId(res.challenge_id);
      setMode('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  }

  async function onOtpSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      await verifyTwoFactor({
        challenge_id: challengeId,
        code: code.trim(),
      });
      router.replace('/overview');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código 2FA inválido');
    } finally {
      setLoading(false);
    }
  }

  async function onRegisterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const res = await registerAccount({
        display_name: displayName.trim(),
        email: email.trim(),
        password,
      });

      if (res.access_token) {
        router.replace('/overview');
        router.refresh();
        return;
      }

      if (res.challenge_id) {
        setChallengeId(res.challenge_id);
        setMode('otp');
        return;
      }

      setPassword('');
      setMode('login');
      setNotice('Cuenta creada. Ya puedes iniciar sesión con tu correo y contraseña.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear la cuenta');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className='flex min-h-dvh items-center justify-center bg-background p-4'>
      <div className='w-full max-w-sm rounded-lg border bg-card p-6 text-card-foreground shadow-sm'>
        <h1 className='mb-1 text-xl font-semibold'>
          {mode === 'register' ? 'Crear cuenta' : 'Admin Dashboard'}
        </h1>
        <p className='mb-6 text-sm text-muted-foreground'>
          {mode === 'login' && 'Introduce tus credenciales para recibir el código 2FA.'}
          {mode === 'otp' && 'Introduce el código de 6 dígitos para completar el acceso.'}
          {mode === 'register' && 'Registra un usuario nuevo en el sistema.'}
        </p>

        {mode === 'login' && (
          <form onSubmit={onLoginSubmit} className='space-y-4'>
            <div className='space-y-1.5'>
              <label htmlFor='login-email' className='block text-sm font-medium'>
                Correo
              </label>
              <input
                id='login-email'
                type='email'
                required
                autoComplete='email'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder='admin@ejemplo.com'
                className='w-full rounded-md border bg-background px-3 py-2 text-sm'
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='login-password' className='block text-sm font-medium'>
                Contraseña
              </label>
              <input
                id='login-password'
                type='password'
                required
                autoComplete='current-password'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder='••••••••'
                className='w-full rounded-md border bg-background px-3 py-2 text-sm'
              />
            </div>

            {notice && <p className='text-sm text-emerald-500'>{notice}</p>}
            {error && <p className='text-sm text-destructive'>{error}</p>}

            <button
              type='submit'
              disabled={loading}
              className='w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50'
            >
              {loading ? 'Comprobando...' : 'Continuar'}
            </button>

            <button
              type='button'
              disabled={loading}
              onClick={() => {
                setMode('register');
                setError(null);
                setNotice(null);
              }}
              className='w-full text-xs text-muted-foreground underline'
            >
              ¿No tienes cuenta? Crear cuenta
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={onRegisterSubmit} className='space-y-4'>
            <div className='space-y-1.5'>
              <label htmlFor='reg-name' className='block text-sm font-medium'>
                Nombre visible
              </label>
              <input
                id='reg-name'
                type='text'
                required
                autoComplete='name'
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder='Tu nombre'
                className='w-full rounded-md border bg-background px-3 py-2 text-sm'
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='reg-email' className='block text-sm font-medium'>
                Correo
              </label>
              <input
                id='reg-email'
                type='email'
                required
                autoComplete='email'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder='usuario@ejemplo.com'
                className='w-full rounded-md border bg-background px-3 py-2 text-sm'
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='reg-password' className='block text-sm font-medium'>
                Contraseña
              </label>
              <input
                id='reg-password'
                type='password'
                required
                minLength={6}
                autoComplete='new-password'
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder='••••••••'
                className='w-full rounded-md border bg-background px-3 py-2 text-sm'
              />
            </div>

            {error && <p className='text-sm text-destructive'>{error}</p>}

            <button
              type='submit'
              disabled={loading}
              className='w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50'
            >
              {loading ? 'Creando cuenta...' : 'Crear cuenta'}
            </button>

            <button
              type='button'
              disabled={loading}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className='w-full text-xs text-muted-foreground underline'
            >
              Ya tengo cuenta, iniciar sesión
            </button>
          </form>
        )}

        {mode === 'otp' && (
          <form onSubmit={onOtpSubmit} className='space-y-4'>
            <div className='space-y-1.5'>
              <label htmlFor='otp' className='block text-sm font-medium'>
                Código OTP
              </label>
              <input
                id='otp'
                type='text'
                inputMode='numeric'
                maxLength={6}
                required
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder='123456'
                className='w-full rounded-md border bg-background px-3 py-2 text-center tracking-widest text-sm'
              />
            </div>

            {error && <p className='text-sm text-destructive'>{error}</p>}

            <button
              type='submit'
              disabled={loading || code.trim().length < 6}
              className='w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50'
            >
              {loading ? 'Verificando...' : 'Iniciar sesión'}
            </button>

            <button
              type='button'
              disabled={loading}
              onClick={() => {
                setMode('login');
                setChallengeId('');
                setCode('');
                setError(null);
              }}
              className='w-full text-xs text-muted-foreground underline'
            >
              Volver atrás
            </button>
          </form>
        )}
      </div>
    </main>
  );
}