# 00 · GeekOS requirements analysis

> Copy of the requirements analysis in Claude Docs ("GeekOS requirements analysis", 11 Dec 2026), kept here so the requirement IDs used in code and docs sit next to the code. Diagrams exist only in the original. When requirements change, update both.

AdGeek work OS · functional and non-functional requirements · 2026-12-11 · @adsavvy

## Executive summary

GeekOS should be rebuilt as a React + Express + MongoDB (MERN) app that keeps every module of the demo, fixes 12 defects found in the audit, and adds 10 complementary features. For a team of 5–10 the data fits the free MongoDB tier for years, and the whole stack can run at $0 a month.

The demo is a strong product spec. It already covers 14 modules: tasks with subtasks, live timers, My Day, department boards, review and approval, daily check-ins, attendance and leave, an SOP library with recurring templates, HomeCore leads, weekly site numbers, scorecards and 1:1s, a command center, reports and a wall screen. Its backend is PHP + MySQL (`api.php`), and the demo replays it in the browser with sample data.

**Decisions this report recommends**

- **Stack:** React 18 + Vite + TypeScript on the front end, Express on Node 20 as the API, MongoDB Atlas as the database. One Git repo, two deployables.
- **Hosting now:** Vercel for the front end and API, MongoDB Atlas free cluster for data. Vercel's free Hobby plan is limited to non-commercial, personal use, so treat it as a pilot and plan the move to your own server early.
- **Hosting later:** the same code runs in Docker on your server. No Vercel-only APIs in the core.
- **Scheduled work:** the free Vercel plan runs cron jobs only once a day, so recurring tasks are created on demand when someone opens the app (the demo already does this), and nightly backups run from GitHub Actions.
- **Live updates:** short polling (30–60 s) instead of WebSockets for v1. It is cheaper on serverless and good enough for a team this size.
- **Data safety:** three backup copies (Atlas snapshots, nightly export to Google Drive, monthly owner download), plus soft delete on everything.

**Size of the job:** about 110 functional requirements across 15 modules. One full-stack developer can ship it in roughly 12–14 weeks in 4 phases; two developers in about 8–10 weeks. These are estimates to check against your team's pace.

## Audit of the current demo

The demo's screens and rules are sound and should be kept as the baseline; the problems are in timer handling, hard-coded people and places, mobile interaction, and permission checks that the real API must enforce.

### Modules in the demo

| Module | What it does today | Keep as is? |
|---|---|---|
| Command Center | 7-day team hours stacked by department, tasks done vs due, overdue, sites on track, "Team now" table, department table, approval inbox, company target (owner only) | Yes, plus filters |
| My Day | Punch card of today's time, quick-add task, tabs (Today, This week, Overdue, Waiting for review, Later, Done), tasks grouped by site, monthly targets, customer service log, leave balance | Yes |
| Department boards | Timeline (14 days, one row per site), List, Kanban with drag to change status, site health, people | Yes, fix mobile |
| Task detail | Status flow, subtasks with owners and their own timers, comments, time log, activity, SOP link, archive, owner-only delete | Yes, add attachments |
| Check-in | Pre-filled daily check-in, team feed, blockers, weekly attendance grid, leave and holidays, hours vs 40 h per person | Yes |
| Library | SOPs (markdown, steps become subtasks), templates and recurring tasks (daily, weekly, monthly), notes (note, meeting, idea, link, pinning) | Yes |
| HomeCore leads | Monthly pipeline (New → Contacted → Quoted → Won/Lost), value in AED, partner, win rate, leads by site, CSV | Generalise to all departments |
| Site numbers | Weekly sessions, orders, leads per site, 12-week trend chart, week-over-week change, health, CS log summary | Yes, automate later |
| Reports | Timesheet heatmap, hours by department and person, hours or cost by site (owner sees BDT cost), on-time rate, CSV | Yes, add PDF |
| People and person page | Profiles, mission, responsibilities, monthly scorecard, time by site, 1:1 notes, leave, growth path with salary cap, badges | Yes |
| Settings | Company target, departments, sites, backups, restore, activity log | Yes |
| Wall screen | Dark full-screen board: who is working now, live timers, hours by department, alerts, CS today; refreshes every 60 s | Yes |
| Account | Change password, add to home screen, sign out | Add reset by email |

### Defects and gaps found

| # | Finding | Effect | Fix in the rebuild |
|---|---|---|---|
| A1 | A timer can run forever. Today the punch card shows **61 h 28 m** on one task and the hour scale breaks (00–82). The server caps a stopped timer at 10 h, but the screen does not. | Wrong hours on every report until someone notices | Auto-stop at a set cap (default 10 h), "still working?" prompt after 2 h idle, never span past midnight without asking |
| A2 | Time zone is fixed to Asia/Dubai and the weekend to Friday, but the team is paid in BDT and holidays mention "Team in Bangladesh". | Check-in times and day boundaries are off by 2 hours for Bangladesh staff | Time zone and weekend per user and per company |
| A3 | Names "Tasif or Forkan" are written into screens and permission messages. | Breaks when roles change or someone is hired | All wording driven by role |
| A4 | "HomeCore leads" is tied to one department. | VapeGeek and AudioGeek cannot track enquiries | Generic Leads module with a pipeline per department |
| A5 | The task detail says time entries lock after 24 hours, but nothing enforces it. | Old hours can be edited silently | Enforce lock on the server; admin can unlock with a reason |
| A6 | The demo backend skips permission checks on several actions (cancel leave, delete holiday, delete lead, edit site, edit goal, delete template). | Any member could change other people's data | Every write checked on the server against the role matrix |
| A7 | Kanban uses HTML drag and drop, which does not work on phones. | Status cannot be changed by drag on mobile | Touch-friendly drag (dnd-kit) plus a status menu on every card |
| A8 | Timeline and Kanban need 1,000 px of width. | Sideways scrolling on phones | Mobile shows an agenda list and swipeable columns |
| A9 | Every action reloads the whole page's data. | Slow, jumpy feel on weak connections | Cached queries with instant (optimistic) updates |
| A10 | Capacity assumes 8 h a day and 40 h a week for everyone; cost assumes 160 h a month. | Wrong utilisation and cost for part-timers | Hours per person and per month in settings |
| A11 | Passwords are reset only by an admin; no email reset, no two-step login. | Lock-outs and weak account security | Email reset link and optional authenticator-app code |
| A12 | No notifications, no search, no attachments. The search icon exists but no search screen. | People miss reviews and leave decisions | See complementary features |

