import KBar from '@/components/kbar';
import AppSidebar from '@/components/layout/app-sidebar';
import { AiChatDock } from '@/components/layout/ai-chat-dock';
import Header from '@/components/layout/header';
import { InfoSidebar } from '@/components/layout/info-sidebar';
import { InfobarProvider } from '@/components/ui/infobar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import type { CSSProperties } from 'react';
import { cookies } from 'next/headers';

type CurrentUserResponse = {
  role?: string;
};

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Administración de PLAIN / MEDIA.',
  robots: {
    index: false,
    follow: false
  }
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('access_token')?.value;
  if (!accessToken) redirect('/login');

  const apiBaseUrl = (
    process.env.INTERNAL_API_URL ??
    process.env.NEXT_PUBLIC_API_URL ??
    'http://localhost:3000/api'
  ).replace(/\/$/, '');
  const response = await fetch(`${apiBaseUrl}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store'
  });
  if (!response.ok) redirect('/login?reason=admin');

  const currentUser = (await response.json()) as CurrentUserResponse;
  if (currentUser.role?.toUpperCase() !== 'ADMIN') redirect('/login?reason=admin');

  const defaultOpen = cookieStore.get('sidebar_state')?.value === 'true';
  return (
    <KBar>
      <SidebarProvider
        defaultOpen={defaultOpen}
        className='h-dvh'
        style={{ '--sidebar-width-icon': '4.75rem' } as CSSProperties}
      >
        <a
          href='#main-content'
          className='bg-background ring-ring sr-only rounded-md px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:absolute focus:top-2 focus:start-2 focus:z-50 focus:ring-2'
        >
          Skip to content
        </a>
        <AppSidebar />
        <SidebarInset
          id='main-content'
          tabIndex={-1}
          className='min-h-0 min-w-0 overflow-hidden outline-none'
        >
          <Header />
          <InfobarProvider defaultOpen={false} className='min-h-0'>
            <div
              data-slot='page-scroller'
              className='flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto'
            >
              {children}
            </div>
            <InfoSidebar side='right' />
          </InfobarProvider>
        </SidebarInset>
        <AiChatDock />
      </SidebarProvider>
    </KBar>
  );
}
