# 07 · Runbook

How to run, test, deploy and look after GeekOS. Commands run from the repository root
unless a step says otherwise.

## First-time setup on a developer machine

Needs Node 20.19 or newer (`.nvmrc`) and Git.

```bash
npm install                        # installs all three workspaces
cp server/.env.example server/.env # then edit if needed; never commit server/.env
npm run db:local                   # terminal 1: local MongoDB replica set on :27037
npm run dev                        # terminal 2: API on :4200, app on http://localhost:5200
```

Then put people in the local database, either:

- **Demo team** (local only): `npm run seed:dev -w server` creates the AdGeek team, departments and
  sites. Random passwords go to `.data/dev-credentials.txt` (git-ignored). The script refuses any
  non-local database. Add `OWNER_MFA_REQUIRED=false` to `server/.env` to skip two-step sign-in locally.
- **Just an Owner**: `npm run create-owner -w server -- "Full Name" you@example.com` prints a one-time
  temporary password. This is also how the first Owner is made on a real database.

Open http://localhost:5200 and sign in.

> **npm 10 note:** if `npm install` fails with `Cannot read properties of null (reading 'edgesOut')`,
> run `npx npm@11 install` instead (a known npm 10.8 bug with workspaces).

## Everyday commands

| Command                           | What it does                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                     | API and app with live reload                                                 |
| `npm run db:local`                | Local MongoDB replica set; data kept in `.data/mongo`                        |
| `npm test`                        | All tests (shared, server with an in-memory replica set, client)             |
| `npm run lint` / `npm run format` | ESLint / Prettier (format rewrites files)                                    |
| `npm run typecheck`               | TypeScript in all workspaces                                                 |
| `npm run check`                   | Everything CI runs, except the build                                         |
| `npm run build`                   | Builds the app (`client/dist`) and the API (`server/dist`)                   |
| `npm start`                       | Runs the built API (set `CLIENT_DIST_DIR=client/dist` to also serve the app) |

## Environment variables

All are read and validated in `server/src/config/env.ts`; the process refuses to start if one is
wrong. The full list with explanations is in `server/.env.example`.

| Name                              | Required         | Example / note                                                    |
| --------------------------------- | ---------------- | ----------------------------------------------------------------- |
| `MONGODB_URI`                     | yes              | `mongodb+srv://…/geekos?retryWrites=true` (must be a replica set) |
| `NODE_ENV`                        | production       | `production`                                                      |
| `APP_URL`                         | production       | `https://geekos.example.com` (links in emails and the wall link)  |
| `MFA_ENCRYPTION_KEY`              | production       | 32 random bytes, base64                                           |
| `JOB_SECRET`                      | production       | 24+ random characters; the scheduler sends it                     |
| `SMTP_HOST` … `MAIL_FROM`         | for email        | Password reset, reminders, morning summary                        |
| `VAPID_PUBLIC_KEY`/`…PRIVATE_KEY` | for phone alerts | `npx web-push generate-vapid-keys`                                |
| `LEAD_WEBHOOK_SECRET`             | for web forms    | 24+ random characters                                             |
| `SENTRY_DSN`                      | recommended      | Error tracker (free Sentry project)                               |
| `RUN_JOBS_EVERY_MINUTES`          | Docker only      | `5`; leave unset on Vercel                                        |
| `API_PORT` (or `PORT`)            | no               | `4200`; `API_PORT` wins when both are set                         |
| `CLIENT_DIST_DIR`                 | Docker only      | `client/dist`                                                     |
| `LOG_LEVEL`                       | no               | `info`                                                            |

Secrets live only in the hosting platform's settings and in git-ignored `server/.env` files.

## Deploying

### Vercel (pilot)

Vercel Hobby is free but for non-commercial use, so it is for the pilot; go live on your own
server (Docker, below) or Vercel Pro.

1. Create a Vercel project from the repository; `vercel.json` already sets the install, build and output.
2. Add the environment variables above in _Project → Settings → Environment Variables_.
3. In MongoDB Atlas, allow access from Vercel (_Network Access_; Vercel has no fixed IPs, so `0.0.0.0/0` with a strong database password).
4. Create the first Owner from your computer against the production database:
   `MONGODB_URI=… npm run create-owner -w server -- "Full Name" owner@example.com`.
5. **Scheduler:** in GitHub, add the repository variable `APP_URL` and the secret `JOB_SECRET`.
   `.github/workflows/jobs.yml` then calls `/api/v1/jobs/tick` every 30 minutes.
6. **Backups:** add the secrets `MONGODB_URI` and `BACKUP_PASSPHRASE` (see below).
7. Deploy, then check `https://<domain>/api/v1/health` returns `"status": "ok"`.

### Docker (own server)

```bash
cp server/.env.example server/.env   # fill in the production values
docker compose up -d --build
```

`docker-compose.yml` builds the image, serves the app and the API from one origin on port 4200,
and runs the scheduled jobs in-process every 5 minutes. To keep MongoDB on the same server, add
`--profile local-db` and set `MONGODB_URI=mongodb://mongo:27017/geekos?replicaSet=rs0`.
Put Caddy or Nginx in front for HTTPS, for example with Caddy:

```text
geekos.example.com {
  reverse_proxy 127.0.0.1:4200
}
```

Update: `git pull && docker compose up -d --build`.

### Phone alerts and website forms

- **Phone alerts (PLUS-02):** generate keys once with `npx web-push generate-vapid-keys` and set
  `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:` the Owner). Changing the
  keys later makes everyone turn alerts on again.
- **Website forms (LEAD-06):** set `LEAD_WEBHOOK_SECRET`, then point the form's webhook (for
  Elementor: _Actions after submit → Webhook_) at
  `https://<domain>/api/v1/leads/webhook?site=<site domain>&key=<secret>`. The site's domain
  decides the department. The key is hidden from logs.

