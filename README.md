# GeekOS

AdGeek's work operating system: tasks and subtasks, live timers, My Day, department boards,
review and approval, check-ins, leave, an SOP library with recurring tasks, leads, site
numbers, scorecards and 1:1s, a command center, reports and a wall screen, for a team of 5–50.

Built with React, Express and MongoDB in TypeScript.

## Quick start

```bash
npm install
cp server/.env.example server/.env
npm run db:local   # terminal 1: local MongoDB replica set
npm run dev        # terminal 2: open http://localhost:5200
```

Details, deployment, backups and troubleshooting: [docs/07-runbook.md](./docs/07-runbook.md).
Using it day to day, by role: [docs/09-team-guide.md](./docs/09-team-guide.md). Every endpoint:
[docs/08-api-reference.md](./docs/08-api-reference.md).

In production: `docker compose up -d --build` on any Linux server, or Vercel for the pilot.

## Where things are

```text
shared/   constants, validation schemas and business rules used by both sides
server/   Express API, organised by business module
client/   React app, organised by feature
api/      Vercel adapter
docs/     requirements, architecture, data model, data flows, permissions, conventions
```

## Read before you change anything

1. [Architecture](./docs/01-architecture.md): how the code is organised and why
2. [Data model](./docs/02-data-model.md): every collection, with ER diagrams
3. [Data flows](./docs/03-data-flows.md): how requests, timers, reviews and jobs work
4. [Permissions](./docs/04-permissions.md): who may do what
5. [Conventions](./docs/05-conventions.md): naming, structure, tests, commits

The full index is in [docs/README.md](./docs/README.md); progress is in the
[roadmap](./docs/06-roadmap.md). How to propose a change: [CONTRIBUTING.md](./CONTRIBUTING.md).
