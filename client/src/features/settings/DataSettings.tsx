import { RESTORE_WORD, type BackupRecordView, type RestoreResult, type TrashItem } from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DatabaseBackup, Download, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/Feedback';
import { Field, Input } from '@/components/ui/Field';
import { api } from '@/lib/api';
import { useMe } from '@/lib/boot';
import { formatDateTime } from '@/lib/format';
import { toastError } from '@/lib/forms';

const kb = (bytes: number | null) => (bytes === null ? '' : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const BACKUP_LABELS: Record<BackupRecordView['kind'], string> = {
  nightly: 'Nightly',
  manual: 'Downloaded',
  pre_restore: 'Saved before a restore',
};

/** DATA-04: everything deleted in the last 30 days, with a way back. */
function RecycleBin() {
  const me = useMe();
  const queryClient = useQueryClient();
  const items = useQuery({ queryKey: ['data', 'trash'], queryFn: () => api.get<TrashItem[]>('/data/trash') });
  const restore = useMutation({
    mutationFn: (item: TrashItem) => api.post<void>(`/data/trash/${item.kind}/${item.id}/restore`),
    onSuccess: () => {
      toast.success('Restored');
      void queryClient.invalidateQueries();
    },
    onError: toastError,
  });
  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        <Trash2 className="size-5 text-ink-muted" />
        <h2 className="font-semibold">Recycle bin</h2>
      </div>
      <p className="mb-3 text-sm text-ink-muted">
        Deleted tasks, comments, time, leads, SOPs, recurring tasks and notes stay here for 30 days, then are
        removed for good.
      </p>
      {items.data?.length === 0 && <EmptyState title="Nothing deleted in the last 30 days" />}
      <ul className="divide-y divide-line">
        {items.data?.map((item) => (
          <li key={`${item.kind}-${item.id}`} className="flex items-center gap-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate">{item.label}</p>
              <p className="text-xs text-ink-muted">
                Deleted {formatDateTime(item.deletedAt, me.timeZone)} · gone after{' '}
                {formatDateTime(item.purgeAt, me.timeZone)}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={restore.isPending}
              onClick={() => restore.mutate(item)}
            >
              <RotateCcw className="size-4" /> Restore
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** DATA-01, DATA-02: the Owner's backups and the restore form. */
function Backups() {
  const me = useMe();
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ['data', 'backups'],
    queryFn: () => api.get<BackupRecordView[]>('/data/backups'),
  });
  const [file, setFile] = useState<File | null>(null);
  const [word, setWord] = useState('');
  const restore = useMutation({
    mutationFn: () =>
      api.upload<RestoreResult>('/data/backups/restore', file as File, { 'X-Confirm-Restore': word }),
    onSuccess: (result) => {
      toast.success(`Restored ${result.documents} records. A copy of the old data was saved first.`);
      setFile(null);
      setWord('');
      void queryClient.invalidateQueries();
    },
    onError: toastError,
  });
  return (
    <Card>
      <div className="mb-2 flex items-center gap-2">
        <DatabaseBackup className="size-5 text-ink-muted" />
        <h2 className="font-semibold">Backups</h2>
        <a
          href="/api/v1/data/backups/download"
          className="ml-auto inline-flex items-center gap-1.5 text-sm text-accent hover:underline"
          onClick={() => setTimeout(() => void list.refetch(), 1500)}
        >
          <Download className="size-4" /> Download a backup
        </a>
      </div>
      <p className="mb-3 text-sm text-ink-muted">
        A backup is made every night and the last 30 are kept. Download one each month and keep it somewhere
        safe.
      </p>
      <ul className="mb-5 divide-y divide-line text-sm">
        {list.data?.slice(0, 10).map((row) => (
          <li key={row.id} className="flex items-center gap-3 py-2">
            <span className="flex-1">
              {BACKUP_LABELS[row.kind]} · {formatDateTime(row.startedAt, me.timeZone)}
              <span className="text-ink-muted">
                {' '}
                · {row.status === 'failed' ? 'failed' : kb(row.sizeBytes)}
              </span>
            </span>
            {row.downloadable && (
              <a href={`/api/v1/data/backups/${row.id}/download`} className="text-accent hover:underline">
                Download
              </a>
            )}
          </li>
        ))}
        {list.data?.length === 0 && <li className="py-2 text-ink-muted">No backups yet.</li>}
      </ul>

      <h3 className="mb-1 font-semibold text-bad">Restore from a backup</h3>
      <p className="mb-3 text-sm text-ink-muted">
        This replaces everything with the backup’s data. People stay signed in. A copy of the current data is
        saved first and listed above.
      </p>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          restore.mutate();
        }}
      >
        <Field label="Backup file">
          {(props) => (
            <Input
              {...props}
              type="file"
              accept=".gz,application/gzip"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        <Field label={`Type ${RESTORE_WORD}`}>
          {(props) => (
            <Input
              {...props}
              value={word}
              autoComplete="off"
              onChange={(event) => setWord(event.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="danger" disabled={!file || word !== RESTORE_WORD || restore.isPending}>
          Restore
        </Button>
      </form>
    </Card>
  );
}

/** Settings → Data. */
export function DataSettings() {
  const me = useMe();
  return (
    <div className="space-y-5">
      <RecycleBin />
      {me.role === 'owner' && <Backups />}
    </div>
  );
}