## Users, roles and permissions

GeekOS keeps the demo's four roles: Owner, Admin, Lead and Member. Every rule below is checked by the API, never only hidden in the screen.

Today's team maps as: Forkan Ramim (Owner), Kazi Tasif (Admin), Arman Hossen and Fuad Sazid (Leads), Irfan Uddin (Member). A Lead's powers apply to their own department only.

| Action | Owner | Admin | Lead | Member |
|---|---|---|---|---|
| See and work on own tasks, subtasks, time, check-ins | Yes | Yes | Yes | Yes |
| Create tasks for someone else | Yes | Yes | Own dept | No |
| Edit any task | Yes | Yes | Own dept | Own, created, reviewing, or has a subtask |
| Approve or send back work | Yes | Yes | Own dept, not own tasks | Only as named reviewer |
| Archive a task | Yes | Yes | Own dept | Own |
| Delete a task permanently | Yes | No | No | No |
| Edit or delete time entries after 24 h | Yes | Yes, with reason | No | No |
| Approve leave, add holidays | Yes | Yes | No | No |
| Write and edit SOPs and templates | Yes | Yes | Yes | No (can use them) |
| Delete SOPs | Yes | Yes | No | No |
| Fill site numbers | Yes | Yes | Own dept sites | Sites they own |
| Set scorecard measures | Yes | Yes | Own dept members | No |
| Write 1:1 notes | Yes | Yes | No | No (reads own) |
| Manage people, departments, sites | Yes | Yes | No | No |
| Set Owner or Admin role | Yes | No | No | No |
| See salaries, team cost, company target | Yes | No | No | Own salary and growth path only |
| Backups, restore, company settings | Yes | No | No | No |
| Activity log | Yes | Yes | Own dept | No |

**Rules that apply everywhere**

- Salary, salary cap and growth note are removed from API responses for everyone except the Owner and the person themselves (field-level filtering, not just hidden fields).
- An inactive person cannot sign in, but their history stays in every report.
- At least one active Owner must exist at all times; the API refuses the change that would remove the last one.
- Optional later role: **Client viewer**, read-only access to their own sites' numbers and reports (e.g. Mohib, Anowar LLC, HomeGeek).

## Functional requirements

Every feature in the demo is a Must; Should and Could mark additions that can slip a phase without hurting launch. Priorities follow MoSCoW: Must = launch blocker, Should = planned for v1, Could = after launch.

### 1. Sign-in and accounts

| ID | Requirement | Priority |
|---|---|---|
| AUTH-01 | Sign in with email and password. Session kept in a secure, httpOnly cookie, "remember me" for 30 days. | Must |
| AUTH-02 | Sign out on this device, or on all devices. | Must |
| AUTH-03 | Change own password; at least 10 characters, common passwords refused. | Must |
| AUTH-04 | Forgot password: emailed one-time link, valid 30 minutes. | Should |
| AUTH-05 | Admin adds a person with a temporary password; the person must change it at first sign-in. | Must |
| AUTH-06 | Account locks for 15 minutes after 5 failed sign-ins. | Must |
| AUTH-07 | Optional two-step sign-in with an authenticator app; required for the Owner. | Should |
| AUTH-08 | Deactivating a person blocks sign-in, ends their sessions, stops their timer and keeps their history. | Must |

### 2. Company setup

| ID | Requirement | Priority |
|---|---|---|
| ORG-01 | Company profile: name, logo, default time zone, weekend days, hours per day, lead currency (AED) and payroll currency (BDT). | Must |
| ORG-02 | Departments: name, 2–4 letter code used in task numbers, colour, lead, order, archive. | Must |
| ORG-03 | Sites: domain, department, owner, own or client, client name, note, health (on track, at risk, behind), active. | Must |
| ORG-04 | Holidays with a scope: everyone, or a group such as "Bangladesh team". | Must |
| ORG-05 | Per-person settings: time zone, weekly hours, working days, annual leave days. | Must |
| ORG-06 | Company target (now, target, note), visible to the Owner only. | Must |

### 3. Tasks and subtasks

