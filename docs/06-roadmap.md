# 06 · Roadmap and build status

GeekOS is built in small **checkpoints**. Each one ends working, tested and documented, and is
approved before the next starts. Phases follow the [requirements](./00-requirements.md#delivery-plan).

Legend: ✅ done · 🚧 in progress · ⬜ not started

## Phase 1 · Foundations

| CP  | Scope                                                                                                                                                                               | Requirements          | Status |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------ |
| 0   | Requirements, ER diagrams, schema design, data flows, ADRs, conventions                                                                                                             | all                   | ✅     |
| 1   | Monorepo, tooling (lint, format, typecheck, CI), config, database connection, API skeleton (request id, logging, errors, health), shared constants, client shell with design tokens | NFR-23, NFR-26        | ✅     |
| 2   | Sign-in, sessions, CSRF, lockout, rate limits, password change, first Owner script, people and compensation                                                                         | AUTH-01–08, NFR-11–14 | ✅     |
| 3   | Company setup: settings, departments, sites, holidays, per-person settings                                                                                                          | ORG-01–06             | ✅     |

## Phase 2 · Core work

| CP  | Scope                                                                         | Requirements            | Status |
| --- | ----------------------------------------------------------------------------- | ----------------------- | ------ |
| 4   | Tasks and subtasks, task codes, status transitions, links, archive and delete | TASK-01–15              | ✅     |
| 5   | Timers and time entries, auto-stop, lock after 24 h, punch card               | TIME-01–09, A1, PLUS-04 | ✅     |
| 6   | My Day (targets, CS log and leave balance arrive with CP 13, 19 and 11)       | DAY-01–09               | ✅     |
| 7   | Department boards: timeline, list, Kanban (touch drag), agenda on mobile      | BOARD-01–08, A7, A8     | ✅     |
| 8   | Review inbox, comments with mentions, task activity                           | REV-01–04, TASK-09–10   | ✅     |
| 9   | In-app notifications, search and command bar                                  | PLUS-01, PLUS-03        | ✅     |

## Phase 3 · Team rhythm

| CP  | Scope                                                          | Requirements                     | Status |
| --- | -------------------------------------------------------------- | -------------------------------- | ------ |
| 10  | Check-ins, team feed, attendance grid                          | CHK-01–04, ATT-01–02             | ✅     |
| 11  | Leave requests, approvals, balances, calendar                  | LEAVE-01–05                      | ✅     |
| 12  | Library: SOPs with versions, templates, recurring tasks, notes | SOP-01–03, TPL-01–03, NOTE-01–02 | ✅     |
| 13  | People pages, scorecards, 1:1s, growth path, badges            | PPL, GOAL, ONE, GRW, BDG         | ✅     |
| 14  | Installable app with push notifications                        | PLUS-02                          | ✅     |

## Phase 4 · Insight

| CP  | Scope                                 | Requirements             | Status |
| --- | ------------------------------------- | ------------------------ | ------ |
| 15  | Command Center                        | CMD-01–02                | ✅     |
| 16  | Reports with CSV and PDF              | REP-01–06                | ✅     |
| 17  | Wall screen and wall tokens           | WALL-01–02               | ✅     |
| 18  | Leads with per-department pipelines   | LEAD-01–06               | ✅     |
| 19  | Site numbers and customer service log | SITE-01–06, DAY-07       | ✅     |
| 20  | Email digests and reminders           | PLUS-05, CHK-04, SITE-03 | ✅     |

## Phase 5 · Hardening and launch

| CP  | Scope                                                             | Requirements                      | Status |
| --- | ----------------------------------------------------------------- | --------------------------------- | ------ |
| 21  | Security review, accessibility and speed passes, end-to-end tests | NFR-01–05, NFR-10, NFR-20, NFR-24 | ✅     |
| 22  | Backups, restore, soft-delete purge, data import                  | DATA-01–05                        | ✅     |
| 23  | Deployment (Vercel pilot and Docker), monitoring, team guide      | NFR-25–28                         | ✅     |

## Open decisions and the defaults used until they are made

These come from the requirements' "Decisions needed from AdGeek". The code uses the default so work
is not blocked; each is a setting or a small change.

| Decision                                           | Default used                                           | Where it lives                                 |
| -------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------- |
| Company time zone and weekend                      | `Asia/Dhaka`, weekend Friday; each person can override | `settings`, `users.timeZone`, `users.workDays` |
| Leads for all departments in v1, or HomeCore first | All departments (pipeline per department)              | `leadPipelines`                                |
| Two-step sign-in for Admins too                    | Required for Owner, optional for others                | `users.mfa`                                    |
| Client read-only access                            | After launch                                           | —                                              |
| Notification sender address                        | SMTP settings in environment variables                 | `.env`                                         |
| Production hosting                                 | Vercel pilot, Docker image ready for an own server     | `vercel.json`, `Dockerfile`                    |
| Who approves each phase gate                       | The Owner                                              | —                                              |
