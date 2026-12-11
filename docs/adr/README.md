# Architecture Decision Records

An ADR records one decision that a future developer might question: the context, what was decided,
and what it costs. ADRs are never edited after they are accepted; a new ADR supersedes an old one.

| #                                                | Decision                                                  | Status   |
| ------------------------------------------------ | --------------------------------------------------------- | -------- |
| [0001](./0001-mern-monorepo.md)                  | MERN stack in one repository with three workspaces        | Accepted |
| [0002](./0002-server-side-sessions.md)           | Server-side sessions with hashed tokens instead of JWTs   | Accepted |
| [0003](./0003-calendar-days-as-strings.md)       | Calendar days stored as `YYYY-MM-DD` strings              | Accepted |
| [0004](./0004-private-data-in-own-collection.md) | Pay data in its own collection                            | Accepted |
| [0005](./0005-polling-before-websockets.md)      | Polling for live updates in v1                            | Accepted |
| [0006](./0006-built-from-scratch.md)             | GeekOS is a new codebase, not an extension of Adgeeks Ops | Accepted |
| [0007](./0007-pdf-by-browser-print.md)           | PDF reports through the browser's print                   | Accepted |
| [0008](./0008-backups-as-json-files.md)          | Backups as gzipped Extended JSON files                    | Accepted |

To add one, copy the newest file, give it the next number, and add it to this table.
