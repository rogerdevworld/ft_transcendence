import { NavGroup } from '@/types';

/**
 * Navigation configuration with RBAC support
 *
 * This configuration is used for both the sidebar navigation and Cmd+K bar.
 * Items are organized into groups, each rendered with a SidebarGroupLabel.
 *
 * RBAC Access Control:
 * Each navigation item can have an `access` property that controls visibility
 * based on permissions, plans, features, roles, and organization context.
 *
 * Examples:
 *
 * 1. Require organization:
 *    access: { requireOrg: true }
 *
 * 2. Require specific permission:
 *    access: { requireOrg: true, permission: 'org:teams:manage' }
 *
 * 3. Require specific plan:
 *    access: { plan: 'pro' }
 *
 * 4. Require specific feature:
 *    access: { feature: 'premium_access' }
 *
 * 5. Require specific role:
 *    access: { role: 'admin' }
 *
 * 6. Multiple conditions (all must be true):
 *    access: { requireOrg: true, permission: 'org:teams:manage', plan: 'pro' }
 *
 * Note: The `visible` function is deprecated but still supported for backward compatibility.
 * Use the `access` property for new items.
 */
export const navGroups: NavGroup[] = [
  {
    label: 'Principal',
    items: [
      {
        title: 'Panel principal',
        url: '/',
        icon: 'dashboard',
        isActive: false,
        shortcut: ['d', 'd'],
        items: []
      },
      {
        title: 'Users',
        url: '/users',
        icon: 'teams',
        isActive: false,
        shortcut: ['u', 'u'],
        items: []
      },
      {
        title: 'Artists & creators',
        url: '/artists',
        icon: 'music',
        isActive: false,
        items: []
      },
      {
        title: 'Asistente IA',
        url: '/ai-chat',
        icon: 'sparkles',
        isActive: false,
        items: []
      },
      {
        title: 'Calendar',
        url: '/calendar',
        icon: 'calendar',
        isActive: false,
        items: []
      },
      {
        title: 'Kanban',
        url: '/kanban',
        icon: 'kanban',
        shortcut: ['k', 'k'],
        isActive: false,
        items: []
      },
    ]
  },
  {
    label: 'Platform',
    items: [
      {
        title: 'Music',
        url: '/music',
        icon: 'music',
        isActive: false,
        items: [
          { title: 'Tracks', url: '/music#content', icon: 'product' },
          { title: 'Artists', url: '/music#creators', icon: 'teams' }
        ]
      },
      {
        title: 'Podcasts',
        url: '/podcasts',
        icon: 'music',
        isActive: false,
        items: [
          { title: 'Episodes', url: '/podcasts#content', icon: 'product' },
          { title: 'Creators', url: '/podcasts#creators', icon: 'teams' }
        ]
      },
      {
        title: 'Videos',
        url: '/videos',
        icon: 'video',
        isActive: false,
        items: [
          { title: 'Library', url: '/videos#content', icon: 'product' },
          { title: 'Creators', url: '/videos#creators', icon: 'teams' }
        ]
      },
      {
        title: 'Audiobooks',
        url: '/audiobooks',
        icon: 'post',
        isActive: false,
        items: [
          { title: 'Library', url: '/audiobooks#content', icon: 'product' },
          { title: 'Creators', url: '/audiobooks#creators', icon: 'teams' }
        ]
      },
      {
        title: 'Live',
        url: '/live',
        icon: 'video',
        isActive: false,
        items: []
      }
    ]
  },
  {
    label: 'Support',
    items: [
      {
        title: 'Support tickets',
        url: '/support',
        icon: 'chat',
        items: [
          { title: 'Inbox', url: '/support#inbox', icon: 'chat' },
          { title: 'Metrics', url: '/support#stats', icon: 'dashboard' },
          { title: 'Resolved', url: '/support#resolved-tickets', icon: 'check' }
        ]
      }
    ]
  },
  {
    label: 'Documentation',
    items: [
      {
        title: 'Doc',
        url: '#',
        icon: 'post',
        items: [
          {
            title: 'User guide',
            url: '/documentation',
            icon: 'post'
          },
          {
            title: 'API',
            url: '/api',
            icon: 'code'
          }
        ]
      }
    ]
  },
];
