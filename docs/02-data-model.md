# 02 · Data model

This is the single source of truth for what GeekOS stores. The Mongoose models in
`server/src/modules/*/*.model.ts` implement exactly what is written here; if the two ever
disagree, fix one of them in the same pull request.

- [Storage conventions](#storage-conventions): how dates, money, durations and deletes are stored
- [Entity relationship diagrams](#entity-relationship-diagrams): the overview, then one diagram per domain
- [Collections](#collections): every field, index and rule
- [What is not stored](#what-is-not-stored): values that are always calculated

---

## Storage conventions

These rules apply to every collection. They exist so that nobody has to guess.

| Kind of value    | Stored as                                                 | Example                                                   | Why                                                                                                                  |
| ---------------- | --------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A moment in time | `Date` (BSON date, UTC)                                   | `startedAt: 2026-12-11T04:12:00Z`                         | One unambiguous instant; shown in each person's time zone                                                            |
| A calendar day   | `string` `YYYY-MM-DD` (type `LocalDay`)                   | `dueDay: "2026-12-14"`                                    | A due date or leave day is a day, not an instant. Strings compare and sort correctly and never shift with time zones |
| A month          | `string` `YYYY-MM` (type `LocalMonth`)                    | `period: "2026-12"`                                       | Scorecards are monthly                                                                                               |
| A duration       | integer minutes                                           | `estimateMinutes: 90`                                     | No floating-point rounding; `7h 30m` is formatted at the edge                                                        |
| Money            | `{ amountMinor: int, currency }`                          | `{ amountMinor: 450000, currency: "AED" }` = AED 4,500.00 | Integers avoid rounding errors; the currency travels with the amount                                                 |
| A reference      | `ObjectId` field named `<thing>Id`                        | `ownerId`, `departmentId`                                 | Naming makes references obvious                                                                                      |
| An enum          | lowercase `snake_case` string from `shared/src/constants` | `status: "in_review"`                                     | Readable in the database and shared with the client                                                                  |
| Delete           | `deletedAt: Date \| null` (soft delete)                   |                                                           | Anything deleted can be restored for 30 days (DATA-04); a nightly job purges older ones                              |
| Archive          | `archivedAt: Date \| null`                                |                                                           | Archived items are hidden from working lists but stay in reports                                                     |
| Audit stamps     | `createdAt`, `updatedAt` (Mongoose timestamps)            |                                                           | Every collection has them unless noted                                                                               |

**Which time zone is a `LocalDay` in?** The day belongs to the person it is about: a time entry's
`localDay` is in the time zone of the person who worked, a task's `dueDay` in its owner's time zone, a
leave day in the requester's. Company-wide days (holidays, site weeks) use the company time zone.

**Denormalised copies.** A few documents copy a value from another document so reports do not need a
join: `timeEntries.departmentId` and `siteId` are copied from the task when the entry is written. A copy
is never edited on its own; when the source changes, history keeps the old value on purpose (hours
logged on a site stay on that site even if the task moves).

---

## Entity relationship diagrams

### Overview

Every box is a collection. Lines show which collection holds the reference (the side with the
crow's foot holds many).

```mermaid
erDiagram
    DEPARTMENT ||--o{ SITE : "has"
    DEPARTMENT ||--o{ USER : "home of"
    DEPARTMENT ||--o{ TASK : "owns"
    DEPARTMENT ||--o| LEAD_PIPELINE : "has stages"
    USER ||--o{ TASK : "owns / reviews"
    USER ||--o| TIMER : "runs at most one"
    USER ||--o{ TIME_ENTRY : "logs"
    USER ||--o{ CHECKIN : "sends one a day"
    USER ||--o{ LEAVE : "requests"
    USER ||--o| COMPENSATION : "private pay data"
    USER ||--o{ SCORECARD_MEASURE : "is measured by"
    USER ||--o{ ONE_ON_ONE : "has"
    USER ||--o{ CS_LOG : "fills one a day"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ SESSION : "signs in with"
    SITE ||--o{ TASK : "is worked on in"
    SITE ||--o{ SITE_WEEK : "reports numbers"
    SITE ||--o{ LEAD : "brings in"
    TASK ||--o{ TIME_ENTRY : "collects"
    TASK ||--o{ COMMENT : "has"
    TASK }o--o| SOP : "made from"
    TASK }o--o| TASK_TEMPLATE : "made from"
    SOP ||--o{ SOP_VERSION : "keeps history in"
    SOP ||--o{ TASK_TEMPLATE : "drives"
    LEAD_PIPELINE ||--o{ LEAD : "stages"
```

Platform collections that hang off almost everything are left out above for readability:
`activity` (audit log), `notifications`, `sessions`, `passwordResets`, `pushSubscriptions`,
`wallLinks`, `digestRuns`, `counters`, `rateLimits`, `jobLocks`, `backupRecords`, `holidays`, `notes`, `settings`.

### 1 · Organisation and people

```mermaid
erDiagram
    SETTINGS {
        string _id "always 'company'"
        string name
        string defaultTimeZone "IANA, e.g. Asia/Dhaka"
        int[] weekendDays "0=Sun ... 6=Sat"
        int hoursPerDay
        string leadCurrency "AED"
        string payrollCurrency "BDT"
        int timerCapMinutes "default 600"
        int idlePromptMinutes "default 120"
        int timeEntryLockHours "default 24"
        object companyTarget "owner only"
    }
    DEPARTMENT {
        ObjectId _id
        string name
        string code UK "2-4 capitals, used in task codes"
        string color "#7c5cff"
        ObjectId leadId FK "USER"
        int order
        Date archivedAt
    }
    SITE {
        ObjectId _id
        string domain UK
        ObjectId departmentId FK
        ObjectId ownerId FK "USER"
        bool isClient
        string clientName
        string health "on_track | at_risk | behind"
        bool active
    }
    USER {
        ObjectId _id
        string name
        string email UK
        string passwordHash "never returned"
        string role "owner | admin | lead | member"
        ObjectId departmentId FK
        string timeZone
        int weeklyMinutes
        int[] workDays
        int annualLeaveDays
        string[] holidayGroups
        string status "active | inactive"
        object mfa "secret encrypted"
        object notificationPrefs
    }
    COMPENSATION {
        ObjectId _id
        ObjectId userId FK,UK
        object salary "money"
        object salaryCap "money"
        string capByDay "LocalDay"
        string growthNote
    }
    DEPARTMENT ||--o{ SITE : has
    DEPARTMENT ||--o{ USER : "home of"
    USER ||--o| DEPARTMENT : leads
    USER ||--o| COMPENSATION : "pay (owner + self only)"
    USER ||--o{ SITE : owns
```

### 2 · Work: tasks and time

```mermaid
erDiagram
    TASK {
        ObjectId _id
        string code UK "VG-12, never reused"
        ObjectId departmentId FK
        ObjectId siteId FK "optional"
        string title
        string description "markdown"
        string status "todo | in_progress | in_review | done"
        string priority "urgent | high | normal | low"
        ObjectId ownerId FK
        ObjectId reviewerId FK "optional"
        ObjectId createdById FK
        string startDay "LocalDay"
        string dueDay "LocalDay"
        string firstDueDay "set once, for on-time stats"
        int estimateMinutes
        object[] subtasks "embedded"
        object[] links "title + https url"
        ObjectId sopId FK "optional"
        ObjectId templateId FK "optional"
        string templateRunDay "with templateId: unique"
        ObjectId blockedByTaskId FK "optional"
        Date doneAt
        Date archivedAt
        Date deletedAt
    }
    SUBTASK {
        ObjectId _id
        string title
        ObjectId ownerId FK
        int estimateMinutes
        bool required
        int order
        Date doneAt
        ObjectId doneById FK
    }
    TIMER {
        ObjectId _id
        ObjectId userId FK,UK "one running timer per person"
        ObjectId taskId FK
        ObjectId subtaskId "optional"
        Date startedAt
        Date lastActivityAt
        string startRequestId "idempotency"
    }
    TIME_ENTRY {
        ObjectId _id
        ObjectId userId FK
        ObjectId taskId FK
        ObjectId subtaskId "optional"
        ObjectId departmentId FK "copied from task"
        ObjectId siteId FK "copied from task"
        int minutes
        string source "timer | manual | quick_add"
        string stopReason "manual | switched | cap | end_of_day | idle"
        Date startedAt
        Date endedAt
        string localDay "LocalDay in the worker's zone"
        string note
        Date lockedAt "createdAt + lock hours"
        Date deletedAt
    }
    COMMENT {
        ObjectId _id
        ObjectId taskId FK
        ObjectId authorId FK
        string body
        ObjectId[] mentionIds
        Date editedAt
        Date deletedAt
    }
    COUNTER {
        string _id "task:VG"
        int seq
    }
    TASK ||--|{ SUBTASK : embeds
    TASK ||--o{ TIME_ENTRY : collects
    TASK ||--o{ COMMENT : has
    TASK ||--o{ TIMER : "is timed by"
    TASK }o--o| TASK : "blocked by"
```

### 3 · Team rhythm: check-ins, leave, holidays

```mermaid
erDiagram
    CHECKIN {
        ObjectId _id
        ObjectId userId FK
        string day "LocalDay; unique with userId"
        string doneText
        string todayText
        string blockers
        Date submittedAt
    }
    LEAVE {
        ObjectId _id
        ObjectId userId FK
        string startDay
        string endDay
        string kind "annual | sick | other"
        int workingDays "counted when requested"
        string status "pending | approved | declined | cancelled"
        ObjectId requestedById FK "self, or admin booking"
        ObjectId decidedById FK
        Date decidedAt
        string note
        string decisionNote
    }
    HOLIDAY {
        ObjectId _id
        string day "LocalDay"
        string name
        string scope "all, or a holiday group"
    }
    CS_LOG {
        ObjectId _id
        ObjectId userId FK
        string day "unique with userId"
        int chats
        int firstReplyMinutes "average"
        int ordersConfirmed
        int complaints
    }
    USER ||--o{ CHECKIN : sends
    USER ||--o{ LEAVE : requests
    USER ||--o{ CS_LOG : fills
```

### 4 · Library: SOPs, templates, notes

```mermaid
erDiagram
    SOP {
        ObjectId _id
        string title
        string category
        int version
        ObjectId ownerId FK
        ObjectId departmentId FK "optional"
        string status "draft | live"
        string summary
        string body "markdown"
        object[] steps "title, required, estimateMinutes"
        int usedCount
    }
    SOP_VERSION {
        ObjectId _id
        ObjectId sopId FK
        int version "unique with sopId"
        string title
        string body
        object[] steps
        ObjectId editedById FK
    }
    TASK_TEMPLATE {
        ObjectId _id
        string title
        ObjectId sopId FK "optional"
        object[] steps "used when there is no SOP"
        ObjectId departmentId FK
        ObjectId siteId FK
        ObjectId ownerId FK
        ObjectId reviewerId FK
        string priority
        int estimateMinutes
        object recurrence "kind, weekday, monthDay"
        string nextRunDay "LocalDay"
        bool active
    }
    NOTE {
        ObjectId _id
        ObjectId authorId FK
        string kind "note | meeting | idea | link"
        string title
        string body
        string url
        bool pinned
        Date deletedAt
    }
    SOP ||--o{ SOP_VERSION : "history"
    SOP ||--o{ TASK_TEMPLATE : drives
```

### 5 · Growth: leads, site numbers, people development

```mermaid
erDiagram
    LEAD_PIPELINE {
        ObjectId _id
        ObjectId departmentId FK,UK
        object[] stages "key, label, outcome open|won|lost, order"
    }
    LEAD {
        ObjectId _id
        ObjectId departmentId FK
        ObjectId siteId FK
        string receivedDay
        object customer "name, phone, email"
        string area
        string job
        object value "money"
        string partner
        string stageKey
        ObjectId ownerId FK
        string followUpDay
        Date lastTouchedAt
        string source "manual | webhook"
        Date deletedAt
    }
    SITE_WEEK {
        ObjectId _id
        ObjectId siteId FK
        string weekStartDay "unique with siteId"
        int sessions
        int orders
        int leads
        string note
        ObjectId enteredById FK
    }
    SCORECARD_MEASURE {
        ObjectId _id
        ObjectId userId FK
        string period "YYYY-MM"
        string name
        number target
        number actual
        string unit
        string status "on_track | at_risk | off_track"
        int order
    }
    ONE_ON_ONE {
        ObjectId _id
        ObjectId userId FK "the person"
        ObjectId authorId FK "owner or admin"
        string metOnDay
        string goingWell
        string toWorkOn
        object[] actions "text, taskId"
        string nextOnDay
    }
    LEAD_PIPELINE ||--o{ LEAD : stages
    SITE ||--o{ SITE_WEEK : reports
    SITE ||--o{ LEAD : "brings in"
```

### 6 · Platform

```mermaid
erDiagram
    SESSION {
        ObjectId _id
        ObjectId userId FK
        string tokenHash UK "SHA-256; the raw token is only in the cookie"
        string userAgent
        Date lastUsedAt
        Date expiresAt "TTL index"
    }
    PASSWORD_RESET {
        ObjectId _id
        ObjectId userId FK
        string tokenHash UK
        Date expiresAt "TTL, 30 minutes"
        Date usedAt
    }
    NOTIFICATION {
        ObjectId _id
        ObjectId userId FK
        string type
        string title
        string body
        string entityType
        ObjectId entityId
        ObjectId actorId FK
        string dedupeKey UK "optional"
        Date readAt
    }
    PUSH_SUBSCRIPTION {
        ObjectId _id
        ObjectId userId FK
        string endpoint UK
        object keys
    }
    ACTIVITY {
        ObjectId _id
        ObjectId actorId FK
        string action
        string entityType
        ObjectId entityId
        ObjectId departmentId "for lead-scoped views"
        object before
        object after
        Date createdAt "TTL 12 months"
    }
    WALL_TOKEN {
        ObjectId _id
        string tokenHash UK
        string label
        Date revokedAt
    }
    RATE_LIMIT {
        string _id "bucket key"
        int count
        Date resetAt "TTL"
    }
    JOB_LOCK {
        string _id "job name"
        Date lockedUntil
        Date lastRunAt
    }
    BACKUP_RECORD {
        ObjectId _id
        string kind "nightly | manual | pre_restore"
        string location
        int sizeBytes
        string status
    }
```

---

## Collections

Each section lists the fields, then **indexes** and **rules** (things the database or the service
layer guarantees). `?` marks an optional field. Requirement IDs (e.g. TIME-02) point to the
[requirements analysis](./00-requirements.md).

### `settings`

One document, `_id: "company"`. Read on boot and cached for 60 s per server instance.

| Field                             | Type                        | Notes                                               |
| --------------------------------- | --------------------------- | --------------------------------------------------- |
| `name`, `logoUrl?`                | string                      |                                                     |
| `defaultTimeZone`                 | string                      | IANA zone; new people inherit it                    |
| `weekendDays`                     | int[]                       | Default `[5]` (Friday)                              |
| `hoursPerDay`                     | int                         | Default 8; used when a person has no own hours      |
| `monthlyCostHours`                | int                         | Default 160; salary ÷ this = cost per hour (REP-03) |
| `leadCurrency`, `payrollCurrency` | `AED` \| `BDT`              |                                                     |
| `timerCapMinutes`                 | int                         | Default 600 (A1, TIME-04)                           |
| `idlePromptMinutes`               | int                         | Default 120                                         |
| `timeEntryLockHours`              | int                         | Default 24 (TIME-06)                                |
| `companyTarget?`                  | `{ current, target, note }` | Owner only (ORG-06)                                 |

### `users`

| Field                              | Type                                                  | Notes                                                        |
| ---------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| `name`, `initials`                 | string                                                | Initials derived on save if empty                            |
| `email`                            | string                                                | Lower-cased, unique                                          |
| `passwordHash`                     | string                                                | Argon2id; `select: false`                                    |
| `mustChangePassword`               | bool                                                  | True after an admin sets a temporary password (AUTH-05)      |
| `role`                             | `owner` \| `admin` \| `lead` \| `member`              |                                                              |
| `title?`                           | string                                                | Job title                                                    |
| `departmentId?`                    | ObjectId → departments                                | Home department; a Lead's powers apply here                  |
| `timeZone`                         | string                                                | IANA zone                                                    |
| `weeklyMinutes`                    | int                                                   | Default 2400 (40 h) (A10)                                    |
| `workDays`                         | int[]                                                 | Default company work days                                    |
| `annualLeaveDays`                  | int                                                   |                                                              |
| `holidayGroups`                    | string[]                                              | e.g. `["bangladesh"]`; matched against `holidays.scope`      |
| `mission?`, `responsibilities`     | string, string[]                                      | Person page (PPL-02)                                         |
| `status`                           | `active` \| `inactive`                                | Inactive people cannot sign in but stay in reports (AUTH-08) |
| `failedLoginCount`, `lockedUntil?` | int, Date                                             | Lockout after 5 failures for 15 min (AUTH-06)                |
| `mfa`                              | `{ enabled, secretEncrypted?, recoveryCodeHashes[] }` | AUTH-07; secret encrypted with `MFA_ENCRYPTION_KEY`          |
| `notificationPrefs`                | `{ [type]: { inApp, email, push } }`                  | PLUS-01                                                      |
| `lastSeenAt?`                      | Date                                                  |                                                              |

- **Indexes:** `email` unique; `{ departmentId: 1, status: 1 }`.
- **Rules:** at least one active `owner` must exist; the service refuses any change that would remove the last one.

### `compensations`

Private pay data lives in its own collection, not on `users`, so no ordinary user query can ever
return it by accident (see [ADR 0004](./adr/0004-private-data-in-own-collection.md)).

| Field         | Type             | Notes                     |
| ------------- | ---------------- | ------------------------- |
| `userId`      | ObjectId → users | Unique                    |
| `salary`      | money            | Monthly, payroll currency |
| `salaryCap?`  | money            | GRW-01                    |
| `capByDay?`   | LocalDay         |                           |
| `growthNote?` | string           |                           |

- **Rules:** readable by the Owner and by the person themselves only; writable by the Owner only.

### `departments`

| Field         | Type             | Notes                                                                                     |
| ------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| `name`        | string           |                                                                                           |
| `code`        | string           | 2–4 capitals, unique, used in task codes (`VG-12`) and never changed after the first task |
| `color`       | string           | Hex colour used in every chart (ORG-02)                                                   |
| `leadId?`     | ObjectId → users |                                                                                           |
| `order`       | int              | Display order                                                                             |
| `archivedAt?` | Date             |                                                                                           |

### `sites`

| Field                     | Type                                | Notes                                    |
| ------------------------- | ----------------------------------- | ---------------------------------------- |
| `domain`                  | string                              | Lower-cased, unique                      |
| `departmentId`            | ObjectId                            |                                          |
| `ownerId?`                | ObjectId → users                    | Person responsible for numbers (SITE-01) |
| `isClient`, `clientName?` | bool, string                        |                                          |
| `health`                  | `on_track` \| `at_risk` \| `behind` | Set by Leads (BOARD-07)                  |
| `note?`, `active`         | string, bool                        |                                          |

### `tasks`

| Field                                      | Type                                             | Notes                                                                                                   |
| ------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `code`                                     | string                                           | `<dept code>-<n>` from `counters`; unique, never reused (TASK-02)                                       |
| `departmentId`, `siteId?`                  | ObjectId                                         |                                                                                                         |
| `title`, `description?`                    | string                                           | Description is markdown                                                                                 |
| `status`                                   | `todo` \| `in_progress` \| `in_review` \| `done` | Changes only through the transition table (see [data flows](./03-data-flows.md#task-life-cycle))        |
| `priority`                                 | `urgent` \| `high` \| `normal` \| `low`          |                                                                                                         |
| `ownerId`, `reviewerId?`, `createdById`    | ObjectId → users                                 |                                                                                                         |
| `startDay?`, `dueDay?`                     | LocalDay                                         | In the owner's time zone                                                                                |
| `firstDueDay?`                             | LocalDay                                         | Set the first time `dueDay` is set and never changed; a later `dueDay` marks the task "moved" (TASK-07) |
| `estimateMinutes?`                         | int                                              |                                                                                                         |
| `subtasks`                                 | subtask[]                                        | Embedded: always read with the task (TASK-05/06)                                                        |
| `links`                                    | `{ title, url }[]`                               | https only (TASK-13)                                                                                    |
| `sopId?`, `templateId?`, `templateRunDay?` |                                                  | Where the task came from (TASK-12, TPL-02)                                                              |
| `blockedByTaskId?`                         | ObjectId                                         | TASK-15                                                                                                 |
| `doneAt?`, `archivedAt?`, `deletedAt?`     | Date                                             |                                                                                                         |

Embedded **subtask**: `_id, title, ownerId?, estimateMinutes?, required, order, doneAt?, doneById?`.

- **Indexes:** `code` unique; `{ ownerId: 1, status: 1, dueDay: 1 }` (My Day); `{ departmentId: 1, status: 1, dueDay: 1 }` (boards); `{ siteId: 1, status: 1 }`; `{ reviewerId: 1, status: 1 }` (review inbox); `{ templateId: 1, templateRunDay: 1 }` unique where both exist (no duplicate recurring task, NFR-09); text index on `title`.
- **Rules:** a task cannot become `done` while a required subtask is open (TASK-06). Permanent delete is Owner-only (TASK-11).

### `counters`

`{ _id: "task:VG", seq: 12 }`. The next code comes from one atomic `findOneAndUpdate` with `$inc`,
so two people creating tasks at once never get the same number.

### `timers`

| Field                  | Type     | Notes                                                                                     |
| ---------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `userId`               | ObjectId | **Unique**: the database itself makes a second running timer impossible (TIME-01, NFR-09) |
| `taskId`, `subtaskId?` | ObjectId |                                                                                           |
| `startedAt`            | Date     | The server's clock, never the browser's (TIME-02)                                         |
| `lastActivityAt`       | Date     | Refreshed by the client while the person is active; drives the idle prompt                |
| `startRequestId`       | string   | Idempotency key: a repeated start with the same key returns the same timer                |

### `timeEntries`

| Field                            | Type                                                      | Notes                                                                                         |
| -------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `userId`, `taskId`, `subtaskId?` | ObjectId                                                  |                                                                                               |
| `departmentId`, `siteId?`        | ObjectId                                                  | Copied from the task at write time (reports)                                                  |
| `minutes`                        | int                                                       | 1 – `timerCapMinutes`; under 1 minute is discarded (TIME-03)                                  |
| `source`                         | `timer` \| `manual` \| `quick_add`                        |                                                                                               |
| `stopReason?`                    | `manual` \| `switched` \| `cap` \| `end_of_day` \| `idle` | Timer entries only                                                                            |
| `startedAt?`, `endedAt?`         | Date                                                      | Timer entries only                                                                            |
| `localDay`                       | LocalDay                                                  | The day in the worker's time zone; never in the future                                        |
| `note?`                          | string                                                    |                                                                                               |
| `requestId?`                     | string                                                    | Idempotency key sent by the client, so a double tap on a slow phone never logs twice          |
| `lockedAt`                       | Date                                                      | `createdAt + timeEntryLockHours`; after it only Owner/Admin may edit, with a reason (TIME-06) |
| `deletedAt?`                     | Date                                                      |                                                                                               |

- **Indexes:** `{ userId: 1, localDay: 1 }`; `{ localDay: 1 }`; `{ taskId: 1 }`; `{ departmentId: 1, localDay: 1 }`; `{ siteId: 1, localDay: 1 }`; `{ userId: 1, requestId: 1 }` unique where `requestId` exists (idempotent manual log).

### `comments`

`taskId, authorId, body, mentionIds[], editedAt?, deletedAt?`. Index `{ taskId: 1, createdAt: 1 }`.

### `checkins`

`userId, day, doneText, todayText, blockers?, submittedAt`. Unique `{ userId: 1, day: 1 }`; editable
the same day only (CHK-01).

### `leaves`

| Field                                                  | Type                                                 | Notes                                                              |
| ------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------ |
| `userId`, `requestedById`                              | ObjectId                                             | `requestedById` differs when an admin books for someone (LEAVE-02) |
| `startDay`, `endDay`                                   | LocalDay                                             | Inclusive                                                          |
| `kind`                                                 | `annual` \| `sick` \| `other`                        |                                                                    |
| `workingDays`                                          | int                                                  | Counted at request time without weekends and holidays (LEAVE-01)   |
| `status`                                               | `pending` \| `approved` \| `declined` \| `cancelled` |                                                                    |
| `decidedById?`, `decidedAt?`, `decisionNote?`, `note?` |                                                      |                                                                    |

Indexes: `{ userId: 1, startDay: 1 }`, `{ status: 1, startDay: 1 }`.

### `holidays`

`day, name, scope` (`all` or a holiday group). Unique `{ day: 1, scope: 1 }`.

### `csLogs`

`userId, day, chats, firstReplyMinutes, ordersConfirmed, complaints`. Unique `{ userId: 1, day: 1 }`.

### `sops` and `sopVersions`

`sops`: `title, category, version, ownerId, departmentId?, status (draft|live), summary, body, steps[{ title, required, estimateMinutes? }], usedCount, deletedAt?`. Text index on `title` and `body`.

Every save of a live SOP first copies the previous content to `sopVersions`
(`sopId, version, title, body, steps, editedById`), unique `{ sopId: 1, version: 1 }` (SOP-03).

### `taskTemplates`

| Field                                               | Type                                                                    | Notes                               |
| --------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| `title`, `sopId?`, `steps`                          |                                                                         | Steps come from the SOP when linked |
| `departmentId`, `siteId?`, `ownerId`, `reviewerId?` | ObjectId                                                                | Copied to each task created         |
| `priority`, `estimateMinutes?`                      |                                                                         |                                     |
| `recurrence`                                        | `{ kind: none\|workdays\|weekly\|monthly, weekday?, monthDay? (1–28) }` | TPL-01                              |
| `nextRunDay?`                                       | LocalDay                                                                | Company time zone                   |
| `active`                                            | bool                                                                    |                                     |

Index `{ active: 1, nextRunDay: 1 }`.

### `notes`

`authorId, kind (note|meeting|idea|link), title, body?, url?, pinned, deletedAt?`. Index
`{ pinned: -1, updatedAt: -1 }`.

### `leadPipelines` and `leads`

`leadPipelines`: one per department (`departmentId` unique) with ordered `stages[{ key, label, outcome: open|won|lost, order }]`. Default stages: New, Contacted, Quoted (open), Won, Lost (LEAD-02).

`leads`: `departmentId, siteId?, receivedDay, customer{ name, phone?, email? }, area?, job?, value? (money), partner?, stageKey, ownerId?, followUpDay?, lastTouchedAt, source (manual|webhook), note?, deletedAt?`.
Indexes `{ departmentId: 1, receivedDay: -1 }`, `{ departmentId: 1, stageKey: 1 }`, `{ followUpDay: 1 }`.
Customer details are personal data: they are left out of CSV exports unless the person exporting is Owner or Admin.

### `siteWeeks`

`siteId, weekStartDay, sessions, orders, leads, note?, enteredById`. Unique `{ siteId: 1, weekStartDay: 1 }` (SITE-01).

### `scorecardMeasures` and `oneOnOnes`

`scorecardMeasures`: `userId, period, name, target, actual?, unit?, status, note?, order`. Index `{ userId: 1, period: 1 }` (GOAL-01).

`oneOnOnes`: `userId, authorId, metOnDay, goingWell?, toWorkOn?, actions[{ text, taskId? }], nextOnDay?`. Index `{ userId: 1, metOnDay: -1 }`. Readable by the person, Admins and the Owner (ONE-01).

### Platform collections

| Collection                        | Fields                                                                             | Indexes and rules                                                                                                                                                  |
| --------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sessions`                        | `userId, tokenHash, userAgent?, lastUsedAt, expiresAt`                             | `tokenHash` unique; TTL on `expiresAt`; deleting a user's sessions signs them out everywhere (AUTH-02)                                                             |
| `passwordResets`                  | `userId, tokenHash, expiresAt, usedAt?`                                            | TTL 30 min (AUTH-04)                                                                                                                                               |
| `notifications`                   | `userId, type, title, body, entityType?, entityId?, actorId?, dedupeKey?, readAt?` | `{ userId: 1, readAt: 1, createdAt: -1 }`; `dedupeKey` unique where present; TTL 180 days                                                                          |
| `pushSubscriptions`               | `userId, endpoint, keys{ p256dh, auth }, userAgent?`                               | `endpoint` unique; removed when the push service answers 404/410                                                                                                   |
| `activity`                        | `actorId?, action, entityType, entityId, departmentId?, before?, after?`           | `{ entityType: 1, entityId: 1, createdAt: -1 }`, `{ departmentId: 1, createdAt: -1 }`; TTL 365 days; append-only (the model refuses updates and deletes) (DATA-03) |
| `wallLinks`                       | `_id: "wall", tokenHash, createdById, createdAt`                                   | One document: the single live wall link; making a new one replaces it, revoking deletes it (WALL-02)                                                               |
| `rateLimits`                      | `_id (bucket key), count, resetAt`                                                 | TTL on `resetAt`; shared by every server instance (NFR-13)                                                                                                         |
| `jobLocks`                        | `_id (job name), lockedUntil, lastRunAt?`                                          | Makes sure only one instance runs a scheduled job at a time                                                                                                        |
| `backupRecords`                   | `kind, location, sizeBytes?, status, fileId?, startedAt, finishedAt?`              | Lists backups for the Owner (DATA-01)                                                                                                                              |
| `digestRuns`                      | `userId, day, kind, createdAt`                                                     | `{ userId, day, kind }` unique, so each digest email goes once a day; TTL 60 days (PLUS-05)                                                                        |
| `backups.files`, `backups.chunks` | GridFS                                                                             | Copies saved before a restore; newest 3 kept (DATA-02)                                                                                                             |

---

## What is not stored

These are always calculated from the records above, so they can never drift out of date:

- **Hours logged** on a task, a person, a site or a day: summed from `timeEntries`.
- **On-time rate**: from `tasks.doneAt`, `dueDay` and `firstDueDay`.
- **Leave balance**: `annualLeaveDays` minus approved `leaves.workingDays` in the calendar year.
- **Check-in streak** and **badges** (BDG-01): from `checkins`, `tasks` and `scorecardMeasures`.
- **Capacity and utilisation**: from `weeklyMinutes`, `workDays`, `holidays` and `leaves`.
- **Cost per site** (Owner only): from `timeEntries` and `compensations`.
- **Win rate and pipeline totals**: from `leads`.
