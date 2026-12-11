/** "Needs your call" (REV-01): work waiting for the actor's review. Leave joins in checkpoint 11. */
import { type ReviewItem } from '@geekos/shared';
import { type Actor } from '../../types/actor';
import { LIVE, Task } from './task.model';
import { toTaskSummary } from './tasks.serializer';
import { accessView, canApproveTask } from './tasks.policy';
import { visibilityFilter } from './tasks.service';

const DAY_MS = 24 * 3_600_000;

/** Other kinds of decisions (leave requests) are added by their modules. */
type ReviewSource = (actor: Actor) => Promise<ReviewItem[]>;
const extraSources: ReviewSource[] = [];
export function addReviewSource(source: ReviewSource): void {
  extraSources.push(source);
}

export async function reviewInbox(actor: Actor): Promise<ReviewItem[]> {
  const tasks = await Task.find({
    ...LIVE,
    archivedAt: null,
    status: 'in_review',
    ...visibilityFilter(actor),
  })
    .limit(500)
    .lean();
  const now = Date.now();
  const items: ReviewItem[] = tasks
    .filter((task) => canApproveTask(actor, accessView(task)))
    .map((task) => {
      const since = task.reviewRequestedAt ?? task.updatedAt;
      return {
        kind: 'task',
        task: toTaskSummary(task),
        waitingSince: since.toISOString(),
        overdue: now - since.getTime() > DAY_MS,
      };
    });
  for (const source of extraSources) items.push(...(await source(actor)));
  return items.sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
}

/** REV-04: everything waiting more than a day, for the Command Center and wall screen. */
export async function staleReviewCount(): Promise<number> {
  return Task.countDocuments({
    ...LIVE,
    archivedAt: null,
    status: 'in_review',
    reviewRequestedAt: { $lt: new Date(Date.now() - DAY_MS) },
  });
}
