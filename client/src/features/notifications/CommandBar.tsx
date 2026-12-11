import { type SearchHit } from '@geekos/shared';
import * as RadixDialog from '@radix-ui/react-dialog';
import { Play, Plus, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { BUILT_PATHS, NAV_ITEMS } from '@/app/navigation';
import { TaskFormDialog } from '@/features/tasks/TaskFormDialog';
import { useStartTimer } from '@/features/time/timeApi';
import { useMe } from '@/lib/boot';
import { cn } from '@/lib/cn';
import { toastError } from '@/lib/forms';
import { useSearch } from './notificationsApi';

interface Command {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  run: () => void;
  /** A second action on the same row, e.g. start a timer on a task. */
  extra?: { label: string; run: () => void };
}

const KIND_GROUPS: Record<SearchHit['kind'], string> = {
  task: 'Tasks',
  person: 'People',
  site: 'Sites',
  sop: 'SOPs',
  note: 'Notes',
  lead: 'Leads',
};

/** PLUS-03: Ctrl+K / ⌘K search and command bar. */
export function CommandBar() {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-sm text-ink-muted hover:bg-canvas"
        aria-label="Search and commands"
      >
        <Search className="size-4" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="hidden rounded border border-line px-1 text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      <RadixDialog.Root open={open} onOpenChange={setOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
          <RadixDialog.Content className="fixed top-[10vh] left-1/2 z-50 w-[min(40rem,calc(100vw-1rem))] -translate-x-1/2 overflow-hidden rounded-card bg-card shadow-xl">
            <RadixDialog.Title className="sr-only">Search and commands</RadixDialog.Title>
            <RadixDialog.Description className="sr-only">
              Type to find tasks, people and sites, or run a command.
            </RadixDialog.Description>
            {open && (
              <Palette
                onClose={() => setOpen(false)}
                onNewTask={() => {
                  setOpen(false);
                  setCreating(true);
                }}
              />
            )}
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
      {creating && <TaskFormDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function Palette({ onClose, onNewTask }: { onClose: () => void; onNewTask: () => void }) {
  const me = useMe();
  const navigate = useNavigate();
  const startTimer = useStartTimer();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const hits = useSearch(q);

  const commands = useMemo<Command[]>(() => {
    const go = (path: string) => () => {
      onClose();
      void navigate(path);
    };
    const text = q.trim().toLowerCase();
    const pages = NAV_ITEMS.filter(
      (item) =>
        BUILT_PATHS.has(item.path) &&
        (!item.roles || item.roles.includes(me.role)) &&
        item.label.toLowerCase().includes(text),
    ).map((item) => ({ id: `page:${item.path}`, group: 'Go to', title: item.label, run: go(item.path) }));
    const actions: Command[] =
      'new task'.includes(text) || text.startsWith('new')
        ? [{ id: 'new-task', group: 'Actions', title: 'New task', run: onNewTask }]
        : [];
    const found =
      text.length >= 2
        ? (hits.data ?? []).map<Command>((hit) => ({
            id: `${hit.kind}:${hit.id}`,
            group: KIND_GROUPS[hit.kind],
            title: hit.title,
            subtitle: hit.subtitle,
            run: go(hit.link),
            ...(hit.kind === 'task'
              ? {
                  extra: {
                    label: 'Start timer',
                    run: () =>
                      startTimer.mutate(
                        { taskId: hit.id },
                        {
                          onSuccess: () => {
                            toast.success(`Timer started on ${hit.title}`);
                            onClose();
                          },
                          onError: toastError,
                        },
                      ),
                  },
                }
              : {}),
          }))
        : [];
    return [...actions, ...found, ...pages];
  }, [q, hits.data, me.role, navigate, onClose, onNewTask, startTimer]);

  const selected = Math.min(active, Math.max(0, commands.length - 1));
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line px-4">
        <Search className="size-4 text-ink-muted" />
        <input
          autoFocus
          role="combobox"
          aria-label="Search or run a command"
          aria-expanded
          aria-controls="command-results"
          aria-activedescendant={commands[selected] ? `cmd-${selected}` : undefined}
          className="h-12 flex-1 bg-transparent text-base outline-none"
          placeholder="Find a task, person or site, or type a command…"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((selected + 1) % Math.max(1, commands.length));
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((selected - 1 + commands.length) % Math.max(1, commands.length));
            }
            if (event.key === 'Enter') commands[selected]?.run();
          }}
        />
      </div>
      <ul id="command-results" role="listbox" className="max-h-[60vh] overflow-y-auto p-2">
        {commands.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-ink-muted">
            {hits.isFetching ? 'Searching…' : 'Nothing found.'}
          </li>
        )}
        {commands.map((command, index) => (
          <li key={command.id} id={`cmd-${index}`} role="option" aria-selected={index === selected}>
            {(index === 0 || commands[index - 1]?.group !== command.group) && (
              <p className="px-3 pt-2 pb-1 text-xs font-semibold text-ink-muted">{command.group}</p>
            )}
            <div
              className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-2',
                index === selected && 'bg-canvas',
              )}
              onMouseEnter={() => setActive(index)}
            >
              <button type="button" className="min-w-0 flex-1 text-left" onClick={command.run}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  {command.id === 'new-task' && <Plus className="size-4" />}
                  {command.title}
                </span>
                {command.subtitle && (
                  <span className="block truncate text-xs text-ink-muted">{command.subtitle}</span>
                )}
              </button>
              {command.extra && (
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs hover:bg-card"
                  onClick={command.extra.run}
                >
                  <Play className="size-3" /> {command.extra.label}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
