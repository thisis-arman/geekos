# 0005 · Polling for live updates in v1

**Status:** Accepted · 2026-12-11

## Context

The wall screen, review inbox and Command Center should stay current. On the free Vercel plan the
API runs as short-lived functions; long-lived WebSocket connections are not a good fit, and the free
database allows about 100 operations per second.

## Decision

v1 polls: 30 s for the bell and review inbox, 60 s for the Command Center and the wall screen, plus a
refetch when a window regains focus. Each poll is one aggregated request.

## Consequences

- Updates can be up to a minute late, which is acceptable for a team of this size.
- At 15 people the polling load stays under 1 request per second.
- After moving to an own server, server-sent events can replace polling without changing screens,
  because screens already read through query hooks.
