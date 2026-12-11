import { addDays } from '@geekos/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { QueryView } from '@/components/ui/Feedback';
import { useLookups } from '@/lib/boot';
import { formatDay } from '@/lib/format';
import { useCsWeek } from './sitesApi';

/** First replies slower than this are shown in red (SITE-04). */
const SLOW_REPLY_MINUTES = 15;

/** SITE-04: the customer service week, one row per person. */
export function CsWeekTable() {
  const [week, setWeek] = useState<string | undefined>();
  const view = useCsWeek(week);
  const { people } = useLookups();
  return (
    <QueryView query={view}>
      {(data) => (
        <Card>
          <div className="mb-3 flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous week"
              onClick={() => setWeek(addDays(data.weekStartDay, -7))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="font-semibold">Week of {formatDay(data.weekStartDay, { withYear: true })}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next week"
              onClick={() => setWeek(addDays(data.weekStartDay, 7))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          {data.rows.length === 0 ? (
            <p className="text-sm text-ink-muted">
              Nothing logged this week. People log their day from My Day.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink-muted">
                    <th className="py-2 font-medium">Person</th>
                    <th className="px-2 text-right font-medium">Days</th>
                    <th className="px-2 text-right font-medium">Chats</th>
                    <th className="px-2 text-right font-medium">Avg first reply</th>
                    <th className="px-2 text-right font-medium">Orders</th>
                    <th className="px-2 text-right font-medium">Complaints</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.rows.map((row) => (
                    <tr key={row.userId}>
                      <td className="py-2">{people.get(row.userId)?.name ?? 'Former teammate'}</td>
                      <td className="px-2 text-right">{row.days}</td>
                      <td className="px-2 text-right">{row.chats}</td>
                      <td
                        className={`px-2 text-right font-mono ${row.averageFirstReply !== null && row.averageFirstReply > SLOW_REPLY_MINUTES ? 'font-semibold text-bad' : ''}`}
                      >
                        {row.averageFirstReply === null ? '—' : `${row.averageFirstReply} min`}
                      </td>
                      <td className="px-2 text-right">{row.ordersConfirmed}</td>
                      <td className={`px-2 text-right ${row.complaints ? 'text-warn' : ''}`}>
                        {row.complaints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </QueryView>
  );
}
