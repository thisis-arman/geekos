# 01 · Architecture

GeekOS is AdGeek's work operating system: tasks, time, team rhythm, library, leads, site numbers,
people development and reports for a team of 5–50. This page explains how the code is organised
and why, so a new developer can find their way in an afternoon.

## The system in one picture

```mermaid
flowchart LR
    subgraph Devices
      P[Phone<br/>installable app]
      D[Desktop browser]
      TV[Wall screen TV]
    end
    subgraph "Vercel (or Docker on own server)"
      S[Static React app<br/>client/dist]
      F[Express API<br/>one serverless function<br/>/api/v1/*]
    end
    M[(MongoDB Atlas<br/>replica set, Mumbai)]
    GH[GitHub Actions<br/>15-min tick + nightly backup]
    E[SMTP email]
    WP[Web Push services]
    G[Google Drive<br/>backup copies]
    P & D & TV -->|HTTPS, same origin| S
    P & D & TV -->|cookies, JSON| F
    F --> M
    GH -->|POST /api/v1/jobs/tick| F
    GH -->|mongodump| G
    F --> E
    F --> WP
```

- **One origin.** The app and the API are served from the same domain, so session cookies stay first-party and no CORS setup is needed.
- **Stateless API.** Nothing is kept in server memory between requests (sessions, rate limits and job locks live in MongoDB), so the API can run as serverless functions or several containers.
- **Portable.** Nothing in the core depends on Vercel. The same build runs with `docker compose up` on any Linux server (NFR-26).

## Repository layout

One Git repository with three npm workspaces. Code that both sides need lives in `shared`, so a
rule is written once.

```text
geekos/
├─ shared/              Constants, zod schemas, pure domain rules, response types
│  └─ src/
│     ├─ constants/     Roles, statuses, priorities … (one file per topic)
│     ├─ schemas/       Request validation, one file per module
│     ├─ domain/        Pure functions: task transitions, local days, durations
│     └─ types/         Shapes of API responses
├─ server/              Express API
│  ├─ src/
│  │  ├─ app.ts         Builds the Express app (used by tests, server.ts and api/)
│  │  ├─ server.ts      Starts a long-running server (local and Docker)
│  │  ├─ config/        Environment (validated) and the database connection
│  │  ├─ lib/           Small helpers: errors, logger, ids, money
│  │  ├─ middleware/    Request id, auth, CSRF, rate limit, validation, errors
│  │  ├─ modules/       One folder per business area (see below)
│  │  └─ jobs/          Scheduled work called by /jobs/tick
│  ├─ scripts/          Command-line tools (create first owner, import, backup)
│  └─ tests/            API and model tests (Vitest + Supertest)
├─ client/              React app (Vite)
│  └─ src/
│     ├─ app/           Router, providers, app shell
│     ├─ components/ui/ Reusable building blocks (Button, Card, Dialog …)
│     ├─ features/      One folder per business area, mirroring server modules
│     ├─ lib/           API client, formatting, hooks shared by features
│     └─ styles/        Design tokens and global CSS
├─ api/                 Vercel adapter: exports the Express app
└─ docs/                You are here
```

### Inside a server module

Every business area (`tasks`, `time`, `leaves` …) has the same files, so once you know one you know
them all:

| File                   | Responsibility                                                                   |
| ---------------------- | -------------------------------------------------------------------------------- |
| `<name>.model.ts`      | Mongoose schema and indexes, exactly as in [02 · Data model](./02-data-model.md) |
| `<name>.routes.ts`     | URL → validation schema → controller                                             |
| `<name>.controller.ts` | Reads the validated input, calls the service, sends the serialized result        |
| `<name>.service.ts`    | Business rules and transactions; the only place that changes data                |
| `<name>.policy.ts`     | `can(actor, action, resource)` functions for this area                           |
| `<name>.serializer.ts` | Turns a document into the response shape, per caller                             |
| `index.ts`             | Exports the router and the public service functions                              |

**Dependency direction** is one way: routes → controllers → services → models. A module may call
another module's service through its `index.ts`, never its model directly. This keeps each area's
rules in one place.

## Technology choices

| Layer        | Choice                                                 | Why                                                           |
| ------------ | ------------------------------------------------------ | ------------------------------------------------------------- |
| Language     | TypeScript (strict) everywhere                         | One language, types shared across the wire (NFR-23)           |
| Front end    | React 19, Vite, React Router                           | Fast builds, small bundles, route-level code splitting        |
| Server state | TanStack Query                                         | Caching, background refresh, optimistic updates (A9)          |
| Client state | Zustand                                                | Tiny store for the running timer, sidebar, filters            |
| Styling      | Tailwind CSS 4 with design tokens                      | Keeps the Life OS look and gives dark mode for free           |
| Validation   | zod 4, schemas in `shared`                             | The same rule checks the form and the API                     |
| API          | Node 20, Express 5                                     | Zero-config on Vercel; plain Node elsewhere                   |
| Database     | MongoDB with Mongoose 8                                | Free Atlas tier; transactions on a replica set                |
| Passwords    | Argon2id (`@node-rs/argon2`)                           | Current best practice; prebuilt binaries on Windows and Linux |
| Logging      | pino                                                   | Structured JSON logs with a request id on every line          |
| Tests        | Vitest, Supertest, mongodb-memory-server (replica set) | Real MongoDB behaviour, including transactions                |
| Quality      | ESLint, Prettier, `tsc --noEmit`, GitHub Actions CI    | The same checks locally and on every push                     |

The reasoning behind the bigger decisions is recorded as Architecture Decision Records in
[`adr/`](./adr/).

## Cross-cutting rules

- **Validate at the edge, trust inside.** Every request body, query and route parameter is parsed with a strict zod schema before the controller runs; unknown fields are rejected.
- **Authorise in the service.** The policy check happens in the service, next to the data it protects, never only in the UI.
- **Whitelist output.** Responses are built by serializers. A new database field is never exposed by accident.
- **Transactions for multi-document changes.** Timer stop + time entry, recurring task + next run day, deactivate user + sessions + timer.
- **Everything that changes data writes an `activity` row** (who, what, before, after).
- **Times in UTC, days as `LocalDay` strings**, durations in minutes, money in minor units ([ADR 0003](./adr/0003-calendar-days-as-strings.md)).
- **No secrets in code.** All configuration comes from environment variables, validated at start-up (`server/src/config/env.ts`).

## Environments

| Environment        | Database                                                          | How it runs                                            |
| ------------------ | ----------------------------------------------------------------- | ------------------------------------------------------ |
| Local development  | Local single-node replica set (`npm run db:local`)                | `npm run dev`: API on :4200, app on :5200 with a proxy |
| Automated tests    | mongodb-memory-server replica set, a fresh database per test file | `npm test`                                             |
| Pilot              | MongoDB Atlas free cluster                                        | Vercel project, `api/index.mjs` serves the API         |
| Production (later) | Atlas or own replica set                                          | Docker: Nginx + API + static app                       |
