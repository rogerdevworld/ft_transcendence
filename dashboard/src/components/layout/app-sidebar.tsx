'use client';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
  useSidebar
} from '@/components/ui/sidebar';
import { navGroups } from '@/config/nav-config';
import { useFilteredNavGroups } from '@/hooks/use-nav';
import type { NavItem } from '@/types';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { apiFetch } from '@/lib/api-client';
import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Circle,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  ClipboardList,
  Code2,
  Command,
  FileText,
  Kanban,
  LayoutDashboard,
  LogIn,
  MessageSquare,
  Music2,
  Package,
  Palette,
  Settings2,
  Sparkles,
  Video,
  UsersRound,
  Plus,
  type LucideIcon
} from 'lucide-react';

type UserImage = {
  url: string;
};

type SidebarNotification = {
  kind: string;
  read_at: string | null;
};

type CurrentUserData = {
  id?: number;
  email?: string;
  display_name?: string;
  role?: string;
  subscription_plan?: string;
  images?: UserImage[];
};

const navigationIcons: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  product: Package,
  teams: UsersRound,
  kanban: Kanban,
  chat: MessageSquare,
  sparkles: Sparkles,
  forms: ClipboardList,
  code: Code2,
  palette: Palette,
  post: FileText,
  account: CircleUserRound,
  login: LogIn,
  logo: Command,
  music: Music2,
  video: Video,
  calendar: CalendarDays
};

