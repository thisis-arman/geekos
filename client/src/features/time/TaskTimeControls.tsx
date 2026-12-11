import { toLocalDay, type TaskView } from '@geekos/shared';
import { Play, Plus, Square } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Input, Select } from '@/components/ui/Field';
import { useMe } from '@/lib/boot';
import { toastError } from '@/lib/forms';
import { useLogTime, useStartTimer, useStopTimer, useTimer } from './timeApi';

/** Timer and quick logging on a task (TIME-01, TIME-05). */
export function TaskTimeControls({ task, subtaskId }: { task: TaskView; subtaskId?: string }) {
  const timer = useTimer().data;
  const start = useStartTimer();
  const stop = useStopTimer();
  const log = useLogTime();
  const me = useMe();
  const [logging, setLogging] = useState(false);
  const runningHere = timer?.taskId === task.id && (subtaskId ? timer.subtaskId === subtaskId : true);
  if (!task.permissions.canEdit || task.status === 'done') return null;

  const quickAdd = (minutes: number) =>
    log.mutate(
      {
        taskId: task.id,
        subtaskId: subtaskId ?? null,
        minutes,
        localDay: toLocalDay(new Date(), me.timeZone),
        source: 'quick_add',
      },
      { onSuccess: () => toast.success(`+${minutes} m on ${task.code}`), onError: toastError },
    );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {runningHere ? (
        <Button
          variant="danger"
          loading={stop.isPending}
          onClick={() => stop.mutate('manual', { onError: toastError })}
        >
          <Square className="size-4" /> Stop timer
        </Button>
      ) : (
        <Button
          variant="secondary"
          loading={start.isPending}
          onClick={() =>
            start.mutate({ taskId: task.id, subtaskId: subtaskId ?? null }, { onError: toastError })
          }
        >
          <Play className="size-4" /> {timer ? 'Switch timer here' : 'Start timer'}
        </Button>
      )}
      <Button variant="ghost" size="sm" onClick={() => quickAdd(15)}>
        +15 m
      </Button>
      <Button variant="ghost" size="sm" onClick={() => quickAdd(30)}>
        +30 m
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setLogging(true)}>
        <Plus className="size-4" /> Log time
      </Button>
      {logging && <LogTimeDialog task={task} onClose={() => setLogging(false)} />}
    </div>
  );
}

/** TIME-05: hours, day (never in the future) and a note. */
export function LogTimeDialog({ task, onClose }: { task: TaskView; onClose: () => void }) {
  const me = useMe();
  const log = useLogTime();
  const today = toLocalDay(new Date(), me.timeZone);
  const [hours, setHours] = useState('1');
  const [day, setDay] = useState(today);
  const [subtaskId, setSubtaskId] = useState('');
  const [note, setNote] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Log time on ${task.code}`}
      footer={
        <Button
          loading={log.isPending}
          onClick={() =>
            log.mutate(
              {
                taskId: task.id,
                subtaskId: subtaskId || null,
                minutes: Math.round(Number(hours) * 60),
                localDay: day,
                note: note || null,
              },
              {
                onSuccess: () => {
                  toast.success('Time logged.');
                  onClose();
                },
                onError: toastError,
              },
            )
          }
        >
          Log time
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hours">
          {(props) => (
            <Input
              {...props}
              type="number"
              min="0.25"
              step="0.25"
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          )}
        </Field>
        <Field label="Day">
          {(props) => (
            <Input
              {...props}
              type="date"
              max={today}
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          )}
        </Field>
        {task.subtasks.length > 0 && (
          <Field label="Subtask" className="sm:col-span-2">
            {(props) => (
              <Select {...props} value={subtaskId} onChange={(event) => setSubtaskId(event.target.value)}>
                <option value="">The task itself</option>
                {task.subtasks.map((subtask) => (
                  <option key={subtask.id} value={subtask.id}>
                    {subtask.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Note" className="sm:col-span-2">
          {(props) => <Input {...props} value={note} onChange={(event) => setNote(event.target.value)} />}
        </Field>
      </div>
    </Dialog>
  );
}
