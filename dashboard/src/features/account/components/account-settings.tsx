'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BadgeCheck, CircleUserRound, Settings2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api-client';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';

type AccountProfile = {
  id: number;
  email: string;
  display_name: string;
  role: string;
  subscription_plan: string;
  country: string | null;
  images: { url: string; width?: number | null; height?: number | null }[];
};

type AccountSection = 'profile' | 'settings';

async function responseError(response: Response, fallback: string): Promise<Error> {
  try {
    const body = (await response.json()) as { message?: string; error?: string };
    return new Error(body.message || body.error || `${fallback} (HTTP ${response.status})`);
  } catch {
    return new Error(`${fallback} (HTTP ${response.status})`);
  }
}

export function AccountSettings() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [country, setCountry] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [activeSection, setActiveSection] = useState<AccountSection>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (window.location.hash === '#settings') setActiveSection('settings');
  }, []);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await apiFetch('/api/users/me');
        if (!response.ok) throw await responseError(response, 'No se pudo cargar el perfil.');
        const user = (await response.json()) as AccountProfile;
        if (!active) return;
        setProfile(user);
        setDisplayName(user.display_name);
        setCountry(user.country ?? '');
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el perfil.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    if (!displayName.trim()) {
      setError('El nombre visible es obligatorio.');
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      let images = profile.images;
      if (avatarFile) {
        const formData = new FormData();
        formData.append('file', avatarFile);
        const uploadResponse = await apiFetch('/api/uploads/images', {
          method: 'POST',
          body: formData
        });
        if (!uploadResponse.ok) {
          throw await responseError(uploadResponse, 'No se pudo subir el avatar.');
        }
        const uploaded = (await uploadResponse.json()) as {
          image: AccountProfile['images'][number];
        };
        images = [uploaded.image];
      }

      const response = await apiFetch(`/api/users/${profile.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          display_name: displayName.trim(),
          country: country.trim(),
          ...(images ? { images } : {})
        })
      });
      if (!response.ok) throw await responseError(response, 'No se pudo guardar el perfil.');

      const updated = (await response.json()) as AccountProfile;
      setProfile(updated);
      setDisplayName(updated.display_name);
      setCountry(updated.country ?? '');
      setAvatarFile(null);
      localStorage.setItem('current_user', JSON.stringify(updated));
      window.dispatchEvent(new Event('auth-session-changed'));
      setNotice('El perfil se ha actualizado.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el perfil.');
    } finally {
      setSaving(false);
    }
  }

  const avatarUrl = profile?.images?.[0]?.url;

  return (
    <div className='grid min-w-0 gap-6 text-[#f5f5f2] lg:grid-cols-[200px_minmax(0,1fr)]'>
      <nav
        aria-label='Navegación de cuenta'
        className='flex gap-2 overflow-x-auto border-b border-white/15 pb-2 lg:flex-col lg:overflow-visible lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5'
      >
        {[
          { id: 'profile' as const, label: 'Perfil personal', Icon: UserRound },
          { id: 'settings' as const, label: 'Ajustes de cuenta', Icon: Settings2 }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type='button'
            onClick={() => setActiveSection(id)}
            aria-current={activeSection === id ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition ${
              activeSection === id
                ? 'bg-white text-black'
                : 'text-white/65 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>

      <div className='min-w-0'>
        {loading ? (
          <p className='rounded-xl border border-white/15 bg-[#101010] p-8 text-center text-sm text-white/60'>
            Cargando tu cuenta…
          </p>
        ) : error && !profile ? (
          <p
            role='alert'
            className='rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200'
          >
            {error}
          </p>
        ) : profile && activeSection === 'profile' ? (
          <div className='grid gap-5 xl:grid-cols-[minmax(220px,0.65fr)_minmax(0,1.35fr)]'>
            <div className='flex flex-col items-center justify-center rounded-xl border border-white/15 bg-[#101010] p-6 text-center'>
              <div className='mb-4 grid size-24 place-items-center overflow-hidden rounded-full border border-white/15 bg-[#1a1a1a]'>
                {avatarUrl ? (
                  <img src={avatarUrl} alt='Avatar actual' className='size-full object-cover' />
                ) : (
                  <CircleUserRound size={42} strokeWidth={1.2} />
                )}
              </div>
              <p className='max-w-full truncate text-sm font-semibold'>{displayName}</p>
              <p className='mt-1 text-xs text-white/55'>{profile.email}</p>
              <div className='mt-4 flex flex-wrap justify-center gap-2'>
                <span className='inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase text-white/75'>
                  <BadgeCheck size={12} />
                  {profile.role}
                </span>
                <span className='rounded-full border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase text-white/75'>
                  {profile.subscription_plan}
                </span>
              </div>
            </div>

            <form
              onSubmit={saveProfile}
              className='space-y-5 rounded-xl border border-white/15 bg-[#101010] p-5 md:p-6'
            >
              <div>
                <h2 className='text-base font-semibold'>Información personal</h2>
                <p className='mt-1 text-xs text-white/55'>Email, rol y plan son de solo lectura.</p>
              </div>
              <label className='block space-y-2 text-sm text-white/80'>
                <span>Nombre visible</span>
                <Input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  className='border-white/15 bg-[#1a1a1a] text-white'
                  maxLength={100}
                  required
                />
              </label>
              <label className='block space-y-2 text-sm text-white/80'>
                <span>País (código ISO)</span>
                <Input
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  className='border-white/15 bg-[#1a1a1a] text-white'
                  placeholder='ES'
                  maxLength={2}
                />
              </label>
              <label className='block space-y-2 text-sm text-white/80'>
                <span>Email</span>
                <Input
                  value={profile.email}
                  readOnly
                  disabled
                  className='border-white/10 bg-[#141414] text-white/45 disabled:opacity-100'
                />
              </label>
              <label className='block space-y-2 text-sm text-white/80'>
                <span>Avatar (JPEG, PNG o WebP; máximo 10 MB)</span>
                <Input
                  type='file'
                  accept='image/jpeg,image/png,image/webp'
                  className='border-white/15 bg-[#1a1a1a] text-white file:text-white'
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0] ?? null;
                    setAvatarFile(file);
                    setError(
                      file && file.size > 10 * 1024 * 1024
                        ? 'La imagen supera el límite de 10 MB.'
                        : null
                    );
                  }}
                />
                {avatarFile && (
                  <span className='block text-xs text-white/55'>{avatarFile.name}</span>
                )}
              </label>
              {error && (
                <p role='alert' className='text-sm text-red-300'>
                  {error}
                </p>
              )}
              {notice && (
                <p role='status' className='text-sm text-emerald-300'>
                  {notice}
                </p>
              )}
              <Button
                type='submit'
                disabled={saving || Boolean(avatarFile && avatarFile.size > 10 * 1024 * 1024)}
                className='bg-white text-black hover:bg-white/85'
              >
                {saving ? 'Guardando…' : 'Guardar perfil'}
              </Button>
            </form>
          </div>
        ) : profile ? (
          <section className='space-y-5'>
            <div>
              <p className='font-mono text-[10px] uppercase tracking-[0.2em] text-white/50'>
                Cuenta / Preferencias
              </p>
              <h2 className='mt-2 text-2xl font-semibold tracking-[-0.04em]'>Ajustes de cuenta</h2>
              <p className='mt-1 text-sm text-white/60'>
                Los datos de administración de la cuenta se muestran como solo lectura.
              </p>
            </div>
            <div className='divide-y divide-white/10 rounded-xl border border-white/15 bg-[#101010]'>
              {[
                ['Email', profile.email],
                ['Rol', profile.role],
                ['Plan', profile.subscription_plan],
                ['País', profile.country || 'Sin especificar'],
                ['ID de usuario', String(profile.id)]
              ].map(([label, value]) => (
                <div key={label} className='flex flex-wrap items-center justify-between gap-2 p-4'>
                  <span className='text-sm text-white/55'>{label}</span>
                  <span className='text-sm font-medium'>{value}</span>
                </div>
              ))}
              <div className='flex items-center justify-between gap-4 p-4'>
                <div>
                  <h3 className='text-sm font-medium'>Apariencia</h3>
                  <p className='mt-1 text-xs text-white/55'>Cambia entre el tema claro y oscuro.</p>
                </div>
                <ThemeModeToggle />
              </div>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
