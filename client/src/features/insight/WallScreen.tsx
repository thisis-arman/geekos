import { type WallView } from '@geekos/shared';
import { AlertTriangle, Maximize } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMinutes } from '@/lib/format';
import { formatClock, useElapsedSeconds } from '@/features/time/useElapsed';

/** Keeps the screen awake while the wall is open (WALL-01), where the browser allows it. */
function useWakeLock(): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      if (document.visibilityState === 'visible' && 'wakeLock' in navigator)
        void navigator.wakeLock.request('screen').then(
          (sentinel) => (lock = sentinel),
          () => undefined,
        );
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function Working({ row, color }: { row: WallView['working'][number]; color: string }) {
  const elapsed = useElapsedSeconds(row.startedAt);
  return (
    <li className="flex items-center gap-4 rounded-2xl bg-white/5 px-5 py-4">
      <span
        className="grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold"
        style={{ background: color }}
      >
        {row.initials}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xl font-semibold">{row.name}</p>
        <p className="truncate text-white/60">
          {row.code} · {row.title}
        </p>
      </div>
      <span className="font-mono text-2xl tabular-nums text-emerald-300">{formatClock(elapsed)}</span>
    </li>
  );
}

/** WALL-01: the office TV. Dark, large, and readable from across the room. */
export function WallScreen({ data, companyName }: { data: WallView; companyName: string }) {
  useWakeLock();
  const now = useNow();
  const colorOf = (id: string | null) =>
    data.departments.find((row) => row.departmentId === id)?.color ?? '#555';
  return (
    <div className="min-h-dvh bg-[#0b0d14] p-8 text-white">
      <header className="mb-8 flex items-center gap-4">
        <h1 className="text-3xl font-bold">{companyName}</h1>
        <span className="text-xl text-white/50">
          {new Intl.DateTimeFormat('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            hour: '2-digit',
            minute: '2-digit',
          }).format(now)}
        </span>
        <button
          type="button"
          className="ml-auto rounded-lg p-2 text-white/40 hover:text-white"
          aria-label="Full screen"
          onClick={() => void document.documentElement.requestFullscreen?.()}
        >
          <Maximize className="size-5" />
        </button>
      </header>
      <div className="grid gap-8 xl:grid-cols-[3fr_2fr]">
        <section>
          <h2 className="mb-4 text-lg font-semibold tracking-wide text-white/60 uppercase">
            Working now · {data.working.length}
          </h2>
          {data.working.length === 0 && <p className="text-xl text-white/40">No timers running.</p>}
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.working.map((row) => (
              <Working key={row.userId} row={row} color={colorOf(row.departmentId)} />
            ))}
          </ul>
        </section>
        <section className="space-y-8">
          <div>
            <h2 className="mb-4 text-lg font-semibold tracking-wide text-white/60 uppercase">Today</h2>
            <ul className="space-y-3">
              {data.departments.map((row) => (
                <li key={row.departmentId} className="flex items-center gap-3 text-xl">
                  <span className="size-4 rounded" style={{ background: row.color }} />
                  <span className="flex-1">{row.name}</span>
                  <span className="font-mono text-white/80">{formatMinutes(row.minutes)}</span>
                  <span className="w-20 text-right text-emerald-300">{row.done} done</span>
                </li>
              ))}
            </ul>
          </div>
          {data.alerts.length > 0 && (
            <div>
              <h2 className="mb-4 text-lg font-semibold tracking-wide text-white/60 uppercase">Alerts</h2>
              <ul className="space-y-2">
                {data.alerts.map((alert, index) => (
                  <li
                    key={index}
                    className="flex items-center gap-3 rounded-xl bg-amber-400/10 px-4 py-3 text-xl text-amber-200"
                  >
                    <AlertTriangle className="size-5" />
                    {alert.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data.customerService.length > 0 && (
            <div>
              <h2 className="mb-4 text-lg font-semibold tracking-wide text-white/60 uppercase">
                Customer service today
              </h2>
              <dl className="grid grid-cols-2 gap-3 text-xl">
                {data.customerService.map((row) => (
                  <div key={row.label}>
                    <dt className="text-white/50">{row.label}</dt>
                    <dd className="text-3xl font-bold">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>
      </div>
      <p className="mt-10 text-sm text-white/30">
        Updated {new Date(data.generatedAt).toLocaleTimeString()} · refreshes every 30 seconds
      </p>
    </div>
  );
}
