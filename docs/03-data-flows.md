# 03 · Data flows

How data moves through GeekOS, from a tap on a phone to a document in MongoDB and back. Read
[01 · Architecture](./01-architecture.md) first for the layers named here.

1. [Every request](#every-request)
2. [Sign-in and sessions](#sign-in-and-sessions)
3. [Timer start and stop](#timer-start-and-stop)
4. [Task life cycle](#task-life-cycle)
5. [Recurring tasks](#recurring-tasks)
6. [Check-ins and leave](#check-ins-and-leave)
7. [Notifications](#notifications)
8. [Screens, caching and live updates](#screens-caching-and-live-updates)
9. [Reports](#reports)
10. [Scheduled jobs and backups](#scheduled-jobs-and-backups)

---

## Every request

Every API call passes through the same pipeline, in this order. A step that fails stops the request
and the error handler turns the error into the standard error response.

```mermaid
flowchart LR
    A[Browser] -->|HTTPS, same origin, session cookie| B[helmet + request id + JSON body limit]
    B --> C[rate limit<br/>rateLimits collection]
    C --> D[authenticate<br/>cookie → sessions → users]
    D --> E[route: validate params, query, body<br/>zod schema from shared/]
    E --> F[controller<br/>HTTP in, HTTP out]
    F --> G[service<br/>policy check + business rules]
    G --> H[(MongoDB<br/>transaction when several documents change)]
    G --> I[activity log]
    G --> J[notification outbox]
    F --> K[serializer<br/>whitelist of fields per role]
    K --> A
```

| Layer      | Knows about                                                              | Never does                                    |
| ---------- | ------------------------------------------------------------------------ | --------------------------------------------- |
| Route      | URL, HTTP method, which schema validates the input                       | Business rules                                |
| Controller | `req` and `res`; calls one service function                              | Talks to the database                         |
| Service    | Business rules, permissions (through policies), transactions             | Reads `req`/`res`                             |
| Policy     | Who may do what (role matrix in [04 · Permissions](./04-permissions.md)) | Changes data                                  |
| Model      | Collection shape and indexes                                             | Business rules beyond simple field validation |
| Serializer | Which fields the caller may see                                          | Changes data                                  |

**Errors** always come back as `{ "error": { "code": "TASK_NOT_FOUND", "message": "…", "field"?: "…" } }`
with the matching HTTP status. **Success** returns the resource itself (or `{ items, nextCursor }` for
lists), so the client can drop it straight into its cache.

---

## Sign-in and sessions

```mermaid
sequenceDiagram
    actor P as Person
    participant W as Web app
    participant A as API (auth service)
    participant DB as MongoDB
    P->>W: email + password
    W->>A: POST /api/v1/auth/login
    A->>DB: rateLimits: count this IP + email
    A->>DB: users.findOne(email) with passwordHash
    alt locked, inactive or wrong password
        A->>DB: failedLoginCount + 1 (lock for 15 min at 5)
        A-->>W: 401 INVALID_CREDENTIALS (same message for every case)
    else correct
        A->>A: create 32-byte random token
        A->>DB: sessions.insert(userId, sha256(token), expiresAt)
        A->>DB: failedLoginCount = 0, lastSeenAt = now
        A-->>W: 200 user + Set-Cookie: sid=token (httpOnly, Secure, SameSite=Lax)
    end
    Note over W,A: Every later request sends the cookie.<br/>The API looks up sha256(token) in sessions,<br/>then loads the user and checks status = active.
```

- The raw token exists only in the cookie; the database holds its hash, so a database leak does not leak sessions.
- **Sign out** deletes the session; **sign out everywhere** deletes all of the person's sessions (AUTH-02).
- **Deactivating** someone deletes their sessions and stops their timer in one transaction (AUTH-08).
- **Changes** (POST, PUT, PATCH, DELETE) must also carry the `X-CSRF-Token` header that matches the `csrf` cookie (double-submit, NFR-12).

---

## Timer start and stop

The timer is the most write-heavy and the most error-prone feature (defect A1), so the database
enforces the rules, not the browser.

```mermaid
sequenceDiagram
    actor P as Person
    participant W as Web app
    participant T as API (time service)
    participant DB as MongoDB
    P->>W: Start timer on task VG-12
    W->>W: show it running at once (optimistic)
    W->>T: POST /timer/start { taskId, requestId }
    T->>DB: start transaction
    T->>DB: timers.findOne({ userId })
    alt another timer is running
        T->>DB: timeEntries.insert(stopped entry, stopReason = switched)
        T->>DB: timers.delete(old)
    end
    T->>DB: timers.insert({ userId, taskId, startedAt: server now, startRequestId })
    Note right of DB: unique index on userId:<br/>a second timer cannot exist
    T->>DB: tasks: todo → in_progress (TASK-03)
    T->>DB: commit
    T-->>W: 200 running timer (server startedAt)
    W->>W: replace optimistic timer with server copy
```

**Stopping** runs the same transaction in reverse: delete the timer, write one `timeEntries` row with
`minutes = round((now − startedAt) / 60 000)`, capped at `timerCapMinutes`. Runs under one minute are
discarded (TIME-03). The `localDay` is the day the timer **started** in the person's time zone.

**Repeated taps** send the same `requestId`. If the timer with that id already exists, the API returns
it instead of creating another (idempotency).

**Forgotten timers** (A1, TIME-04, PLUS-04) are stopped by whichever comes first:

```mermaid
flowchart TD
    R[Timer running] --> C{Server: checked on every timer request<br/>and on every scheduled tick}
    C -->|running ≥ cap, default 10 h| S1[Stop at startedAt + cap<br/>stopReason = cap]
    C -->|past the person's end of day| S2[Stop at end of day<br/>stopReason = end_of_day]
    R --> I{App: no activity for 2 h}
    I --> P1[App shows 'Still working?']
    P1 -->|no answer in 10 min| S3[POST /timer/stop reason=idle:<br/>stop at lastActivityAt]
    P1 -->|Yes| R
    S1 & S2 & S3 --> N[Morning card: 'You left a timer running, fix it?']
```

The server only enforces the cap and the end of the day. Idle time is noticed by the open app (it
knows whether the person is active); the server cannot tell offline work from a forgotten timer, so
it never stops a timer as idle on its own. While the person is active, the app calls
`POST /timer/activity` every few minutes to keep `lastActivityAt` fresh.

---

## Task life cycle

Status changes only through this table, implemented once in `shared/src/domain/taskTransitions.ts`
and used by both the API (to enforce) and the client (to show the right buttons).

```mermaid
stateDiagram-v2
    [*] --> todo: create
    todo --> in_progress: start timer or "Start"
    in_progress --> todo: "Not started"
    todo --> in_review: mark done (has reviewer, actor is not an approver)
    in_progress --> in_review: mark done (has reviewer, actor is not an approver)
    todo --> done: mark done (no reviewer, or actor approves)
    in_progress --> done: mark done (no reviewer, or actor approves)
    in_review --> done: approve
    in_review --> in_progress: send back (comment required)
    done --> in_progress: reopen
    done --> [*]
```

- A task cannot reach `done` while a **required subtask** is open (TASK-06).
- **Send back** adds the reviewer's comment to the task and notifies the owner (REV-02, REV-03).
- Every change writes an `activity` row with `before` and `after`, so the task history (TASK-10) is a query, not extra code.
- **Codes**: on create, `counters.findOneAndUpdate({ _id: "task:VG" }, { $inc: { seq: 1 } }, { upsert: true })` gives `VG-13`. The counter only grows, so codes are never reused (TASK-02).
- **Due date moves** (TASK-07): `firstDueDay` is written once; later changes only touch `dueDay`.

---

## Recurring tasks

Recurring tasks must appear **exactly once** per due date even when two people open the app at the
same moment, and missed days must catch up (TPL-02).

```mermaid
sequenceDiagram
    participant Trigger as Someone opens the app<br/>or the 15-min job tick
    participant S as API (template service)
    participant DB as MongoDB
    Trigger->>S: materialiseDueTemplates(today)
    S->>DB: jobLocks: take "templates" lock for 60 s (skip if taken)
    S->>DB: taskTemplates.find({ active, nextRunDay ≤ today })
    loop each template, each missed run day up to today
        S->>DB: tasks.insert({ templateId, templateRunDay, … })
        Note right of DB: unique (templateId, templateRunDay):<br/>a duplicate insert fails and is ignored
        S->>DB: taskTemplates.nextRunDay = next day after this run
    end
    S->>DB: release lock
```

The lock keeps the work cheap; the **unique index is what guarantees correctness**, so even if two
servers ran at once, only one task per run day can exist.

---

## Check-ins and leave

```mermaid
sequenceDiagram
    actor M as Member
    actor A as Owner or Admin
    participant S as API
    participant DB as MongoDB
    M->>S: GET /checkins/today
    S->>DB: yesterday's timeEntries + today's tasks
    S-->>M: pre-filled draft (CHK-01)
    M->>S: PUT /checkins/today
    S->>DB: checkins.upsert({ userId, day: today in member's zone })
    M->>S: POST /leaves { startDay, endDay, kind }
    S->>DB: count working days (skip weekends, holidays in member's groups)
    S->>DB: leaves.insert(status = pending)
    S->>DB: notify every Owner and Admin (REV-01 inbox)
    A->>S: POST /leaves/:id/decide { approve | decline, note }
    S->>DB: leaves: pending → approved/declined (only if still pending)
    S->>DB: notify the member
```

The decision uses a conditional update (`status: "pending"` in the filter), so two admins deciding at
the same moment cannot both succeed.

---

## Notifications

Services never send email or push directly. They write in-app notifications, and delivery happens
after the response so a slow mail server never slows a click.

```mermaid
flowchart LR
    S[Service: task sent back,<br/>leave decided, @mention …] --> N[(notifications)]
    N --> B[Bell + inbox<br/>read by polling / on open]
    N --> D{person's notificationPrefs<br/>for this type}
    D -->|email| E[Email sender<br/>SMTP via nodemailer]
    D -->|push| P[Web Push<br/>VAPID keys]
    P -->|404 / 410| X[delete pushSubscription]
```

- One notification per person per event; `dedupeKey` prevents repeats from scheduled reminders (e.g. `overdue:VG-12:2026-12-11`).
- The actor is never notified about their own action.
- Inactive people get no new notifications.

---

## Screens, caching and live updates

```mermaid
sequenceDiagram
    participant UI as Screen (React)
    participant Q as TanStack Query cache
    participant API as API
    UI->>Q: useMyDay(day)
    alt cached and fresh
        Q-->>UI: cached data at once
    else stale or missing
        Q->>API: GET /api/v1/my-day?day=…
        API-->>Q: one aggregated response for the whole screen
        Q-->>UI: data
    end
    UI->>Q: tick a subtask (mutation)
    Q-->>UI: updated at once (optimistic)
    Q->>API: PATCH /tasks/:id/subtasks/:sid
    alt server refuses
        API-->>Q: 4xx error
        Q-->>UI: roll back + message
    else ok
        API-->>Q: updated task → replaces cached copy
    end
```

- **One screen, one request**: `/boot`, `/my-day`, `/dashboard`, `/board/:departmentId`, `/wall` return everything their screen needs (NFR-17).
- **Live updates** in v1 are polling: 30 s for the review inbox and bell, 60 s for the Command Center and wall screen, and a refetch when the window regains focus. Server-sent events come after moving to an own server ([ADR 0005](./adr/0005-polling-before-websockets.md)).

---

## Reports

Reports read `timeEntries`, `tasks` and `leaves` through MongoDB aggregation pipelines in
`server/src/modules/reports`. Each report:

1. Turns the requested range into `LocalDay` strings (`from`, `to`).
2. Filters `timeEntries` by `localDay` (indexed) and the caller's scope (Lead: own department).
3. Groups by person, department, site or day.
4. Adds cost only for the Owner: `minutes ÷ 60 × salary ÷ monthlyCostHours`.

The same functions feed the screens and the CSV export, so a number on screen always matches the file.

---

## Scheduled jobs and backups

```mermaid
flowchart TB
    subgraph GitHub Actions
      T30[every 30 min] -->|POST /api/v1/jobs/tick<br/>X-Job-Secret| API
      NB[nightly 02:00 Dhaka] --> DUMP[backup → gzip → encrypt<br/>artifact kept 30 days]
    end
    subgraph Docker
      INT[in-process every 5 min<br/>RUN_JOBS_EVERY_MINUTES] --> API
    end
    API[runJobs] --> J1[stop-forgotten-timers]
    API --> J2[recurring-tasks]
    API --> J3[notify-overdue-tasks · checkin-reminders<br/>site-numbers-reminder · lead-follow-ups]
    API --> J4[email-digests]
    API --> J5[purge-deleted: older than 30 days]
```

| Job                     | Module        | What it does                                                                                                                              |
| ----------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `stop-forgotten-timers` | time          | Stops timers left running past the idle limit and asks the person to confirm the time                                                     |
| `recurring-tasks`       | library       | Creates tasks from recurring templates on their days                                                                                      |
| `notify-overdue-tasks`  | notifications | Tells owners about tasks that went overdue                                                                                                |
| `checkin-reminders`     | checkins      | Reminds people who have not checked in by the company's reminder time                                                                     |
| `site-numbers-reminder` | sites         | Mondays: reminds site owners whose last-week numbers are missing                                                                          |
| `lead-follow-ups`       | leads         | Reminds lead owners of follow-ups that are due                                                                                            |
| `email-digests`         | digests       | After the digest time: the Owner's morning (and Monday weekly) summary and each person's day plan; once per person per day (`digestRuns`) |
| `purge-deleted`         | data          | Removes soft-deleted items older than 30 days                                                                                             |

- Every job is **safe to run twice**: it takes a `jobLocks` lock and relies on unique keys, so an overlapping or repeated tick does nothing extra.
- Jobs also run "on demand" when people use the app (for example, materialising recurring tasks when My Day loads), so nothing depends on the schedule being punctual.
- Backups: Atlas snapshots (if the plan has them), the nightly encrypted backup kept as a GitHub Actions artifact, and the Owner's monthly download from Settings → Data. The restore steps are in [RUNBOOK](./07-runbook.md).