| ID | Requirement | Priority |
|---|---|---|
| TASK-01 | Create a task: title, details, department, site, owner, optional reviewer, priority (urgent, high, normal, low), estimate in hours, start, due, subtasks one per line. | Must |
| TASK-02 | Each task gets a code per department (VG-12) that is never reused. | Must |
| TASK-03 | Status flow To do → In progress → Waiting for review → Done. Starting a timer moves To do to In progress. | Must |
| TASK-04 | Marking done a task that has a reviewer sends it to review, unless the person is an approver. | Must |
| TASK-05 | Subtasks: title, owner, estimate, done, order, and their own timer. | Must |
| TASK-06 | Required subtasks: a task cannot be marked done while a required subtask is open. | Must |
| TASK-07 | Moving a due date later keeps the first due date; the task then counts as "moved" in on-time stats. | Must |
| TASK-08 | "Move to tomorrow" in one tap. | Must |
| TASK-09 | Comments with @mentions; an edited comment shows "edited". | Must |
| TASK-10 | Activity history per task: who changed what, and when. | Must |
| TASK-11 | Archive and restore. Permanent delete by the Owner only, after typing DELETE. | Must |
| TASK-12 | A task made from an SOP links back to it. | Must |
| TASK-13 | Attachments: links (Drive, Docs) in v1, file upload later. | Should |
| TASK-14 | Bulk edit owner, due date and status for several tasks. | Should |
| TASK-15 | "Blocked by" link to another task. | Could |

### 4. Time tracking

| ID | Requirement | Priority |
|---|---|---|
| TIME-01 | One running timer per person, on a task or a subtask. Starting another stops and logs the first. | Must |
| TIME-02 | The timer lives on the server from its start time, so it survives a closed browser and a change of device. | Must |
| TIME-03 | Runs under 1 minute are discarded. | Must |
| TIME-04 | Auto-stop at a cap (default 10 h) and at the person's end of day; "still working?" prompt after 2 h idle. | Must |
| TIME-05 | Quick add +15 m and +30 m; log time with hours, day (never in the future) and note. | Must |
| TIME-06 | Entries lock 24 h after they are made. Owner or Admin can change them with a reason, which is logged. | Must |
| TIME-07 | Punch card: today's entries on an hour scale with a "now" line; the scale stays within the day. | Must |
| TIME-08 | The running timer is always visible: sidebar card on desktop, top bar on mobile, browser tab title. | Must |
| TIME-09 | Weekly timesheet submit and lock by a Lead or Admin. | Could |

### 5. My Day

| ID | Requirement | Priority |
|---|---|---|
| DAY-01 | Move day by day, with a Today button. | Must |
| DAY-02 | Tabs with counts: Today, This week, Overdue, Waiting for review, Later, Done. | Must |
| DAY-03 | Quick-add bar: title, site, priority, hours, or "From SOP". | Must |
| DAY-04 | Tasks grouped by site, with time logged per group. | Must |
| DAY-05 | Cards: done today, overdue, check-in streak. | Must |
| DAY-06 | My targets for the month, with status. | Must |
| DAY-07 | Customer service log: chats, average first reply in minutes, orders confirmed, complaints. | Must |
| DAY-08 | Leave balance and "Request leave". | Must |
| DAY-09 | Drag to set my own order for today's list. | Could |

### 6. Department boards

| ID | Requirement | Priority |
|---|---|---|
| BOARD-01 | Department switcher with open-task counts. | Must |
| BOARD-02 | Timeline: 14 days, one row per site, bars from start to due, colour by status, late in red, today line, days off shaded, week back/forward. | Must |
| BOARD-03 | List grouped by status, with approve and send back inline. | Must |
| BOARD-04 | Kanban with 4 columns; drag works with mouse and touch; a status menu on every card as fallback. | Must |
| BOARD-05 | Summary strip: open, waiting, overdue, done in 30 days, hours logged, open work estimated. | Must |
| BOARD-06 | Filters (owner, site, priority, due range) saved per person. | Should |
| BOARD-07 | Leads change site health from the board. | Must |
| BOARD-08 | Under 900 px wide the timeline becomes a dated agenda list. | Must |

### 7. Review and approvals

| ID | Requirement | Priority |
|---|---|---|
| REV-01 | "Needs your call" inbox for task reviews and leave requests, with a badge count. | Must |
| REV-02 | Approve, or send back with a required comment that is added to the task. | Must |
| REV-03 | The task owner is notified of the decision. | Must |
| REV-04 | Items waiting more than 24 h are flagged on Command Center and the wall screen. | Should |

### 8. Check-in, attendance and leave

| ID | Requirement | Priority |
|---|---|---|
| CHK-01 | Daily check-in (done yesterday, today, blockers), pre-filled from yesterday's time and today's tasks; editable the same day. | Must |
| CHK-02 | Team feed: time sent, plan, blockers highlighted, who has not checked in, who is on leave. | Must |
| CHK-03 | Streak counts working days only and skips leave and holidays. | Must |
| CHK-04 | Reminder at a set local time if no check-in was sent. | Should |
| ATT-01 | Weekly attendance grid: hours per day; L = leave, H = holiday, off; a missing working day in red. | Must |
| ATT-02 | "This week so far": hours against each person's weekly target, and tasks due this week that are done. | Must |
| LEAVE-01 | Request leave: first and last day, kind (annual, sick, other), note; working days counted without weekends and holidays. | Must |
| LEAVE-02 | Owner or Admin approves or declines; they can book leave for others, approved at once. | Must |
| LEAVE-03 | Annual balance per calendar year, with a carry-over rule. | Should |
| LEAVE-04 | Cancel own pending request; Admin can remove any. | Must |
| LEAVE-05 | Month calendar of leave and holidays. | Should |

### 9. Library: SOPs, templates, notes

