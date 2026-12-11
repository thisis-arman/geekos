import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Monitor } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { useWallLink } from '@/features/insight/insightApi';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { toastError } from '@/lib/forms';
import { useMe } from '@/lib/boot';

/** WALL-02: a read-only link for the office TV. Shown once; making a new one stops the old. */
export function WallLinkSettings() {
  const me = useMe();
  const status = useWallLink();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['insight', 'wall-link'] });
  const create = useMutation({
    mutationFn: () => api.post<{ token: string }>('/insight/wall-link'),
    onSuccess: ({ token }) => {
      setUrl(`${window.location.origin}/wall/${token}`);
      void refresh();
    },
    onError: toastError,
  });
  const revoke = useMutation({
    mutationFn: () => api.delete<void>('/insight/wall-link'),
    onSuccess: () => {
      setUrl(null);
      void refresh();
      toast.success('The wall link no longer works');
    },
    onError: toastError,
  });
  const active = status.data?.active ?? false;
  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        <Monitor className="size-5 text-ink-muted" />
        <h2 className="font-semibold">Wall screen</h2>
        <Link to="/wall" className="ml-auto text-sm text-accent hover:underline">
          Open the wall
        </Link>
      </div>
      <p className="mb-3 text-sm text-ink-muted">
        A read-only link for a TV in the office. Anyone with the link sees who is working and today’s numbers,
        but nothing private.
        {active &&
          status.data?.createdAt &&
          ` The current link was made ${formatDateTime(status.data.createdAt, me.timeZone)}.`}
      </p>
      {url && (
        <div className="mb-3 flex gap-2">
          <Input readOnly value={url} aria-label="Wall link" onFocus={(event) => event.target.select()} />
          <Button
            variant="secondary"
            onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success('Link copied'))}
          >
            <Copy className="size-4" /> Copy
          </Button>
        </div>
      )}
      {url && <p className="mb-3 text-xs text-warn">Copy it now: it is not shown again.</p>}
      <div className="flex gap-2">
        <Button
          loading={create.isPending}
          onClick={() =>
            (!active || window.confirm('Make a new link? The old one stops working.')) && create.mutate()
          }
        >
          {active ? 'Make a new link' : 'Make a link'}
        </Button>
        {active && (
          <Button
            variant="ghost"
            loading={revoke.isPending}
            onClick={() => window.confirm('Turn off the wall link?') && revoke.mutate()}
          >
            Turn off
          </Button>
        )}
      </div>
    </Card>
  );
}
