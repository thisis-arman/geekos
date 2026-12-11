import { Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { toastError } from '@/lib/forms';
import { useStopTimer, useTimer, useTimerActivity } from './timeApi';
import { formatClock, useElapsedSeconds } from './useElapsed';

/** TIME-08: sidebar card on desktop. Also keeps the browser tab title and the idle prompt. */
export function TimerSidebarCard() {
  const timer = useTimer().data;
  const elapsed = useElapsedSeconds(timer?.startedAt);
  const stop = useStopTimer();
  useTabTitle(timer ? `${formatClock(elapsed)} · ${timer.task.code}` : null);
  if (!timer) return null;
  return (
    <div className="rounded-2xl bg-ink p-3 text-white">
      <p className="text-xs text-white/60">Timer running</p>
      <p className="font-mono text-2xl font-semibold tabular-nums">{formatClock(elapsed)}</p>
      <Link to={`/tasks/${timer.taskId}`} className="block truncate text-sm hover:underline">
        {timer.task.code} · {timer.subtaskTitle ?? timer.task.title}
      </Link>
      <Button
        size="sm"
        variant="secondary"
        className="mt-2 w-full"
        loading={stop.isPending}
        onClick={() => stop.mutate('manual', { onError: toastError })}
      >
        <Square className="size-3.5" /> Stop
      </Button>
      <IdleGuard />
    </div>
  );
}

/** TIME-08: compact chip in the mobile top bar. */
export function TimerTopBarChip() {
  const timer = useTimer().data;
  const elapsed = useElapsedSeconds(timer?.startedAt);
  const stop = useStopTimer();
  if (!timer) return null;
  return (
    <div className="flex items-center gap-2 rounded-full bg-ink py-1 pr-1 pl-3 text-white">
      <Link to={`/tasks/${timer.taskId}`} className="font-mono text-sm tabular-nums">
        {formatClock(elapsed)}
      </Link>
      <button
        type="button"
        aria-label="Stop timer"
        className="rounded-full bg-white/15 p-1.5"
        onClick={() => stop.mutate('manual', { onError: toastError })}
      >
        <Square className="size-3" />
      </button>
    </div>
  );
}

function useTabTitle(title: string | null) {
  useEffect(() => {
    const original = 'GeekOS';
    document.title = title ? `${title} · GeekOS` : original;
    return () => {
      document.title = original;
    };
  }, [title]);
}

const ACTIVITY_PING_MS = 5 * 60_000;
const ANSWER_WINDOW_MS = 10 * 60_000;

/**
 * TIME-04 "Still working?". While the person uses the app, the server hears about it every few
 * minutes. After `idlePromptMinutes` without activity the prompt opens; with no answer in 10
 * minutes the timer stops at the last moment of activity.
 */
function IdleGuard() {
  const timer = useTimer().data;
  const activity = useTimerActivity();
  const stop = useStopTimer();
  const lastActive = useRef(Date.now());
  const lastPing = useRef(0);
  const [promptedAt, setPromptedAt] = useState<number | null>(null);

  useEffect(() => {
    const mark = () => {
      lastActive.current = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'] as const;
    events.forEach((name) => window.addEventListener(name, mark, { passive: true }));
    return () => events.forEach((name) => window.removeEventListener(name, mark));
  }, []);

  useEffect(() => {
    if (!timer) return undefined;
    const idleLimit = timer.idlePromptMinutes * 60_000;
    const check = () => {
      const now = Date.now();
      const sinceActive = now - lastActive.current;
      if (sinceActive < ACTIVITY_PING_MS && now - lastPing.current > ACTIVITY_PING_MS) {
        lastPing.current = now;
        activity.mutate();
      }
      const serverIdle = now - Math.max(Date.parse(timer.lastActivityAt), lastPing.current);
      if (promptedAt === null && sinceActive > idleLimit && serverIdle > idleLimit) setPromptedAt(now);
      if (promptedAt !== null && now - promptedAt > ANSWER_WINDOW_MS) {
        setPromptedAt(null);
        stop.mutate('idle');
      }
    };
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [timer, promptedAt, activity, stop]);

  if (!timer || promptedAt === null) return null;
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      title="Still working?"
      description={`Your timer on ${timer.task.code} is still running. If you do not answer, it stops at your last activity.`}
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              setPromptedAt(null);
              stop.mutate('idle');
            }}
          >
            Stop at last activity
          </Button>
          <Button
            onClick={() => {
              setPromptedAt(null);
              lastActive.current = Date.now();
              lastPing.current = Date.now();
              activity.mutate();
            }}
          >
            Yes, still working
          </Button>
        </>
      }
    >
      <span />
    </Dialog>
  );
}