| ID | Requirement | Priority |
|---|---|---|
| SOP-01 | SOP: title, category, version, owner, live or draft, summary, full text (headings, bullets, numbered steps), steps that become subtasks, times used. | Must |
| SOP-02 | "Use as template" creates a task with those subtasks. | Must |
| SOP-03 | Earlier versions kept, with a compare view. | Should |
| TPL-01 | Templates: title, from SOP or own steps, owner, site, estimate, repeat (none, every work day, weekly, monthly on day 1–28), next date, active. | Must |
| TPL-02 | Recurring tasks are created exactly once per due date, even if two people open the app at the same moment, and missed dates catch up. | Must |
| TPL-03 | "Create now" on any template. | Must |
| NOTE-01 | Notes: kind (note, meeting, idea, link), title, text, https link, pin; filters All, Pinned, Meetings, Ideas, Links, Mine. | Must |
| NOTE-02 | Turn lines in a meeting note into tasks. | Could |

### 10. Leads

| ID | Requirement | Priority |
|---|---|---|
| LEAD-01 | Lead: date, customer, area, job, source site, value and currency, partner, stage, owner, note. | Must |
| LEAD-02 | A pipeline per department with its own stages (default New, Contacted, Quoted, Won, Lost). | Should |
| LEAD-03 | Month view: new leads vs last month, % sent to partners, jobs won and value, win rate, stage bar, leads by site. | Must |
| LEAD-04 | Filters (this month, all open, won, lost) and CSV export. | Must |
| LEAD-05 | Follow-up date with reminder; leads untouched for 3 days are flagged. | Should |
| LEAD-06 | Website forms (WordPress, Elementor) post new leads straight in through a secured webhook. | Could |

### 11. Site numbers and customer service

| ID | Requirement | Priority |
|---|---|---|
| SITE-01 | Weekly numbers per site: sessions, orders, leads, note, health. Only the site owner, their Lead or an Admin can enter them. | Must |
| SITE-02 | 12-week trend of orders and leads; change vs the week before per site. | Must |
| SITE-03 | "Numbers filled" count, list of missing sites, and a Monday reminder to their owners. | Must |
| SITE-04 | Weekly customer service table per person: days, chats, average first reply (red over 15 min), orders, complaints. | Must |
| SITE-05 | Page per site: number history, tasks and hours spent on it. | Should |
| SITE-06 | Sessions filled from Google Search Console or GA4, orders from WooCommerce. | Could |

### 12. People and growth

| ID | Requirement | Priority |
|---|---|---|
| PPL-01 | People directory with department, role and active status. | Must |
| PPL-02 | Person page: mission, responsibilities, sites owned, time by site this month, done, on-time %, open. | Must |
| GOAL-01 | Monthly scorecard: measure, target, actual, status, note; summary of the last 4 months. | Must |
| GOAL-02 | Copy last month's measures into a new month. | Should |
| ONE-01 | 1:1 notes: met on, going well, to work on, agreed actions, next 1:1; seen by the person, Admins and the Owner. | Must |
| ONE-02 | Agreed actions become tasks. | Should |
| GRW-01 | Growth path: salary now, cap by a date, note; Owner and the person only. | Must |
| BDG-01 | Badges: 5+ check-ins in a row, 85%+ on time, 80%+ measures on track. | Must |

### 13. Command Center, reports and wall screen

| ID | Requirement | Priority |
|---|---|---|
| CMD-01 | Command Center: 7-day hours by department against the team plan, done vs planned, overdue, sites on track, "Team now", departments needing attention, approval inbox, company target. | Must |
| CMD-02 | Date range and department filters. | Should |
| REP-01 | Reports for this week, this month or a custom range, with back and forward. | Must |
| REP-02 | Timesheet heatmap per person per day (per week when over 14 days). | Must |
| REP-03 | Hours by department and person; hours by site, or cost by site for the Owner (salary ÷ monthly hours). | Must |
| REP-04 | KPIs: team hours vs capacity, finished vs due, on-time %, average day. | Must |
| REP-05 | CSV export of time entries. PDF of any report. | Must (PDF Should) |
| REP-06 | Monthly client report per client site: hours, tasks done, numbers, as a PDF. | Should |
| WALL-01 | Wall screen: who is working with live timers, today by department, alerts, customer service today; refresh every 60 s or less; screen stays awake. | Must |
| WALL-02 | Read-only wall link with its own token for a TV that is not signed in. | Should |

### 14. Data safety and admin

| ID | Requirement | Priority |
|---|---|---|
| DATA-01 | Automatic daily backup; the last 30 kept. | Must |
| DATA-02 | Owner downloads a full backup; restore needs typing RESTORE and saves a backup first. | Must |
| DATA-03 | Activity log of every change, filterable, kept 12 months. | Must |
| DATA-04 | Soft delete: anything deleted can be recovered for 30 days. | Must |
| DATA-05 | One-time import of the existing data (demo JSON or MySQL). | Must |

## Complementary features (module 15)

Ten additions make the demo's flows easier to live with every day; the first four belong in v1 because the demo has nothing that tells people when something needs them.

