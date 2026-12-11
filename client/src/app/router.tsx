/**
 * Every screen is registered here. Screens load on demand (code splitting) so the first
 * page stays small (NFR-04).
 */
import { createBrowserRouter, type RouteObject } from 'react-router';
import { RequireSession } from './RequireSession';
import { RouteError } from './RouteError';

/** Loads a named page component only when its route is opened. */
function page<T, K extends keyof T>(load: () => Promise<T>, name: K): RouteObject['lazy'] {
  return async () => ({ Component: (await load())[name] as React.ComponentType });
}

export const router = createBrowserRouter([
  { path: '/login', lazy: page(() => import('@/features/auth/LoginPage'), 'LoginPage') },
  {
    path: '/forgot-password',
    lazy: page(() => import('@/features/auth/PasswordResetPages'), 'ForgotPasswordPage'),
  },
  {
    path: '/reset-password',
    lazy: page(() => import('@/features/auth/PasswordResetPages'), 'ResetPasswordPage'),
  },
  { path: '/wall/:token', lazy: page(() => import('@/features/insight/WallPages'), 'PublicWallPage') },
  { path: '/setup', lazy: page(() => import('@/features/auth/SetupPage'), 'SetupPage') },
  {
    path: '/',
    element: <RequireSession />,
    errorElement: <RouteError />,
    children: [
      { index: true, lazy: page(() => import('@/features/day/MyDayPage'), 'MyDayPage') },
      { path: 'status', lazy: page(() => import('@/features/home/HomePage'), 'HomePage') },
      { path: 'account', lazy: page(() => import('@/features/auth/AccountPage'), 'AccountPage') },
      { path: 'tasks', lazy: page(() => import('@/features/tasks/TasksPage'), 'TasksPage') },
      { path: 'tasks/:id', lazy: page(() => import('@/features/tasks/TaskPage'), 'TaskPage') },
      { path: 'boards', lazy: page(() => import('@/features/boards/BoardPage'), 'BoardsIndex') },
      { path: 'boards/:departmentId', lazy: page(() => import('@/features/boards/BoardPage'), 'BoardPage') },
      { path: 'review', lazy: page(() => import('@/features/review/ReviewPage'), 'ReviewPage') },
      { path: 'checkin', lazy: page(() => import('@/features/checkins/CheckinPage'), 'CheckinPage') },
      { path: 'leave', lazy: page(() => import('@/features/leave/LeavePage'), 'LeavePage') },
      { path: 'library', lazy: page(() => import('@/features/library/LibraryPage'), 'LibraryPage') },
      { path: 'library/sops/:id', lazy: page(() => import('@/features/library/SopPage'), 'SopPage') },
      {
        path: 'command',
        lazy: page(() => import('@/features/insight/CommandCenterPage'), 'CommandCenterPage'),
      },
      { path: 'wall', lazy: page(() => import('@/features/insight/WallPages'), 'WallPage') },
      { path: 'reports', lazy: page(() => import('@/features/insight/ReportsPage'), 'ReportsPage') },
      {
        path: 'reports/client/:siteId',
        lazy: page(() => import('@/features/insight/ClientReportPage'), 'ClientReportPage'),
      },
      { path: 'sites', lazy: page(() => import('@/features/sites/SiteNumbersPage'), 'SiteNumbersPage') },
      { path: 'sites/:id', lazy: page(() => import('@/features/sites/SitePage'), 'SitePage') },
      { path: 'leads', lazy: page(() => import('@/features/leads/LeadsPage'), 'LeadsPage') },
      { path: 'people/:id', lazy: page(() => import('@/features/people/PersonPage'), 'PersonPage') },
      { path: 'time', lazy: page(() => import('@/features/time/MyTimePage'), 'MyTimePage') },
      { path: 'people', lazy: page(() => import('@/features/people/PeoplePage'), 'PeoplePage') },
      { path: 'settings', lazy: page(() => import('@/features/settings/SettingsPage'), 'SettingsPage') },
      { path: '*', lazy: page(() => import('./NotFoundPage'), 'NotFoundPage') },
    ],
  },
]);
