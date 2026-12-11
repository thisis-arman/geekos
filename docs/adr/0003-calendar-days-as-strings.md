# 0003 · Calendar days stored as `YYYY-MM-DD` strings

**Status:** Accepted · 2026-12-11

## Context

The team works across Dhaka and Dubai (defect A2). Due dates, leave days, check-ins and holidays are
calendar days, not instants. Storing them as `Date` at midnight UTC makes them shift by a day
depending on who looks at them.

## Decision

Calendar days are stored as `LocalDay` strings (`"2026-12-14"`) and months as `LocalMonth`
(`"2026-12"`). Each day belongs to a defined time zone (see the data model's storage conventions).
Moments in time (timer start, `createdAt`) stay `Date` in UTC. Conversions live in
`shared/src/domain/localDay.ts`.

## Consequences

- Range queries and sorting work on plain strings and use indexes.
- "Overdue" is a string comparison with today's `LocalDay` in the right zone; no time maths in queries.
- Developers must use the helper functions; a lint-free `new Date('2026-12-14')` is a bug to catch in review.
