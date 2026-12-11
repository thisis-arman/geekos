# 0004 · Pay data in its own collection

**Status:** Accepted · 2026-12-11

## Context

Salary, salary cap and growth notes must be visible only to the Owner and the person (GRW-01,
NFR-14). If they lived on `users`, every one of the dozens of queries that load people would have to
remember to exclude them.

## Decision

Pay data lives in `compensations`, one document per person. Only the people service reads it, and
only through a function that checks the policy first.

## Consequences

- A forgotten projection can no longer leak salaries; leaking would need an explicit query on the private collection.
- Cost reports (REP-03) need one extra lookup, done only for the Owner.
