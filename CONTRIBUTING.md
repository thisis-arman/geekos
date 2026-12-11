# Contributing to GeekOS

## How a change is made

1. **Find the requirement.** Every feature has an ID in [docs/00-requirements.md](./docs/00-requirements.md) (for example TIME-04). If there is none, agree on one first.
2. **Branch from `main`:** `feat/timer-auto-stop`, `fix/leave-day-count`, `docs/data-flows`.
3. **Change the design docs first** when the data model, a flow or a permission changes ([02](./docs/02-data-model.md), [03](./docs/03-data-flows.md), [04](./docs/04-permissions.md)).
4. **Write the code** following [docs/05-conventions.md](./docs/05-conventions.md).
5. **Add tests** for every business rule and permission you touch.
6. **Run `npm run check`** and fix everything it reports.
7. **Open a pull request** that names the requirement IDs and explains _why_, not only what.

## Adding a server module

Copy the shape of an existing module (`server/src/modules/<name>/`):

```text
<name>.model.ts       schema and indexes, as in docs/02-data-model.md
<name>.routes.ts      URL → validation → controller
<name>.controller.ts  HTTP in, HTTP out (a few lines)
<name>.service.ts     business rules and transactions
<name>.policy.ts      who may do what (pure functions)
<name>.serializer.ts  response shape per caller
index.ts              what the module exports, with a short description
```

Mount the router in `server/src/app.ts`, put request schemas in `shared/src/schemas/<name>.ts`,
and add new error codes to `shared/src/constants/errors.ts`.

## Definition of done

- Requirement met, including loading, empty and error states on screen.
- Permissions enforced by the API and covered by tests.
- Works on a phone (360 px wide) and with the keyboard.
- Docs updated; `npm run check` and `npm run build` pass.