export default function AppSidebar() {
  const pathname = usePathname();
  const filteredGroups = useFilteredNavGroups(navGroups);
  const [user, setUser] = useState<CurrentUserData | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState<SidebarNotification[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let active = true;
    const refreshNotifications = () => {
      if (!localStorage.getItem('access_token')) {
        setUnreadNotifications([]);
        return;
      }
      apiFetch('/api/notifications')
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Notifications returned ${res.status}`))))
        .then((items: SidebarNotification[]) => {
          if (active) setUnreadNotifications(items.filter((item) => !item.read_at));
        })
        .catch((error: unknown) => {
          if (active) console.error('Unable to load sidebar notifications:', error);
        });
    };

    const syncCachedUser = () => {
      const savedUser = localStorage.getItem('current_user');
      if (!savedUser) {
        setUser(null);
        return;
      }

      try {
        setUser(JSON.parse(savedUser));
      } catch {
        setUser(null);
      }
    };
    syncCachedUser();
    refreshNotifications();
    window.addEventListener('auth-session-changed', syncCachedUser);
    window.addEventListener('auth-session-changed', refreshNotifications);
    window.addEventListener('notifications-updated', refreshNotifications);
    const notificationInterval = window.setInterval(refreshNotifications, 45_000);

    const token = localStorage.getItem('access_token');
    if (token) {
      apiFetch('/api/users/me')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            setUser(data);
            localStorage.setItem('current_user', JSON.stringify(data));
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      window.clearInterval(notificationInterval);
      window.removeEventListener('auth-session-changed', syncCachedUser);
      window.removeEventListener('auth-session-changed', refreshNotifications);
      window.removeEventListener('notifications-updated', refreshNotifications);
    };
  }, []);

  const avatarUrl = user?.images?.[0]?.url;
  const headerTitle = user?.display_name || user?.email || 'Dashboard';
  const fallbackLetter = headerTitle.charAt(0).toUpperCase();
  const notificationTone = unreadNotifications.some((item) =>
    item.kind === 'APPROVAL_REQUIRED' || item.kind === 'APPROVAL_REJECTED'
  )
    ? 'bg-[var(--notification-approval)]'
    : unreadNotifications.some((item) => item.kind === 'MESSAGE')
      ? 'bg-[var(--notification-message)]'
      : unreadNotifications.length > 0
        ? 'bg-[var(--notification-success)]'
        : null;

  return (
    <Sidebar collapsible='icon'>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              render={<Link href='/' aria-label={headerTitle} />}
              tooltip={headerTitle}
              className='group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={headerTitle}
                  className='size-8 shrink-0 rounded-full object-cover'
                />
              ) : (
                <span className='bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold'>
                  {fallbackLetter}
                </span>
              )}
              <div className='grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden'>
                <span className='truncate font-semibold'>{headerTitle}</span>
                {user?.email && (
                  <span className='text-muted-foreground truncate text-xs'>{user.email}</span>
                )}
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className='overflow-x-hidden'>
        {filteredGroups.map((group) => (
          <SidebarGroup key={group.label || 'ungrouped'} className='py-0'>
            {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
            <SidebarMenu>
              {group.items.map((item) => (
                <NavMainItem key={item.title} item={item} pathname={pathname} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<Link href='/calendar?new=1' aria-label='Añadir evento' />}
              tooltip='Añadir evento'
              className='group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
            >
              <Plus className='!size-5 shrink-0' strokeWidth={1.75} />
              <span className='group-data-[collapsible=icon]:hidden'>Añadir evento</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size='lg'
                    tooltip='Account'
                    className='data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
                  />
                }
              >
                <span className='relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-sidebar-accent'>
                  {avatarUrl ? (
                    <img src={avatarUrl} alt='' className='size-full object-cover' />
                  ) : (
                    <span className='text-xs font-semibold'>{fallbackLetter}</span>
                  )}
                  {notificationTone && (
                    <span
                      aria-label={`${unreadNotifications.length} notifications pending`}
                      className={`absolute top-0 right-0 size-2.5 rounded-full ring-2 ring-sidebar ${notificationTone}`}
                    />
                  )}
                </span>
                <span className='truncate group-data-[collapsible=icon]:hidden'>
                  {user?.display_name || user?.email || 'Account'}
                </span>
                <ChevronDown className='ml-auto size-4 group-data-[collapsible=icon]:hidden' />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className='dark w-(--anchor-width) min-w-56 rounded-lg border-white/15 bg-[#090909] text-[#f5f5f2]'
                side='bottom'
                align='end'
                sideOffset={4}
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel className='p-0 font-normal'>
                    <div className='flex flex-col gap-1 px-2 py-2'>
                      <span className='truncate text-sm font-medium text-white'>
                        {user?.display_name || user?.email || 'Admin account'}
                      </span>
                      {user?.email && (
                        <span className='truncate text-xs text-white/55'>{user.email}</span>
                      )}
                      <span className='text-[10px] uppercase tracking-wider text-white/45'>
                        {[user?.role, user?.subscription_plan].filter(Boolean).join(' · ') ||
                          'ADMIN'}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem render={<Link href='/account' aria-label='My profile' />}>
                    <CircleUserRound className='mr-2 size-4' strokeWidth={1.75} />
                    My profile
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    render={<Link href='/account#settings' aria-label='Account settings' />}
                  >
                    <Settings2 className='mr-2 size-4' strokeWidth={1.75} />
                    Account settings
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href='/notifications' aria-label='Notifications' />}>
                    <Circle className={`mr-2 size-4 ${notificationTone ?? 'text-muted-foreground'}`} strokeWidth={2.5} />
                    Notifications
                    {unreadNotifications.length > 0 && (
                      <span className='ml-auto text-xs text-white/55'>{unreadNotifications.length}</span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href='/chat' aria-label='Chat' />}>
                    <MessageSquare className='mr-2 size-4' strokeWidth={1.75} />
                    Chat
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href='/calendar' aria-label='Calendar' />}>
                    <CalendarDays className='mr-2 size-4' strokeWidth={1.75} />
                    Calendar
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function isActivePath(pathname: string, url: string) {
  return pathname === url || (url !== '/' && pathname.startsWith(`${url}/`));
}

function NavMainItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const { state, isMobile } = useSidebar();
  const Icon = item.icon ? (navigationIcons[item.icon] ?? Command) : Command;
  const children = item.items ?? [];

  if (children.length === 0) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          render={<Link href={item.url} aria-label={item.title} />}
          tooltip={item.title}
          isActive={pathname === item.url}
          className='group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
        >
          <Icon className='!size-5 shrink-0' strokeWidth={1.75} />
          <span className='group-data-[collapsible=icon]:hidden'>{item.title}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  const hasActiveChild = children.some((child) => isActivePath(pathname, child.url));

  // The icon rail hides sub-items, so a group opens its links in a menu to the right instead
  if (state === 'collapsed' && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                tooltip={item.title}
                isActive={hasActiveChild}
                className='data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
              />
            }
          >
            <Icon className='!size-5 shrink-0' strokeWidth={1.75} />
            <span className='group-data-[collapsible=icon]:hidden'>{item.title}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side='right'
            align='start'
            sideOffset={8}
            className='w-auto min-w-48'
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {children.map((child) => {
                const ChildIcon = child.icon ? navigationIcons[child.icon] : null;
                const active = isActivePath(pathname, child.url);
                return (
                  <DropdownMenuItem
                    key={child.title}
                    render={
                      <Link
                        href={child.url}
                        aria-label={child.title}
                        aria-current={active ? 'page' : undefined}
                      />
                    }
                    className={active ? 'bg-accent text-accent-foreground font-medium' : undefined}
                  >
                    {ChildIcon && <ChildIcon className='mr-2 size-4' strokeWidth={1.75} />}
                    {child.title}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <Collapsible defaultOpen={item.isActive || hasActiveChild} render={<SidebarMenuItem />}>
      <CollapsibleTrigger
        render={
          <SidebarMenuButton
            tooltip={item.title}
            isActive={pathname === item.url}
            className='group/collapsible group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:mx-auto! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:rounded-full! group-data-[collapsible=icon]:p-0!'
          />
        }
      >
        {item.icon && <Icon className='!size-5 shrink-0' strokeWidth={1.75} />}
        <span className='group-data-[collapsible=icon]:hidden'>{item.title}</span>
        <ChevronRight className='ml-auto transition-transform duration-200 group-data-panel-open/collapsible:rotate-90 group-data-[collapsible=icon]:hidden' />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub>
          {children.map((child) => (
            <SidebarMenuSubItem key={child.title}>
              <SidebarMenuSubButton
                render={<Link href={child.url} aria-label={child.title} />}
                isActive={pathname === child.url}
              >
                <span>{child.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  );
}