| ID | Feature | Why it helps | Priority |
|---|---|---|---|
| PLUS-01 | **Notification centre**: bell with unread count for reviews, decisions, mentions, assignments, leave, overdue tasks, missing numbers. Each person picks in-app, email or phone push per type. | Today people only learn about a review by opening the right page | Must |
| PLUS-02 | **Installable app (PWA)** with phone push notifications and a home-screen icon; timer controls work from the lock-screen notification where the phone allows it. | Feels like a native app without app-store cost | Must |
| PLUS-03 | **Search and command bar** (Ctrl+K / ⌘K): find tasks, SOPs, notes, leads, people, sites; run actions such as "start timer on…" or "new task". | Fast for power users; the demo has a search icon but no search | Must |
| PLUS-04 | **Forgotten-timer guard**: idle prompt, auto-stop, and a morning "you left a timer running yesterday, fix it?" card. | Fixes defect A1 at the source | Must |
| PLUS-05 | **Daily and weekly email digest**: Owner gets team hours, overdue, blockers and missing numbers each morning; each person gets their day plan. | Decisions without opening the app | Should |
| PLUS-06 | **Dark mode** for the whole app, using the wall screen's palette. | Evening customer service shifts | Should |
| PLUS-07 | **Saved views** on boards, reports and leads (e.g. "VapeGeek overdue, mine"). | Fewer clicks for daily checks | Should |
| PLUS-08 | **Client portal** (read-only role): client sees their sites' monthly numbers, hours and tasks done. | Supports renewals such as Mohib and Anowar LLC | Could |
| PLUS-09 | **Workload view**: next 2 weeks of estimated hours per person vs capacity, with leave subtracted. | Spot overload before it causes late work | Should |
| PLUS-10 | **Integrations**: Google Search Console / GA4 sessions, WooCommerce orders, website-form leads, Google Calendar for leave. | Removes weekly copy-paste | Could |

AI help (auto-written check-ins, weekly summaries) is left out of v1 on purpose: it adds running cost, and the free-of-charge goal comes first.

## Non-functional requirements

The app must feel instant on a mid-range Android phone over 4G, lose at most one day of data in the worst case, and cost $0 a month while the team is under 15 people.

| ID | Area | Requirement | Target and how it is checked |
|---|---|---|---|
| NFR-01 | Speed: first load | First meaningful screen on a mid-range phone over 4G | Largest Contentful Paint under 2.5 s (Lighthouse mobile) |
| NFR-02 | Speed: clicks | Ticks, timer start/stop, status changes show at once, then sync | Screen responds under 100 ms (optimistic update); Interaction to Next Paint under 200 ms |
| NFR-03 | Speed: API | Server answers for normal screens | 95% under 400 ms when warm; under 1.5 s after a cold start |
| NFR-04 | Size | JavaScript sent on first load | Under 250 KB gzipped; each module loaded when opened |
| NFR-05 | Smoothness | Animations and lists | 60 fps scrolling; motion 150–250 ms; respects "reduce motion" |
| NFR-06 | Availability | Business hours, Dhaka and Dubai | 99.5% best effort on free tiers; status page link in the footer |
| NFR-07 | Data loss (RPO) | Most data that can be lost in a disaster | 24 h at worst; nightly backups in 3 places |
| NFR-08 | Recovery (RTO) | Time to be back after losing the database | Under 2 h, using a written and tested restore runbook |
| NFR-09 | Integrity | Timers, recurring tasks, task codes | No double timer, no duplicate recurring task, no repeated code; enforced by unique indexes and transactions |
| NFR-10 | Security | Baseline | OWASP ASVS level 1; OWASP Top 10 checked before launch |
| NFR-11 | Passwords | Storage | Argon2id or bcrypt (cost 12+); never logged |
| NFR-12 | Sessions | Cookies | httpOnly, Secure, SameSite=Lax; CSRF token on every change; rotate on sign-in |
| NFR-13 | Abuse | Rate limits | Sign-in 5 tries per 15 min per account and IP; API 300 requests per minute per person |
| NFR-14 | Privacy | Salaries and 1:1 notes | Filtered in the API by role; checked by automated tests |
| NFR-15 | Audit | Changes | Every write logged with who, what, when, before and after |
| NFR-16 | Scale | Team size and data | Works the same from 5 to 50 people. Estimated 20–50 MB of data a year at 10 people, so the 512 MB free database lasts several years |
| NFR-17 | Database load | Free cluster limit of 100 operations per second | Polling and dashboards batched so peak load stays under 30 per second |
| NFR-18 | Devices | Screens | 360 px phones to 1920 px desktops and a TV wall; touch and mouse |
| NFR-19 | Browsers | Support | Last 2 versions of Chrome, Edge, Safari (iOS 16+), Firefox, Samsung Internet |
| NFR-20 | Accessibility | Standard | WCAG 2.1 AA: keyboard use, visible focus, 4.5:1 text contrast, labels on every control, 44 px touch targets |
| NFR-21 | Time and money | Locale | Per-person time zone; dates as "Fri 11 Dec"; AED for leads, BDT for pay; Friday or Friday–Saturday weekends |
| NFR-22 | Offline tolerance | Weak connections | Last data stays readable offline; timer start/stop and ticks queue and sync when back online |
| NFR-23 | Code quality | Maintainability | TypeScript everywhere, linting, shared validation schemas front and back |
| NFR-24 | Tests | Coverage | 80% of permission and business rules covered; end-to-end tests for sign-in, timer, task flow, review, leave, backup restore |
| NFR-25 | Monitoring | Errors and uptime | Front-end and API errors reported to a free error tracker; uptime ping every 5 min with alert to the Owner |
| NFR-26 | Portability | Moving off Vercel | Same code runs with `docker compose up` on any Linux server; all settings from environment variables |
| NFR-27 | Cost | Running cost | $0 a month on free tiers up to about 15 people; upgrade path written down |
| NFR-28 | Documentation | Handover | README, setup guide, API reference, restore runbook, role guide for the team |

## Architecture

One repository, one Vercel project: the React app is served as static files and the Express API runs as a single Vercel Function on the same domain, talking to a MongoDB Atlas free cluster in Mumbai, close to both Dhaka and Dubai.

