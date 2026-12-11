# 04 · Permissions

GeekOS has four roles. Every rule on this page is enforced by the API in the module's
`*.policy.ts`; the screens only hide what the API would refuse anyway.

| Role       | Who (today)              | Scope                                                              |
| ---------- | ------------------------ | ------------------------------------------------------------------ |
| **Owner**  | Forkan Ramim             | Everything, including pay, company target, backups and restore     |
| **Admin**  | Kazi Tasif               | Runs the team: people, departments, sites, leave, time corrections |
| **Lead**   | Arman Hossen, Fuad Sazid | Their own department only                                          |
| **Member** | Irfan Uddin              | Their own work, plus work they create, review or have a subtask on |

## Role matrix

| Action                                                       | Owner | Admin | Lead                    | Member                                    |
| ------------------------------------------------------------ | ----- | ----- | ----------------------- | ----------------------------------------- |
| See and work on own tasks, subtasks, time, check-ins         | ✓     | ✓     | ✓                       | ✓                                         |
| Create tasks for someone else                                | ✓     | ✓     | own dept                | —                                         |
| Edit any task                                                | ✓     | ✓     | own dept                | own, created, reviewing, or has a subtask |
| Approve or send back work                                    | ✓     | ✓     | own dept, not own tasks | only as named reviewer                    |
| Archive a task                                               | ✓     | ✓     | own dept                | own                                       |
| Delete a task permanently                                    | ✓     | —     | —                       | —                                         |
| Edit or delete time entries after the lock (reason required) | ✓     | ✓     | —                       | —                                         |
| Approve leave, add holidays                                  | ✓     | ✓     | —                       | —                                         |
| Write and edit SOPs and templates                            | ✓     | ✓     | ✓                       | — (can use them)                          |
| Delete SOPs                                                  | ✓     | ✓     | —                       | —                                         |
| Fill site numbers                                            | ✓     | ✓     | own dept sites          | sites they own                            |
| Set scorecard measures                                       | ✓     | ✓     | own dept members        | —                                         |
| Write 1:1 notes                                              | ✓     | ✓     | —                       | — (reads own)                             |
| Manage people, departments, sites                            | ✓     | ✓     | —                       | —                                         |
| Give someone the Owner or Admin role                         | ✓     | —     | —                       | —                                         |
| See salaries, team cost, company target                      | ✓     | —     | —                       | own pay and growth path only              |
| Backups, restore, company settings                           | ✓     | —     | —                       | —                                         |
| Activity log                                                 | ✓     | ✓     | own dept                | —                                         |

## Rules that apply everywhere

- **Not found, not forbidden.** If someone may not see a resource at all, the API answers `404`, so it does not reveal that the resource exists. If they may see it but not change it, it answers `403`.
- **Pay data** is in its own collection (`compensations`) and only the Owner and the person can read it ([ADR 0004](./adr/0004-private-data-in-own-collection.md)).
- **The last active Owner** cannot be demoted or deactivated.
- **Inactive people** cannot sign in; their history stays in every report.
- **A Lead's department** is `users.departmentId`. A task belongs to a department through `tasks.departmentId`.

## How a policy is written

```ts
// server/src/modules/tasks/tasks.policy.ts
export function canEditTask(actor: Actor, task: TaskAccessView): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  if (actor.role === 'lead') return sameDepartment(actor, task);
  return isInvolved(actor, task); // owner, creator, reviewer or subtask owner
}
```

Policies are plain functions with no database access: the service loads what the policy needs and
passes it in. That makes every rule unit-testable in a line, and every row in the matrix above has a
test in `server/tests/policies/`.
