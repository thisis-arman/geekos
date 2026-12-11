# 0006 · GeekOS is a new codebase, not an extension of Adgeeks Ops

**Status:** Accepted · 2026-12-11

## Context

Adgeeks Ops, an earlier internal tool on the same stack, already covers parts of GeekOS (sign-in,
tasks with review, daily updates, notifications). Its data model is built around projects and three
roles, while GeekOS is built around departments, sites, four roles, subtasks and live timers.

## Decision

The owner chose to build GeekOS from scratch with a data model designed for its requirements.
Proven patterns from Adgeeks Ops (cookie sessions, strict zod validation, whitelist serializers,
LocalDay handling, the PWA set-up) are re-implemented deliberately, not copied wholesale.

## Consequences

- No migration constraints: the model matches the requirements one to one.
- More work up front (an estimated 3–5 extra weeks); mitigated by reusing known-good patterns.
- Data from Adgeeks Ops or the GeekOS demo is brought in with a one-time import (DATA-05).