*(Diagram in the original doc: GeekOS hosting · v1 on free tiers)*

People only ever talk to the Vercel domain; GitHub Actions supplies the frequent schedule and the off-site backups that the free tiers lack.

### Technology choices

| Layer | Choice | Why |
|---|---|---|
| Front end | React 18, Vite, TypeScript, React Router | Fast builds, small bundles, one language end to end |
| Data on the client | TanStack Query | Caching, background refresh, instant (optimistic) updates; fixes the full-page reloads (A9) |
| UI state | Zustand | Tiny store for timer, sidebar, filters |
| Styling | Tailwind CSS with the demo's colour tokens | Keeps the Life OS look; easy dark mode |
| Components | Radix UI primitives (shadcn/ui pattern) | Accessible dialogs, menus, selects out of the box |
| Drag and drop | dnd-kit | Works with touch, mouse and keyboard (A7) |
| Charts | Recharts for standard charts, hand-drawn SVG for punch card and timeline | Clean, light, themeable |
| Dates | date-fns + date-fns-tz | Per-person time zones (A2) |
| App shell | vite-plugin-pwa (service worker, manifest, web push) | Install to home screen, offline reads, push |
| API | Node 20, Express 5, Mongoose, zod | Zero-config on Vercel; one validation schema shared with the front end |
| Security | argon2, helmet, rate limiter stored in MongoDB | Rate limits must live in the database because serverless instances do not share memory |
| Database | MongoDB Atlas free cluster (3-node replica set) | Transactions and change streams available; $0 |
| Jobs | On-request catch-up, plus one Vercel daily cron, plus a GitHub Actions schedule every 15 min calling a protected `/api/jobs/tick` | Works around the once-a-day cron limit |
| Email and push | A free-tier transactional email service; Web Push with VAPID keys | Notifications at no cost |
| Monitoring | Free error tracker, UptimeRobot ping | Know about problems before the team does |

### Free-tier limits that shape the design

| Limit | Design response |
|---|---|
| Vercel Hobby is for non-commercial, personal use only | Use it for the pilot; budget for Vercel Pro or move to your own server once GeekOS runs the agency day to day |
| Hobby cron jobs run once a day, at an imprecise time within the hour | Recurring tasks are created when someone opens the app (as the demo does); reminders and auto-stops run from the 15-minute GitHub Actions call |
| Hobby functions run up to 300 s | Every request is short; backups run in GitHub Actions, not in the API |
| Vercel WebSockets are still in public beta | v1 uses 30–60 s polling (wall screen, Command Center, inbox); SSE or WebSockets after moving to your own server |
| Atlas free cluster: 100 operations per second, fixed storage | Indexed queries, aggregated dashboard endpoints, no per-row polling |
| Atlas free backups: one daily snapshot, last 4 kept | Add nightly `mongodump` to Google Drive (30 kept) and the Owner's monthly download: three copies |
| Atlas may pause an idle free cluster | The 15-minute job keeps it active; the uptime ping alerts if it is paused |

### Request and data flow

1. The browser loads the app from Vercel's CDN and calls `/api/v1/*` on the same domain, so cookies stay first-party and no CORS setup is needed.
2. The API function reuses one cached database connection across requests (pool of 5) to avoid connection storms on cold starts.
3. Every write runs: sign-in check → role check → zod validation → change in a transaction where several documents move together (timer stop + time entry, recurring task + next date) → activity log → notifications queued.
4. Screens read through aggregated endpoints (`/dashboard`, `/my-day`, `/board/:dept`) so one screen = one request.

### Moving to your own server later

The same code runs in Docker: Nginx with Let's Encrypt for HTTPS, the API container, the built front end, a MongoDB replica set, and a backup container with its own schedule. Data moves with `mongodump` / `mongorestore` in under an hour at this size. After the move, real-time updates switch from polling to SSE without screen changes.

## Data model and API design

Twenty-three collections cover everything in the demo; subtasks live inside their task because they are always read together, while time entries stay separate because reports scan them on their own.

### Collections

| Collection | Main fields | Key indexes and rules |
|---|---|---|
| users | name, initials, email, passwordHash, role, title, deptId, timeZone, weeklyHours, workDays, leaveDays, mission, responsibilities, salary*, salaryCap*, growthNote*, active, mfa | email unique; * fields returned to Owner and self only |
| sessions | userId, tokenHash, device, expiresAt | TTL index on expiresAt |
| departments | name, code, color, leadId, order, archived | code unique |
| sites | domain, deptId, ownerId, isClient, clientName, health, note, active | domain unique |
| tasks | code, title, description, status, priority, deptId, siteId, ownerId, reviewerId, startDate, dueDate, firstDue, estMin, sopId, templateId, subtasks[ {_id, title, ownerId, estMin, done, required, order} ], createdBy, doneAt, archivedAt, deletedAt | code unique; (ownerId, status, dueDate); (deptId, status); (siteId); text index on title |
| counters | key (department code), seq | Atomic `$inc` gives the next task code |
| timers | userId, taskId, subtaskId, startedAt, lastSeenAt | **userId unique**: one running timer per person |
| timeEntries | userId, taskId, subtaskId, deptId, siteId, minutes, source (timer, manual), startedAt, localDay, note, lockedAt | (userId, localDay); (localDay); dept and site copied in for fast reports |
| comments | taskId, userId, body, mentions[], editedAt | (taskId, createdAt) |
| activity | userId, action, entity, entityId, before, after, createdAt | (entity, entityId); TTL 12 months |
| checkins | userId, day, doneText, todayText, blockers | (userId, day) unique |
| leaves | userId, startDate, endDate, kind, note, status, decidedBy, decidedAt | (userId, startDate); (status) |
| holidays | day, name, scope | (day) |
| sops | title, category, version, ownerId, status, summary, body, steps[], used, versions[] | text index on title and body |
| templates | title, sopId, deptId, siteId, ownerId, steps[], repeatKind, repeatOn, nextRun, estMin, active | (active, nextRun); runs recorded as (templateId, dueDate) unique on tasks |
| notes | userId, kind, title, body, url, pinned | (pinned, updatedAt) |
| leads | createdOn, customer, area, job, siteId, deptId, valueAmount, currency, partner, stage, ownerId, followUpOn, note | (deptId, createdOn); (stage) |
| siteNumbers | siteId, weekStart, sessions, orders, leads, note, userId | (siteId, weekStart) unique |
| csLogs | userId, day, chats, firstReplyMin, orders, complaints | (userId, day) unique |
| goals, oneOnOnes, notifications, settings | Scorecard measures; 1:1 notes; per-person notification feed with read flag; company settings and target* | (userId, period); (userId, metOn); (userId, readAt) |

