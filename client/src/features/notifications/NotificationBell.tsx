import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/format';
import { useMarkRead, useNotifications } from './notificationsApi';

/** PLUS-01: the bell with unread count; opening an item marks it read and goes to it. */
export function NotificationBell() {
  const me = useMe();
  const navigate = useNavigate();
  const { data } = useNotifications();
  const markRead = useMarkRead();
  const unread = data?.unread ?? 0;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="relative rounded-lg p-2 text-ink-muted hover:bg-canvas hover:text-ink"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute top-1 right-1 min-w-4 rounded-full bg-bad px-1 text-center text-[10px] leading-4 font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 w-[min(24rem,calc(100vw-1rem))] rounded-xl border border-line bg-card p-1 shadow-xl"
        >
          <div className="flex items-center justify-between px-3 py-2">
            <span className="font-semibold">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                className="text-xs text-accent hover:underline"
                onClick={() => markRead.mutate(undefined)}
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {(data?.items ?? []).length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-ink-muted">Nothing new.</p>
            )}
            {data?.items.map((item) => (
              <DropdownMenu.Item
                key={item.id}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-lg px-3 py-2 outline-none data-[highlighted]:bg-canvas',
                  !item.read && 'bg-accent/5',
                )}
                onSelect={() => {
                  if (!item.read) markRead.mutate([item.id]);
                  if (item.link) void navigate(item.link);
                }}
              >
                <span
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    item.read ? 'bg-transparent' : 'bg-accent',
                  )}
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{item.title}</span>
                  {item.body && <span className="block truncate text-xs text-ink-muted">{item.body}</span>}
                  <span className="block text-xs text-ink-muted">
                    {formatRelative(item.createdAt, me.timeZone)}
                  </span>
                </span>
              </DropdownMenu.Item>
            ))}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
