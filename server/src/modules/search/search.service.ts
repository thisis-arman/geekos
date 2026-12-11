/**
 * Search for the command bar (PLUS-03). Tasks respect visibility; other modules (SOPs, notes,
 * leads) add their own sources so this file does not depend on them.
 */
import { type SearchHit } from '@geekos/shared';
import { escapeRegex } from '../../lib/text';
import { type Actor } from '../../types/actor';
import { Site } from '../org/site.model';
import { User } from '../people/user.model';
import { LIVE, Task, visibilityFilter } from '../tasks';

type SearchSource = (actor: Actor, pattern: RegExp) => Promise<SearchHit[]>;
const sources: SearchSource[] = [];
export function addSearchSource(source: SearchSource): void {
  sources.push(source);
}

const LIMIT = 6;

async function searchTasks(actor: Actor, pattern: RegExp): Promise<SearchHit[]> {
  const tasks = await Task.find(
    { ...LIVE, $and: [visibilityFilter(actor), { $or: [{ title: pattern }, { code: pattern }] }] },
    { code: 1, title: 1, status: 1 },
  )
    .sort({ updatedAt: -1 })
    .limit(LIMIT)
    .lean();
  return tasks.map((task) => ({
    kind: 'task',
    id: task._id.toString(),
    title: task.title,
    subtitle: `${task.code} · ${task.status.replace('_', ' ')}`,
    link: `/tasks/${task._id.toString()}`,
  }));
}

async function searchPeople(_actor: Actor, pattern: RegExp): Promise<SearchHit[]> {
  const people = await User.find(
    { status: 'active', $or: [{ name: pattern }, { title: pattern }] },
    { name: 1, title: 1 },
  )
    .limit(LIMIT)
    .lean();
  return people.map((person) => ({
    kind: 'person',
    id: person._id.toString(),
    title: person.name,
    subtitle: person.title ?? 'Person',
    link: `/people?person=${person._id.toString()}`,
  }));
}

async function searchSites(_actor: Actor, pattern: RegExp): Promise<SearchHit[]> {
  const sites = await Site.find({ domain: pattern }, { domain: 1 }).limit(LIMIT).lean();
  return sites.map((site) => ({
    kind: 'site',
    id: site._id.toString(),
    title: site.domain,
    subtitle: 'Site',
    link: `/tasks?siteId=${site._id.toString()}`,
  }));
}

export async function search(actor: Actor, q: string): Promise<SearchHit[]> {
  const pattern = new RegExp(escapeRegex(q), 'i');
  const groups = await Promise.all(
    [searchTasks, searchPeople, searchSites, ...sources].map((source) => source(actor, pattern)),
  );
  return groups.flat();
}