All times are stored in UTC. Each time entry also stores `localDay` in the person's time zone, so reports group by the day the person actually worked.

### API conventions

- REST under `/api/v1`, JSON only, same domain as the app.
- Validation with shared zod schemas; errors return `{ error: { code, message, field? } }` with the right HTTP status.
- Lists are paginated with a cursor (`?cursor=&limit=50`).
- Timer start and stop accept an idempotency key, so a double tap on a slow phone never creates two entries.
- Every change returns the updated object so the screen can replace its cached copy.

### Endpoints by area

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `/auth/logout`, `/auth/logout-all`, `/auth/forgot`, `/auth/reset`, `/auth/mfa/*`; `GET /me` |
| Setup | `GET /boot` (people, departments, sites, holidays, my timer, inbox count); CRUD `/departments`, `/sites`, `/holidays`, `/users`; `PUT /settings` |
| Tasks | `GET /tasks?scope=mine` (or `dept`, `site`), `GET /tasks/:id`, `POST /tasks`, `PATCH /tasks/:id`, `POST /tasks/:id/review`, `POST /tasks/:id/archive`, `DELETE /tasks/:id`, `POST /tasks/bulk`; subtasks under `/tasks/:id/subtasks`; `POST /tasks/:id/comments` |
| Time | `GET /timer`, `POST /timer/start`, `POST /timer/stop`, `POST /time-entries`, `PATCH`` /time-entries/:id`, `DELETE /time-entries/:id` |
| Screens | `GET /my-day?day=`, `GET /dashboard`, `GET /board/:deptId?from=&view=`, `GET /rhythm?week=`, `GET /wall`, `GET /report?from=&to=`, `GET /people/:id?period=` |
| Rhythm | `PUT /checkins/today`, `POST /leaves`, `POST /leaves/:id/decide`, `DELETE /leaves/:id`, `PUT /cs-logs/:day` |
| Library | CRUD `/sops`, `POST /sops/:id/use`, CRUD `/templates`, `POST /templates/:id/run`, CRUD `/notes` |
| Growth | CRUD `/leads`, `GET /leads/export.csv`, `GET /site-numbers?week=`, `PUT /site-numbers/:siteId/:week`, CRUD `/goals`, `POST /one-on-ones` |
| Platform | `GET /search?q=`, `GET /notifications`, `POST /notifications/read`, `POST /push/subscribe`, `GET /backups`, `POST /backups/restore`, `POST /jobs/tick` (secret header) |

## UI, visualisation and responsive design

Keep the demo's Life OS look exactly (cool grey ground, white cards, one royal blue accent) and turn it into a design-token system, so every screen, chart and the dark mode come from the same values.

### Design tokens from the demo

| Token | Value | Use |
|---|---|---|
| Background | #f1f2f6 | Page ground |
| Card | #ffffff, border #e7e9ef, radius 16 px | Every panel |
| Text | #1b1f2b / #4b5163 / #6b7183 | Primary, secondary, muted |
| Accent | #1a47d6, soft #eef2fd | Primary buttons, running timer, focus ring |
| Good / warning / bad | #15803d / #a15c07 / #c2352f | Status dots and site health only |
| Department colours | #7c5cff VapeGeek, #1f9d6b HomeCore, #d48a12 HomeGeek, #0e8aa0 AudioGeek, #9aa0ae internal | Charts and dots; editable per department |
| Type | Plus Jakarta Sans (UI), JetBrains Mono (numbers, timers) | Tabular numbers so timers do not jump |
| Motion | 150–250 ms, ease cubic-bezier(.22,1,.36,1) | Off when the device asks for reduced motion |

### What "smooth" means here

- Optimistic updates: a tick, a status change or a timer start shows at once and rolls back with a message if the server refuses.
- Skeleton placeholders instead of spinners; cached screens appear instantly on return.
- Route-level code splitting: Reports and Library load only when opened.
- Prefetch on hover (desktop) and on idle (mobile) for the next likely screen.
- Undo toast for archive, delete, move to tomorrow and leave cancel (5 s).

### Visualisation rules

- One chart type per question: stacked bars for hours by department, line for 12-week site trends, heatmap for timesheets and attendance, single-bar pipeline for leads, progress bars for estimate vs logged.
- Status colour is used only for meaning (on track, at risk, behind, late), never for decoration.
- Every chart has a plain title stating the point, labelled units, a hover tooltip, and a table view for screen readers.
- Department colours stay the same in every chart so people learn them once.
- Numbers use tabular figures; hours show as "7h 30m" in cards and "7.5" in tables and CSV.

