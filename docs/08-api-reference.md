# API reference

Generated from the code by `npm run docs:api -w server`; do not edit by hand. 146 endpoints.

Conventions (see [requirements](./00-requirements.md#api-conventions)): JSON in and out; every
change needs the `X-CSRF-Token` header matching the `geekos_csrf` cookie; errors look like
`{ "error": { "code", "message", "field?", "details?", "requestId" } }`; something you may not
see answers 404, something you may see but not change answers 403. Request and response shapes
are the Zod schemas in `shared/src/schemas` and the types in `shared/src/types`.

## /health

No session needed (checks its own secret or sign-in where noted).

| Method | Path             | Notes |
| ------ | ---------------- | ----- |
| `GET`  | `/api/v1/health` |       |

## /auth

No session needed (checks its own secret or sign-in where noted).

| Method   | Path                           | Notes                               |
| -------- | ------------------------------ | ----------------------------------- |
| `POST`   | `/api/v1/auth/login`           | Input: `login`.                     |
| `POST`   | `/api/v1/auth/login/mfa`       | Input: `loginMfa`.                  |
| `POST`   | `/api/v1/auth/logout`          |                                     |
| `POST`   | `/api/v1/auth/logout-all`      | Signed in.                          |
| `GET`    | `/api/v1/auth/me`              | Signed in.                          |
| `PATCH`  | `/api/v1/auth/me`              | Signed in. Input: `updateMe`.       |
| `GET`    | `/api/v1/auth/sessions`        | Signed in.                          |
| `DELETE` | `/api/v1/auth/sessions/:id`    | Signed in. Input: `sessionId`.      |
| `POST`   | `/api/v1/auth/password`        | Signed in. Input: `changePassword`. |
| `POST`   | `/api/v1/auth/password/forgot` | Input: `forgotPassword`.            |
| `POST`   | `/api/v1/auth/password/reset`  | Input: `resetPassword`.             |
| `POST`   | `/api/v1/auth/mfa/setup`       | Signed in.                          |
| `POST`   | `/api/v1/auth/mfa/confirm`     | Signed in. Input: `mfaConfirm`.     |
| `POST`   | `/api/v1/auth/mfa/disable`     | Signed in. Input: `mfaDisable`.     |

## /jobs

No session needed (checks its own secret or sign-in where noted).

| Method | Path                | Notes |
| ------ | ------------------- | ----- |
| `POST` | `/api/v1/jobs/tick` |       |

## /client-errors

No session needed (checks its own secret or sign-in where noted).

| Method | Path                    | Notes            |
| ------ | ----------------------- | ---------------- |
| `POST` | `/api/v1/client-errors` | Input: `report`. |

## /wall

No session needed (checks its own secret or sign-in where noted).

| Method | Path                  | Notes |
| ------ | --------------------- | ----- |
| `GET`  | `/api/v1/wall/:token` |       |

## /leads

No session needed (checks its own secret or sign-in where noted).

| Method   | Path                       | Notes                                                                                         |
| -------- | -------------------------- | --------------------------------------------------------------------------------------------- |
| `POST`   | `/api/v1/leads/webhook`    | LEAD-06: website forms. No sign-in; the shared secret is the key. Mounted before requireAuth. |
| `GET`    | `/api/v1/leads`            | Input: `list`.                                                                                |
| `GET`    | `/api/v1/leads/month`      | Input: `month`.                                                                               |
| `GET`    | `/api/v1/leads/export.csv` | Input: `list`.                                                                                |
| `POST`   | `/api/v1/leads`            | Input: `create`.                                                                              |
| `PATCH`  | `/api/v1/leads/:id`        | Input: `update`.                                                                              |
| `DELETE` | `/api/v1/leads/:id`        | Input: `byId`.                                                                                |

## /boot

Signed in.

| Method | Path           | Notes |
| ------ | -------------- | ----- |
| `GET`  | `/api/v1/boot` |       |

## /people

Signed in.

| Method  | Path                                    | Notes                       |
| ------- | --------------------------------------- | --------------------------- |
| `GET`   | `/api/v1/people`                        | Input: `list`.              |
| `POST`  | `/api/v1/people`                        | Input: `create`.            |
| `GET`   | `/api/v1/people/:id`                    | Input: `byId`.              |
| `PATCH` | `/api/v1/people/:id`                    | Input: `update`.            |
| `POST`  | `/api/v1/people/:id/deactivate`         | Input: `byId`.              |
| `POST`  | `/api/v1/people/:id/reactivate`         | Input: `byId`.              |
| `POST`  | `/api/v1/people/:id/temporary-password` | Input: `temporaryPassword`. |
| `GET`   | `/api/v1/people/:id/compensation`       | Input: `byId`.              |
| `PUT`   | `/api/v1/people/:id/compensation`       | Input: `compensation`.      |

## /settings

Signed in.

| Method  | Path               | Notes                    |
| ------- | ------------------ | ------------------------ |
| `GET`   | `/api/v1/settings` |                          |
| `PATCH` | `/api/v1/settings` | Input: `updateSettings`. |

## /departments

Signed in.

| Method  | Path                              | Notes                      |
| ------- | --------------------------------- | -------------------------- |
| `GET`   | `/api/v1/departments`             |                            |
| `POST`  | `/api/v1/departments`             | Input: `createDepartment`. |
| `PATCH` | `/api/v1/departments/:id`         | Input: `updateDepartment`. |
| `POST`  | `/api/v1/departments/:id/archive` | Input: `byId`.             |
| `POST`  | `/api/v1/departments/:id/restore` | Input: `byId`.             |

## /sites

Signed in.

| Method  | Path                       | Notes                |
| ------- | -------------------------- | -------------------- |
| `GET`   | `/api/v1/sites`            |                      |
| `POST`  | `/api/v1/sites`            | Input: `createSite`. |
| `PATCH` | `/api/v1/sites/:id`        | Input: `updateSite`. |
| `PUT`   | `/api/v1/sites/:id/health` | Input: `siteHealth`. |

## /holidays

Signed in.

| Method   | Path                   | Notes                   |
| -------- | ---------------------- | ----------------------- |
| `GET`    | `/api/v1/holidays`     | Input: `listHolidays`.  |
| `POST`   | `/api/v1/holidays`     | Input: `createHoliday`. |
| `DELETE` | `/api/v1/holidays/:id` | Input: `byId`.          |

## /tasks

Signed in.

| Method   | Path                                    | Notes                   |
| -------- | --------------------------------------- | ----------------------- |
| `GET`    | `/api/v1/tasks`                         | Input: `list`.          |
| `POST`   | `/api/v1/tasks`                         | Input: `create`.        |
| `POST`   | `/api/v1/tasks/bulk`                    | Input: `bulk`.          |
| `GET`    | `/api/v1/tasks/:id`                     | Input: `byId`.          |
| `PATCH`  | `/api/v1/tasks/:id`                     | Input: `update`.        |
| `DELETE` | `/api/v1/tasks/:id`                     | Input: `remove`.        |
| `GET`    | `/api/v1/tasks/:id/history`             | Input: `byId`.          |
| `POST`   | `/api/v1/tasks/:id/actions`             | Input: `action`.        |
| `POST`   | `/api/v1/tasks/:id/move-to-tomorrow`    | Input: `byId`.          |
| `POST`   | `/api/v1/tasks/:id/archive`             | Input: `byId`.          |
| `POST`   | `/api/v1/tasks/:id/restore`             | Input: `byId`.          |
| `POST`   | `/api/v1/tasks/:id/subtasks`            | Input: `addSubtask`.    |
| `PATCH`  | `/api/v1/tasks/:id/subtasks/:subtaskId` | Input: `updateSubtask`. |
| `DELETE` | `/api/v1/tasks/:id/subtasks/:subtaskId` | Input: `subtask`.       |
| `GET`    | `/api/v1/tasks/:id/comments`            | Input: `byId`.          |
| `POST`   | `/api/v1/tasks/:id/comments`            | Input: `addComment`.    |

## /comments

Signed in.

| Method   | Path                   | Notes                 |
| -------- | ---------------------- | --------------------- |
| `PATCH`  | `/api/v1/comments/:id` | Input: `editComment`. |
| `DELETE` | `/api/v1/comments/:id` | Input: `byId`.        |

## /review

Signed in.

| Method | Path             | Notes |
| ------ | ---------------- | ----- |
| `GET`  | `/api/v1/review` |       |

## /notifications

Signed in.

| Method | Path                                 | Notes          |
| ------ | ------------------------------------ | -------------- |
| `GET`  | `/api/v1/notifications`              | Input: `list`. |
| `GET`  | `/api/v1/notifications/unread-count` |                |
| `POST` | `/api/v1/notifications/read`         | Input: `read`. |

## /search

Signed in.

| Method | Path             | Notes            |
| ------ | ---------------- | ---------------- |
| `GET`  | `/api/v1/search` | Input: `search`. |

## /checkins

Signed in.

| Method | Path                    | Notes          |
| ------ | ----------------------- | -------------- |
| `GET`  | `/api/v1/checkins/me`   |                |
| `PUT`  | `/api/v1/checkins/me`   | Input: `save`. |
| `GET`  | `/api/v1/checkins/feed` | Input: `feed`. |

## /attendance

Signed in.

| Method | Path                 | Notes                |
| ------ | -------------------- | -------------------- |
| `GET`  | `/api/v1/attendance` | Input: `attendance`. |

## /leave

Signed in.

| Method   | Path                         | Notes             |
| -------- | ---------------------------- | ----------------- |
| `GET`    | `/api/v1/leave`              | Input: `list`.    |
| `GET`    | `/api/v1/leave/balance`      | Input: `balance`. |
| `POST`   | `/api/v1/leave`              | Input: `request`. |
| `POST`   | `/api/v1/leave/:id/decision` | Input: `decide`.  |
| `DELETE` | `/api/v1/leave/:id`          | Input: `byId`.    |

## /sops

Signed in.

| Method   | Path                                 | Notes                |
| -------- | ------------------------------------ | -------------------- |
| `GET`    | `/api/v1/sops`                       |                      |
| `POST`   | `/api/v1/sops`                       | Input: `sop`.        |
| `GET`    | `/api/v1/sops/:id`                   | Input: `byId`.       |
| `PUT`    | `/api/v1/sops/:id`                   | Input: `sopUpdate`.  |
| `DELETE` | `/api/v1/sops/:id`                   | Input: `byId`.       |
| `GET`    | `/api/v1/sops/:id/versions/:version` | Input: `sopVersion`. |
| `POST`   | `/api/v1/sops/:id/use`               | Input: `useSop`.     |

## /templates

Signed in.

| Method   | Path                               | Notes                    |
| -------- | ---------------------------------- | ------------------------ |
| `GET`    | `/api/v1/templates`                |                          |
| `POST`   | `/api/v1/templates`                | Input: `template`.       |
| `PUT`    | `/api/v1/templates/:id`            | Input: `templateUpdate`. |
| `DELETE` | `/api/v1/templates/:id`            | Input: `byId`.           |
| `POST`   | `/api/v1/templates/:id/create-now` | Input: `byId`.           |

## /notes

Signed in.

| Method   | Path                      | Notes                |
| -------- | ------------------------- | -------------------- |
| `GET`    | `/api/v1/notes`           | Input: `notes`.      |
| `POST`   | `/api/v1/notes`           | Input: `note`.       |
| `PUT`    | `/api/v1/notes/:id`       | Input: `noteUpdate`. |
| `DELETE` | `/api/v1/notes/:id`       | Input: `byId`.       |
| `POST`   | `/api/v1/notes/:id/tasks` | Input: `noteTasks`.  |

## /people

Signed in.

| Method | Path                         | Notes          |
| ------ | ---------------------------- | -------------- |
| `GET`  | `/api/v1/people/:id/profile` | Input: `byId`. |

## /scorecards

Signed in.

| Method | Path                                               | Notes                   |
| ------ | -------------------------------------------------- | ----------------------- |
| `GET`  | `/api/v1/scorecards/:userId/:period`               | Input: `scorecard`.     |
| `PUT`  | `/api/v1/scorecards/:userId/:period`               | Input: `saveScorecard`. |
| `POST` | `/api/v1/scorecards/:userId/:period/copy-previous` | Input: `scorecard`.     |

## /one-on-ones

Signed in.

| Method   | Path                                          | Notes                    |
| -------- | --------------------------------------------- | ------------------------ |
| `GET`    | `/api/v1/one-on-ones`                         | Input: `listOneOnOnes`.  |
| `POST`   | `/api/v1/one-on-ones`                         | Input: `oneOnOne`.       |
| `PUT`    | `/api/v1/one-on-ones/:id`                     | Input: `updateOneOnOne`. |
| `DELETE` | `/api/v1/one-on-ones/:id`                     | Input: `byId`.           |
| `POST`   | `/api/v1/one-on-ones/:id/actions/:index/task` | Input: `actionTask`.     |

## /push

Signed in.

| Method   | Path                         | Notes                 |
| -------- | ---------------------------- | --------------------- |
| `GET`    | `/api/v1/push/key`           |                       |
| `POST`   | `/api/v1/push/subscriptions` | Input: `subscribe`.   |
| `DELETE` | `/api/v1/push/subscriptions` | Input: `unsubscribe`. |

## /insight

Signed in.

| Method   | Path                               | Notes            |
| -------- | ---------------------------------- | ---------------- |
| `GET`    | `/api/v1/insight/command-center`   | Input: `query`.  |
| `GET`    | `/api/v1/insight/wall`             |                  |
| `GET`    | `/api/v1/insight/wall-link`        |                  |
| `POST`   | `/api/v1/insight/wall-link`        |                  |
| `DELETE` | `/api/v1/insight/wall-link`        |                  |
| `GET`    | `/api/v1/insight/report`           | Input: `query`.  |
| `GET`    | `/api/v1/insight/time-entries.csv` | Input: `query`.  |
| `GET`    | `/api/v1/insight/client-report`    | Input: `client`. |

## /lead-pipelines

Signed in.

| Method | Path                                   | Notes                  |
| ------ | -------------------------------------- | ---------------------- |
| `GET`  | `/api/v1/lead-pipelines/:departmentId` | Input: `pipeline`.     |
| `PUT`  | `/api/v1/lead-pipelines/:departmentId` | Input: `savePipeline`. |

## /data

Signed in.

| Method | Path                                   | Notes                                                                   |
| ------ | -------------------------------------- | ----------------------------------------------------------------------- |
| `GET`  | `/api/v1/data/trash`                   |                                                                         |
| `POST` | `/api/v1/data/trash/:kind/:id/restore` | Input: `trashItem`.                                                     |
| `GET`  | `/api/v1/data/backups`                 |                                                                         |
| `GET`  | `/api/v1/data/backups/download`        |                                                                         |
| `GET`  | `/api/v1/data/backups/:id/download`    | Input: `backup`.                                                        |
| `POST` | `/api/v1/data/backups/restore`         | The file is the request body; the Owner's typed word comes in a header. |

## /site-numbers

Signed in.

| Method | Path                           | Notes           |
| ------ | ------------------------------ | --------------- |
| `GET`  | `/api/v1/site-numbers`         | Input: `weeks`. |
| `GET`  | `/api/v1/site-numbers/:siteId` | Input: `page`.  |
| `PUT`  | `/api/v1/site-numbers/:siteId` | Input: `save`.  |

## /cs-log

Signed in.

| Method | Path                  | Notes            |
| ------ | --------------------- | ---------------- |
| `GET`  | `/api/v1/cs-log/me`   | Input: `myCs`.   |
| `PUT`  | `/api/v1/cs-log/me`   | Input: `saveCs`. |
| `GET`  | `/api/v1/cs-log/week` | Input: `csWeek`. |

## /day

Signed in.

| Method | Path                | Notes           |
| ------ | ------------------- | --------------- |
| `GET`  | `/api/v1/day`       | Input: `get`.   |
| `PUT`  | `/api/v1/day/order` | Input: `order`. |

## /boards

Signed in.

| Method | Path                           | Notes           |
| ------ | ------------------------------ | --------------- |
| `GET`  | `/api/v1/boards`               |                 |
| `GET`  | `/api/v1/boards/:departmentId` | Input: `board`. |

## /timer

Signed in.

| Method | Path                     | Notes           |
| ------ | ------------------------ | --------------- |
| `GET`  | `/api/v1/timer`          |                 |
| `POST` | `/api/v1/timer/start`    | Input: `start`. |
| `POST` | `/api/v1/timer/stop`     | Input: `stop`.  |
| `POST` | `/api/v1/timer/activity` |                 |

## /time-entries

Signed in.

| Method   | Path                               | Notes            |
| -------- | ---------------------------------- | ---------------- |
| `GET`    | `/api/v1/time-entries`             | Input: `list`.   |
| `GET`    | `/api/v1/time-entries/needs-check` |                  |
| `POST`   | `/api/v1/time-entries`             | Input: `log`.    |
| `PATCH`  | `/api/v1/time-entries/:id`         | Input: `update`. |
| `POST`   | `/api/v1/time-entries/:id/confirm` | Input: `byId`.   |
| `DELETE` | `/api/v1/time-entries/:id`         | Input: `remove`. |
