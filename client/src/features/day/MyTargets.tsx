import { monthOf } from '@geekos/shared';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Feedback';
import { STATUS_LABELS, STATUS_TONES } from '@/features/people/scorecardLabels';
import { useScorecard } from '@/features/people/growthApi';
import { useMe } from '@/lib/boot';

/** DAY-06: my measures for this month, with status. Hidden when there are none. */
export function MyTargets({ day }: { day: string }) {
  const me = useMe();
  const scorecard = useScorecard(me.id, monthOf(day));
  const measures = scorecard.data?.measures ?? [];
  if (measures.length === 0) return null;
  return (
    <Card>
      <h2 className="mb-2 font-semibold">My targets this month</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {measures.map((measure, index) => (
          <li key={index} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{measure.name}</span>
            <span className="text-ink-muted">
              {measure.actual ?? '—'} / {measure.target}
            </span>
            <Badge tone={STATUS_TONES[measure.status]}>{STATUS_LABELS[measure.status]}</Badge>
          </li>
        ))}
      </ul>
    </Card>
  );
}
