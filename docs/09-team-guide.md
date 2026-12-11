# Team guide

How to use GeekOS day to day, by role. Everyone reads **Everyone**; then read your own role's
section. Who may do what in detail: [Permissions](./04-permissions.md).

## Everyone

**Install it on your phone.** Open GeekOS in Chrome (Android) or Safari (iPhone), then
_Add to Home screen_. It opens like an app. Turn on phone alerts under **Account → Phone alerts**
if you want reminders and the running timer on your lock screen.

**Your day starts on My Day** (the home screen):

1. Check in when you start. Your plan for the day is the tasks due today and anything overdue.
2. Press **Start** on the task you are working on. Only one timer runs at a time; starting
   another stops the first. The timer keeps running if you close the app.
3. Forgot the timer? Add time by hand on the task (**+15 m**, **+30 m**, or exact minutes).
   Entries lock at the end of the next day; after that only an Admin can change them.
4. When the work is done, press **Mark done**. If the task has a reviewer it goes to them for
   approval; otherwise it is done.
5. Can't finish today? **Move to tomorrow** keeps the original due date on record.

**Search and commands:** press `Ctrl K` (or the search box) to find any task, person or site,
to jump to any screen, start a timer on a task, or create a task without leaving the screen.

**Leave:** **Leave → Request leave**, pick the days and the kind. You see your balance before
you send it. You get a notification when it is approved or declined.

**Notifications:** the bell shows what needs you. Choose what reaches you by email or phone under
**Account → Notifications**. The morning summary email is there too.

**Your profile** (People → your name) shows your scorecard, your 1:1 notes, streaks and badges.

## Member

- You see your own tasks and any task you created, review or have a subtask on.
- You create tasks for yourself. Ask your Lead for tasks for others.
- When you are a task's named reviewer, it appears in **Needs your call**: approve it, or send it
  back with a note on what to change.
- If you own a site, fill its weekly numbers on **Site numbers** each Monday. Customer service
  staff fill the **CS log** card on My Day each evening.

## Lead

Everything a Member does, plus, for your department:

- **Boards** show the department's work by status; drag cards to move them.
- Create tasks for your people, from scratch or from an SOP (**Library**), and set up recurring
  tasks (they appear by themselves on the right days).
- **Needs your call** holds your department's work waiting for review. Reviews older than a day
  show in the morning summary, so try to clear it daily.
- Set your people's monthly scorecard measures (**People → a person → Scorecard**), and copy last
  month's with one click.
- **Command Center** and **Reports** show your department's hours, on-time rate and workload.
  Use **Print** on a report to save it as a PDF.

## Admin

Everything a Lead does, for the whole company, plus:

- **People:** add people, set their department, work days, weekly hours and leave allowance,
  and set a temporary password when someone forgets theirs or starts.
- **Settings:** departments, sites, holidays, the wall screen link, and the **Data → Recycle bin**,
  where anything deleted in the last 30 days can be brought back.
- **Leave:** approve or decline requests from **Needs your call**.
- **1:1s:** write notes and turn agreed actions into tasks.
- Change locked time entries (a reason is required and kept in the activity log).

## Owner

Everything an Admin does, plus:

- **Settings → Company:** time zone, weekend days, work hours, currencies, company target and
  the times of the check-in reminder and the morning summary email.
- Salaries and team cost (cost per site in Reports) are visible only to you.
- **Settings → Data → Backups:** download a backup once a month and keep it somewhere safe.
  Restoring replaces everything with a backup's data; it asks you to type `RESTORE` and saves the
  current data first. Steps: [Runbook → Backups and restore](./07-runbook.md#backups-and-restore).
- Your account must use two-step sign-in. Keep the recovery codes in your password manager.
- Only you can delete a task for good (it goes to the recycle bin first) or make someone an
  Owner or Admin.

## When something looks wrong

- **"Something went wrong" screen:** press Reload. The error is reported automatically.
- **Can't sign in:** after five wrong passwords the account waits 15 minutes. Use
  **Forgot password**, or ask an Admin for a temporary password.
- **Timer still running after you stopped work:** timers stop by themselves after a long idle
  stretch, and you are asked to confirm the time. Fix the entry from **My time**.
- Anything else: tell the Owner, with the time it happened and what you clicked. Every error has
  a request id the Owner can look up.
