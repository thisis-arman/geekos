import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState, QueryView } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Field';
import { useSops } from './libraryApi';
import { UseSopDialog } from './UseSopDialog';

/** My Day quick add: pick a live SOP and turn it into a task for the day. */
export function FromSopButton({ day }: { day: string }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ id: string; title: string } | null>(null);
  const [q, setQ] = useState('');
  const sops = useSops();
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
        <BookOpen className="size-4" /> From SOP
      </Button>
      {open && (
        <Dialog open onOpenChange={setOpen} title="Add a task from an SOP">
          <Input
            aria-label="Find an SOP"
            placeholder="Find an SOP"
            autoFocus
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
          <QueryView
            query={sops}
            empty={<EmptyState title="No SOPs yet">Leads and Admins write them in the Library.</EmptyState>}
          >
            {(list) => (
              <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto">
                {list
                  .filter((sop) => sop.status === 'live' && sop.title.toLowerCase().includes(q.toLowerCase()))
                  .map((sop) => (
                    <li key={sop.id}>
                      <button
                        type="button"
                        className="w-full px-2 py-2 text-left hover:bg-canvas"
                        onClick={() => {
                          setPicked({ id: sop.id, title: sop.title });
                          setOpen(false);
                        }}
                      >
                        <span className="block text-sm font-medium">{sop.title}</span>
                        <span className="text-xs text-ink-muted">
                          {sop.category} · {sop.stepCount} steps
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </QueryView>
        </Dialog>
      )}
      {picked && (
        <UseSopDialog
          sopId={picked.id}
          title={picked.title}
          defaultDueDay={day}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