### Layout by screen size

| Width | Navigation | Layout changes |
|---|---|---|
| 1280 px and up | Fixed 256 px sidebar, timer card at its foot | Two-column dashboards (2:1), full timeline and Kanban |
| 900–1279 px | Collapsible sidebar | Side cards move under the main column |
| Under 900 px | Top bar with running timer, bottom tab bar (Today, Check-in, Board, Library, More) | One column; timeline becomes an agenda list; Kanban becomes swipeable columns; tables become cards; modals become bottom sheets |
| TV wall (1920 px, dark) | None | Large type (timers 40 px+), auto-refresh, screen kept awake |

Mobile specifics: 44 px minimum touch targets, sticky timer bar, swipe a task card right to start the timer and left to move it to tomorrow, pull to refresh, and the keyboard never covers the quick-add field.

## Delivery plan

Ship in five phases over about 14 weeks with one full-stack developer, each ending in a gate the team can test; the team starts using GeekOS for real work after phase 1, not at the end.

*(Diagram in the original doc: GeekOS roadmap · 5 phases, 14 weeks, one developer)*

Each diamond is a gate the team tests before the next phase starts; phase lengths are estimates.

The team's working copy of this plan, with the open decisions to fill in, is on the [GeekOS build plan](https://claude.ai/artifact/471qThwaf2qsrzR8axsFC5) whiteboard.

### What each phase delivers

1. **Foundations (weeks 1–2):** repo, CI, Vercel and Atlas set up, sign-in, roles, company setup (departments, sites, people, holidays), design tokens and app shell, nightly backup job. Gate: everyone signs in on phone and desktop; one backup restored into a test database.
2. **Core work (weeks 3–6):** tasks and subtasks, timers and time log, My Day, department boards (timeline, list, Kanban), task detail, review flow, in-app notifications, search. Gate: the team runs all tasks in GeekOS for one week; no timer or permission defects open.
3. **Team rhythm (weeks 7–9):** check-ins, attendance, leave and holidays, Library (SOPs, templates, recurring, notes), people pages, scorecards, 1:1s, growth path, badges, installable app with push. Gate: check-ins sent on 90% of working days for a week; recurring tasks appear once and on time.
4. **Insight (weeks 10–12):** Command Center, reports with CSV and PDF, wall screen, leads for every department, site numbers, customer service log, email digests. Gate: the Owner runs the weekly review from GeekOS alone.
5. **Hardening and launch (weeks 13–14):** security review, speed and accessibility passes, end-to-end tests, restore drill, data import, team guide, go-live. Gate: all Must requirements pass; Lighthouse mobile 90+ for performance and accessibility.

**After launch:** Search Console, GA4 and WooCommerce imports, website-form leads, client portal, workload view, move to your own server.

### Definition of done for every feature

- Works at 360 px and 1440 px, with touch and keyboard.
- Permission rule covered by an automated API test.
- Loading, empty and error states designed, not left blank.
- Every change written to the activity log.
- Reviewed against the requirement ID it closes.

## Risks and open decisions

The biggest risk is hosting terms, not technology: Vercel's free plan is not meant for commercial use, so decide early whether to pay for Vercel Pro or move to your own server once GeekOS goes live.

| Risk | Effect | Mitigation |
|---|---|---|
| Vercel Hobby terms (non-commercial only) | Project could be limited or paused | Pilot on Hobby; go live on your own server or Vercel Pro; code stays portable (NFR-26) |
| Free database paused or lost | Team stops working; data at risk | 15-minute keep-alive, uptime alert, 3 backup copies, tested restore runbook |
| Cold starts on serverless | First click after a quiet spell is slow | Keep-alive call, small API bundle, cached screens on the client |
| Forgotten timers skew reports | Wrong hours, wrong client cost | Auto-stop, idle prompt, morning fix-up card (PLUS-04) |
| Low adoption of check-ins and site numbers | Dashboards show gaps | Reminders, pre-filled forms, streaks and badges, wall screen alerts |
| Scope creep from new departments | Launch slips | Requirement IDs and MoSCoW; anything new goes to "after launch" |
| One developer is a single point of failure | Delays, knowledge loss | Docs, tests and a readable codebase from day one (NFR-28) |

### Decisions needed from AdGeek

1. Production hosting: own server from launch, or Vercel Pro after the pilot?
2. Company time zone and weekend: Dhaka with Friday–Saturday, Dhaka with Friday only, or per person?
3. Should Leads cover all departments in v1, or HomeCore first?
4. Is two-step sign-in required for Admins as well as the Owner?
5. Should clients (Mohib, Anowar LLC, HomeGeek) get read-only access, and when?
6. Which email address sends notifications (needs a domain you control, e.g. adgeek.me)?
7. Who on the team approves each phase gate?

### Sources

- [Vercel Hobby plan](https://vercel.com/docs/plans/hobby) and [fair use: commercial usage](https://vercel.com/docs/plans/hobby?utm=airanks.net)
- [Vercel cron jobs: usage and pricing](https://vercel.com/docs/cron-jobs/usage-and-pricing)
- [Express on Vercel](https://vercel.com/docs/frameworks/backend/express)
- [Vercel WebSocket support (public beta)](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections)
- [MongoDB Atlas free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)
- GeekOS demo source (claude.ai artifact), audited 11 Dec 2026
