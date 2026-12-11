# 05 · Coding conventions

The goal is code that a new person can read top to bottom without asking anyone. When in doubt,
choose the more boring, more explicit option.

## Principles

1. **Single responsibility.** A function does one thing; a file holds one concept. If a name needs "and", split it.
2. **Rules live in one place.** A business rule exists once: in `shared/src/domain` if both sides need it, otherwise in the module's service or policy.
3. **Make wrong states impossible.** Prefer a unique index, a type or an enum over a comment that says "don't".
4. **Fail loudly at the edge.** Validate input with zod at the route; inside, trust the types.
5. **Readable over clever.** No one-letter names (except `i` in a loop), no nested ternaries, no magic numbers (name the constant).
6. **Small, reviewed changes.** One pull request does one thing and links the requirement ID it closes.

## Naming

| Thing                         | Style                                             | Example                                   |
| ----------------------------- | ------------------------------------------------- | ----------------------------------------- |
| Files                         | `camelCase.ts`, React components `PascalCase.tsx` | `taskTransitions.ts`, `TaskCard.tsx`      |
| Module files                  | `<module>.<role>.ts`                              | `tasks.service.ts`, `tasks.policy.ts`     |
| Variables, functions          | `camelCase`, verbs for functions                  | `startTimer`, `canEditTask`               |
| Types, interfaces, components | `PascalCase`                                      | `TaskView`, `LocalDay`                    |
| Constants                     | `UPPER_SNAKE_CASE`                                | `MAX_TIMER_MINUTES`                       |
| Enum values (stored)          | `lower_snake_case`                                | `in_review`, `on_track`                   |
| References                    | `<thing>Id`                                       | `ownerId`, `departmentId`                 |
| Calendar days                 | `<name>Day`                                       | `dueDay`, `startDay`                      |
| Booleans                      | `is`/`has`/`can` prefix                           | `isClient`, `hasOpenRequiredSubtasks`     |
| Error codes                   | `UPPER_SNAKE_CASE`, `<THING>_<PROBLEM>`           | `TASK_NOT_FOUND`, `TIMER_ALREADY_RUNNING` |

## TypeScript

- `strict` is on, with `noUncheckedIndexedAccess`. No `any`; use `unknown` and narrow.
- Import types with `import { type X }`.
- Export the inferred type next to its zod schema: `export type CreateTaskInput = z.infer<typeof createTaskSchema>`.
- Functions that can fail in expected ways throw an `AppError` with a code; unexpected failures are left to the error handler.

## Server

- A controller is 3–10 lines: read validated input, call one service function, send the serialized result.
- A service function takes `(actor, input)` and returns a plain object or a document; it never touches `req`/`res`.
- Use a transaction (`withTransaction`) whenever more than one document must change together.
- Never return a Mongoose document to the client; always pass it through a serializer.
- Log with the request logger (`req.log`), never `console.log`, and never log passwords, tokens or personal data.

## Client

- A feature folder holds its pages, components, and the query hooks for its API calls (`useTasks`, `useStartTimer`).
- Server data goes through TanStack Query; do not copy it into Zustand or component state.
- Components get data through props or hooks, not by importing the API client directly.
- Every screen has a loading, an empty and an error state (definition of done).
- Text is plain English, short sentences, sentence case for labels.

## Comments and documentation

- Comment **why**, not what. A comment that repeats the code is noise.
- Every module's `index.ts` starts with a short block saying what the module owns.
- Exported functions in `shared/src/domain` and services have a one-line JSDoc summary.
- A change to the data model updates [02 · Data model](./02-data-model.md) in the same pull request.
- A decision someone might later question gets an ADR in [`adr/`](./adr/).

## Tests

- Every permission rule and business rule has an automated test (NFR-24).
- API tests go through HTTP with Supertest against a real (in-memory) MongoDB replica set.
- Test names read as sentences: `it('refuses a second running timer for the same person')`.
- Tests set up their own data with the factories in `server/tests/factories.ts`; no test depends on another.

## Git

- Branch from `main`: `feat/timer-auto-stop`, `fix/leave-day-count`, `docs/data-flows`.
- Commit messages follow Conventional Commits: `feat(time): stop forgotten timers at the cap`.
- CI must pass (lint, format, typecheck, tests, build) before merging.