## Monitoring

| What    | How                                                                                                                                                                                                     |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Errors  | Server errors and front-end crashes go to Sentry when `SENTRY_DSN` is set (free plan). Only the error, stack, route and request id are sent; no names, emails or bodies.                                |
| Uptime  | A free uptime monitor (UptimeRobot or Better Stack) checks `https://<domain>/api/v1/health` every 5 minutes and emails the Owner when it fails. The health check also reports `database: disconnected`. |
| Jobs    | **Actions → Scheduled jobs**: a failed run shows red, and GitHub emails the repository owner.                                                                                                           |
| Backups | **Settings → Data → Backups** lists every nightly backup; a failed one shows "failed".                                                                                                                  |
| Logs    | Vercel: _Project → Logs_. Docker: `docker compose logs -f app`. Search by `requestId`.                                                                                                                  |

Set Sentry alerts to email the Owner on a new issue.

## Running cost (NFR-27)

Up to about 15 people everything fits free tiers: MongoDB Atlas M0 (512 MB), Vercel Hobby
(pilot only), GitHub Actions, Sentry Developer, UptimeRobot Free and Gmail SMTP.

GitHub bills each scheduled run as at least one minute, so the scheduler runs every 30 minutes:
about 1,450 minutes a month plus about 90 for backups, inside the 2,000 free minutes of a private
repository. Do not make it more frequent on a private repository; Docker needs no outside
scheduler at all.

Upgrade path, in order: a small VPS with Docker (about $5–6 a month) for commercial use; Atlas M10
when the database passes about 400 MB or you want point-in-time restore; a transactional email
service when Gmail's daily sending limit is reached.

## Backups and restore

Three layers (DATA-01, DATA-02):

| Layer            | How                                                                                                                                                            | Kept                |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Nightly          | `.github/workflows/backup.yml` runs `npm run backup -w server` at 02:00 Dhaka, encrypts the file with `BACKUP_PASSPHRASE` and stores it as a workflow artifact | 30 days             |
| Monthly          | The Owner downloads one from **Settings → Data → Download a backup** and keeps it off-site                                                                     | As long as you like |
| Before a restore | The app saves the current data inside the database before replacing it                                                                                         | Newest 3            |

Set the repository secrets `MONGODB_URI` and `BACKUP_PASSPHRASE` (a long random phrase; store it in the password manager, without it the nightly files cannot be opened). Run the workflow once by hand (**Actions → Nightly backup → Run workflow**) to check it.

A backup file is gzipped JSON (canonical Extended JSON, so ids and dates survive). It holds every collection except sessions, rate limits, job locks, digest runs and the backups themselves.

### Restore

1. Get the file. For a nightly one, download the artifact from the workflow run, unzip it, then decrypt:
   ```bash
   gpg --decrypt geekos-backup-….json.gz.gpg > geekos-backup.json.gz
   ```
2. Sign in as the Owner, open **Settings → Data**, choose the file, type `RESTORE`, press **Restore**.
3. The current data is saved first ("Saved before a restore" in the list, with a Download link), then each collection in the file replaces the one in the database. People stay signed in.
4. Check a few screens (My Day, Command Center, People). If it was the wrong file, restore the "Saved before a restore" copy the same way.

On Vercel the upload is limited to about 4.5 MB. For bigger files, restore from a computer: run the server locally against the production `MONGODB_URI` and use the local app, or use `mongorestore` with an Atlas snapshot.

**Restore drill:** once a quarter, restore last night's backup into a spare database (local `npm run db:local` is fine) and open the app against it.

### Recycle bin and purge

Deleted items (tasks, comments, time entries, leads, SOPs, recurring tasks, notes) stay in **Settings → Data → Recycle bin** for 30 days, where the Owner or an Admin can restore them (DATA-04). The `purge-deleted` job removes them after that. The activity log keeps 12 months through a TTL index (DATA-03).

## Importing existing data

A one-time import (DATA-05) from a `geekos-import` JSON file. Export the old data (the demo JSON or the MySQL tables) into this shape first:

```json
{
  "format": "geekos-import",
  "version": 1,
  "departments": [{ "code": "VG", "name": "Video Geeks", "color": "#e11d48" }],
  "people": [{ "name": "Rina Akter", "email": "rina@example.com", "role": "member", "departmentCode": "VG" }],
  "sites": [{ "domain": "homecore.ae", "departmentCode": "VG", "ownerEmail": "rina@example.com" }],
  "tasks": [
    {
      "title": "Edit the launch reel",
      "departmentCode": "VG",
      "ownerEmail": "rina@example.com",
      "dueDay": "2026-12-20"
    },
    { "title": "Old finished task", "departmentCode": "VG", "ownerEmail": "rina@example.com", "done": true }
  ]
}
```

Optional fields: people `title`, `weeklyMinutes`, `workDays` (0 = Sunday), `annualLeaveDays`; sites `isClient`, `clientName`; tasks `reviewerEmail`, `estimateMinutes`, `description`.

```bash
npm run create-owner -w server -- "Full Name" owner@example.com   # if not done yet
npm run import -w server -- import.json            # dry run: shows what would be added and any problems
npm run import -w server -- import.json --apply    # writes it
```

Rows are matched on department code, email, domain, and task title + department + due day, so running it again adds nothing. Imported people get an unknown random password; set a temporary one for each from **People** when they start.

## When something goes wrong

- **Every error response carries a `requestId`.** Search the logs for it to find the exact request.
- **Health check fails with `database: disconnected`:** check `MONGODB_URI`, Atlas network access, and that the cluster is running.
- **"Transaction numbers are only allowed on a replica set":** the database is a standalone server; use `npm run db:local` locally or an Atlas cluster.
