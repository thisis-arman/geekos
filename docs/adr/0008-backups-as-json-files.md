# 0008 · Backups as gzipped Extended JSON files

**Status:** Accepted · 2026-12-11

## Context

DATA-01–02 need nightly backups kept 30 days, an Owner download and a safe restore, at $0 a
month. `mongodump` needs the database tools installed wherever it runs and its archive format
cannot be checked inside the app before a restore. Atlas M0 has no snapshots.

## Decision

The app writes its own backup: every collection (except sessions, rate limits, job locks, digest
runs and the backups themselves) as canonical Extended JSON in one gzipped file. The same code
serves the Owner's download, the nightly GitHub Actions run (encrypted with a passphrase, kept 30
days as an artifact) and restore. Restore checks the whole file first, saves the current data
inside the app (GridFS, newest 3), then replaces collection by collection.

## Consequences

- No extra tools; a restore is one upload by the Owner and is itself undoable.
- Indexes are not in the file; they already exist because the models create them on start.
- Files are larger than `mongodump`'s BSON and the restore is not atomic. Both are fine at this
  size (a few MB); the pre-restore copy covers a restore that stops half way.
- On Vercel the upload limit (about 4.5 MB) caps in-app restores; bigger restores run from a
  computer against the database (runbook).
