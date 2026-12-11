import { LogOut, Menu as MenuIcon, UserRound } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import * as RadixDialog from '@radix-ui/react-dialog';
import { Avatar } from '@/components/ui/Layout';
import { Menu } from '@/components/ui/Menu';
import { useLogout } from '@/features/auth/authApi';
import { useReviewInbox } from '@/features/review/reviewApi';
import { useBoot, useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { BUILT_PATHS, NAV_ITEMS } from './navigation';

/** Extra blocks for the sidebar (e.g. the running timer card), registered by features. */
export function AppShell({
  sidebarExtra,
  topBarExtra,
}: {
  sidebarExtra?: ReactNode;
  topBarExtra?: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const boot = useBoot();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh print:!hidden flex-col border-r border-line bg-card lg:flex">
        <Sidebar companyName={boot.settings.name} extra={sidebarExtra} />
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex print:hidden h-14 items-center gap-2 border-b border-line bg-card/95 px-3 backdrop-blur lg:px-8">
          <RadixDialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <RadixDialog.Trigger className="rounded-lg p-2 hover:bg-canvas lg:hidden" aria-label="Open menu">
              <MenuIcon className="size-5" />
            </RadixDialog.Trigger>
            <RadixDialog.Portal>
              <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
              <RadixDialog.Content
                className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-card shadow-xl"
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest('a')) setMenuOpen(false);
                }}
              >
                <RadixDialog.Title className="sr-only">Menu</RadixDialog.Title>
                <RadixDialog.Description className="sr-only">Go to another screen</RadixDialog.Description>
                <Sidebar companyName={boot.settings.name} extra={sidebarExtra} />
              </RadixDialog.Content>
            </RadixDialog.Portal>
          </RadixDialog.Root>
          <span className="font-bold lg:hidden">GeekOS</span>
          <div className="ml-auto flex items-center gap-2">{topBarExtra}</div>
        </header>

        <main className="min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ companyName, extra }: { companyName: string; extra?: ReactNode }) {
  const me = useMe();
  const items = NAV_ITEMS.filter(
    (item) => BUILT_PATHS.has(item.path) && (!item.roles || item.roles.includes(me.role)),
  );
  return (
    <>
      <div className="flex items-center gap-2 px-5 py-5">
        <span className="flex size-8 items-center justify-center rounded-xl bg-accent font-bold text-white">
          G
        </span>
        <div className="leading-tight">
          <p className="font-bold">GeekOS</p>
          <p className="text-xs text-ink-muted">{companyName}</p>
        </div>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium',
                isActive ? 'bg-accent-soft text-accent' : 'text-ink-soft hover:bg-canvas hover:text-ink',
              )
            }
          >
            <item.icon className="size-4.5" aria-hidden />
            <span className="flex-1">{item.label}</span>
            {item.path === '/review' && <ReviewBadge />}
          </NavLink>
        ))}
      </nav>
      {extra && <div className="px-3 pb-3">{extra}</div>}
      <AccountMenu />
    </>
  );
}

/** REV-01: the number of decisions waiting, next to "Needs your call". */
function ReviewBadge() {
  const count = useReviewInbox().data?.length ?? 0;
  if (count === 0) return null;
  return <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-white">{count}</span>;
}

function AccountMenu() {
  const me = useMe();
  const navigate = useNavigate();
  const logout = useLogout();
  const signOut = async () => {
    await logout.mutateAsync(false).catch(() => undefined);
    await navigate('/login', { replace: true });
  };
  return (
    <div className="border-t border-line p-3">
      <Menu
        align="start"
        trigger={
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-canvas"
          >
            <Avatar initials={me.initials} name={me.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{me.name}</span>
              <span className="block truncate text-xs text-ink-muted capitalize">{me.role}</span>
            </span>
          </button>
        }
        items={[
          {
            label: 'Account',
            icon: <UserRound className="size-4" />,
            onSelect: () => void navigate('/account'),
          },
          { label: 'Sign out', icon: <LogOut className="size-4" />, onSelect: () => void signOut() },
        ]}
      />
    </div>
  );
}
