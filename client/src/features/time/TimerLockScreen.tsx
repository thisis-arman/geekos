import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { showTimerNotification } from '@/lib/pwa';
import { useStopTimer, useTimer } from './timeApi';

/**
 * PLUS-02: mirrors the running timer in a notification with a Stop button (where the phone
 * allows it). Tapping Stop opens /time?stop-timer=1, which stops the timer here.
 */
export function TimerLockScreen() {
  const timer = useTimer();
  const stop = useStopTimer();
  const [params, setParams] = useSearchParams();
  const handled = useRef(false);
  const title = timer.data
    ? `${timer.data.task.code} · ${timer.data.subtaskTitle ?? timer.data.task.title}`
    : null;

  useEffect(() => {
    void showTimerNotification(title ? { taskTitle: title } : null);
  }, [title]);

  useEffect(() => {
    if (params.get('stop-timer') !== '1' || handled.current || timer.isPending) return;
    handled.current = true;
    params.delete('stop-timer');
    setParams(params, { replace: true });
    if (timer.data) stop.mutate('manual', { onSuccess: () => toast.success('Timer stopped') });
  }, [params, setParams, stop, timer.data, timer.isPending]);

  return null;
}
