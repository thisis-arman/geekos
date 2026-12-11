/**
 * The sidebar. Each entry appears for the roles listed (all when omitted). New screens are
 * added here and in router.tsx.
 */
import { type Role } from '@geekos/shared';
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  Clock,
  Gauge,
  Inbox,
  LayoutGrid,
  LineChart,
  ListChecks,
  Plane,
  type LucideIcon,
  Settings,
  Sun,
  Target,
  Users,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/command', label: 'Command Center', icon: Gauge, roles: ['owner', 'admin', 'lead'] },
  { path: '/', label: 'My Day', icon: Sun },
  { path: '/tasks', label: 'Tasks', icon: ListChecks },
  { path: '/time', label: 'My time', icon: Clock },
  { path: '/boards', label: 'Boards', icon: LayoutGrid },
  { path: '/review', label: 'Needs your call', icon: Inbox },
  { path: '/checkin', label: 'Check-in', icon: CalendarCheck },
  { path: '/leave', label: 'Leave', icon: Plane },
  { path: '/library', label: 'Library', icon: BookOpen },
  { path: '/leads', label: 'Leads', icon: Target },
  { path: '/sites', label: 'Site numbers', icon: LineChart },
  { path: '/reports', label: 'Reports', icon: BarChart3, roles: ['owner', 'admin', 'lead'] },
  { path: '/people', label: 'People', icon: Users },
  { path: '/settings', label: 'Settings', icon: Settings, roles: ['owner', 'admin'] },
];

/** Screens built so far; the rest of NAV_ITEMS appears as each checkpoint lands. */
export const BUILT_PATHS = new Set([
  '/command',
  '/',
  '/tasks',
  '/time',
  '/boards',
  '/review',
  '/checkin',
  '/leave',
  '/library',
  '/leads',
  '/sites',
  '/people',
  '/reports',
  '/settings',
]);
