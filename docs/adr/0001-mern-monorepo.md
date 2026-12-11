# 0001 · MERN stack in one repository with three workspaces

**Status:** Accepted · 2026-12-11

## Context

GeekOS needs a web app that works on phones, desktops and a TV, a JSON API, and a database that is
free at a team size of 5–15. The team already runs MongoDB Atlas and Vercel for other projects.

## Decision

- React + Vite on the front end, Express 5 on Node 20 for the API, MongoDB (Atlas) with Mongoose.
- One Git repository with npm workspaces `shared`, `server` and `client`. Validation schemas,
  constants and pure business rules live in `shared` and are imported by both sides.
- TypeScript in strict mode everywhere.

## Consequences

- A rule (for example the task status table) is written once and cannot drift between screen and API.
- One `npm install`, one CI pipeline, one version number.
- MongoDB has no foreign keys: references are checked by services and protected by indexes, and the
  data model document is the contract.
