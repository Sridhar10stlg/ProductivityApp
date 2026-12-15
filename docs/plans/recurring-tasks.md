# Recurring tasks (To-Do module)

Status: **built** on branch `feature/recurring-tasks`. Section 7 records the decisions as taken (all recommendations).

## 1. What it is

A task can repeat: daily, on weekdays, weekly (on chosen days), monthly or yearly, every N units. Completing a repeating task
ticks it off as usual and the **next occurrence appears as a new task** with the next due date. This is how Microsoft To-Do
works, and it fits the app's existing rules better than reusing one row (see 3.1).

Out of scope for this plan: reminders and due times, end dates ("repeat 10 times"), "2nd Tuesday of the month" style rules,
repeating subtasks on their own, and editing a whole series at once.

## 2. How the module works today (what this has to fit)

- `Task` has `dueDate` (a `DateTime`), `priority`, `important`, `myDay` + `myDayDate`, `listId`, `note`, and `SubTask` children.
- The UI sends the due date as `"YYYY-MM-DD"`; the backend stores `new Date("YYYY-MM-DD")` (UTC midnight) and the UI shows it
  with `dayjs(...).format(...)` in local time. The recurrence maths must use the same convention, or a date could shift by a day.
- Completing a task (`updateTask`) creates a `WorklogEntry`. **Duplicates are prevented by looking for an existing entry with the
  same `sourceType` + `sourceId`** (CLAUDE.md says to preserve this).
- Smart views are resolved server-side in `task.service.ts`: My Day (`myDay` and `myDayDate` today), Important, Planned
  (`dueDate` not null), All.

## 3. Design

### 3.1 One new task per occurrence (not one row that resets)

When a repeating task is completed, the service **creates a new `Task`** for the next occurrence and leaves the completed one as
history. Why:

- The Worklog guard keys on the task id. With one row that "reopens", the second completion would be blocked and the Worklog
  would only ever show the first one. With a new row each time, every completion gets its own Worklog entry and nothing in the
  guard changes.
- The completed occurrences stay visible in the completed list with their real dates.
- It matches what users of Microsoft To-Do expect.

### 3.2 Data model (additive, nullable, no data rewritten)

On `Task`:

| Field | Type | Meaning |
|---|---|---|
| `repeatUnit` | `String?` | `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`. Null = does not repeat. "Weekdays" is `WEEKLY` with Mon-Fri. |
| `repeatEvery` | `Int` default 1 | Every N units (every 2 weeks, every 3 months). |
| `repeatDays` | `String?` | Weekly only: `"1,3,5"` (0 = Sunday, same format as habit `weekdays`). Null = same weekday as the due date. |
| `spawnedTaskId` | `Int?` unique | The occurrence this task created when it was completed. Stops double-spawning and lets a reopen undo it. |

New migration `add_task_recurrence`; the real DB is backed up first (additive columns, nothing dropped).

### 3.3 The date rule (a pure function, `recurrence.ts`)

`nextDueDate(rule, dueDate, today)` returns the next occurrence:

1. Find the first scheduled date **strictly after the current due date**.
2. If that date is not after today (the task was completed late), keep stepping until it is **after today**. Missed days are not
   backfilled and it never comes back on the day you finished it: a daily task due Monday and completed Thursday gets next due
   Friday, not Tuesday and not Thursday.
3. Completed early (before the due date) is fine: a weekly Friday task done on Wednesday gets next due the following Friday.

Edge cases that get fixture tests:
- Weekly on several days (Mon/Wed/Fri) steps to the next chosen day, and "every 2 weeks" skips the right week.
- Monthly on the 31st: clamp to the month's last day for that month (Jan 31, Feb 28, then Mar 28 unless fixed, see decision 3).
- Yearly on 29 Feb: 28 Feb in non-leap years.
- Year and month boundaries, and daylight-saving independence (work in `YYYY-MM-DD`, never in hours).

### 3.4 What the new occurrence copies

Copied: title, note, `listId`, `important`, `priority`, and the repeat rule. Subtasks are copied **unticked**. Not copied:
`completed`, `completedAt`, `myDay` (it is not put into My Day automatically). New `dueDate` from 3.3; it takes the same `sortOrder`
as the task it came from, so it keeps its place in the list.

### 3.5 Completing, reopening, deleting

- **Complete** (`updateTask` with `completed: true`): in one database transaction, mark it done, spawn the next occurrence if
  `repeatUnit` is set and `spawnedTaskId` is empty, and store the new id in `spawnedTaskId`. The Worklog entry is created exactly
  as now, after the transaction. A repeating task must have a due date (validated; the UI fills in today when you pick a repeat).
- **Reopen** a completed repeating task: if the occurrence it spawned is still **not completed**, delete that occurrence so there
  is no duplicate; if the spawned one is already completed, leave it alone. The reopened task keeps `spawnedTaskId` cleared only
  when it was removed, so completing it again spawns again.
- **Delete** a task: deletes just that occurrence. Deleting the open occurrence ends the series, which is the expected way to
  stop it. "Stop repeating" in the UI sets the repeat to none without deleting anything.
- **Subtask completion** does not trigger recurrence; only the parent task does.

### 3.6 API

No new endpoints. `createTask` and `updateTask` accept `repeatUnit`, `repeatEvery` and `repeatDays` (nullable to clear); the
task response includes them plus `spawnedTaskId`. The response to completing a repeating task also returns the new occurrence
(`nextTask`), so the UI can say "Next: Fri 18 Dec" without a second request. Zod validates: unit is one of four, `repeatEvery`
1-99, `repeatDays` only for weekly, a due date required when a repeat is set.

### 3.7 Frontend

- **Task detail:** a "Repeat" control under the due date: Does not repeat, Daily, Weekdays, Weekly (with Mon-Sun chips), Monthly,
  Yearly, and "Every N ..." for a custom interval. Choosing a repeat with no due date sets the due date to today.
- **Task row:** a small repeat icon next to the due date, with a tooltip such as "Repeats every week on Mon, Wed".
- **On completing:** a snackbar "Done. Next one due Fri 18 Dec" with an Undo that reopens the task (which removes the new
  occurrence, per 3.5).
- Smart views and counts need no change: the next occurrence is an ordinary task with a due date, so it shows under Planned and
  All, and under My Day only if you add it.

### 3.8 Import and export

Excel, JSON and CSV export gain Repeat columns (unit, every, days). Import reads them if present and ignores them if not, so old
files still load. The duplicate check stays as it is. The Microsoft To-Do PDF importer is unchanged: its print view does not
carry recurrence.

## 4. Build order

1. Migration and Prisma models (back up the real DB first).
2. `recurrence.ts` pure functions plus fixture tests in a scratch script (the project has no test runner).
3. Service: spawn on complete, undo on reopen, validation.
4. Types, RTK Query, Repeat control, row icon, snackbar with Undo.
5. Import/export columns; update `CLAUDE.md`, `AGENTS.md` and this plan.
6. Verify (section 5).

## 5. Verification

- `npx tsc --noEmit` in both packages.
- Engine fixtures: every case in 3.3, including late and early completion and the month, leap-year and year boundaries.
- API on a scratch copy of the real DB: complete, check the new occurrence and Worklog entry, reopen and check the occurrence is
  removed, complete twice and check no duplicate Worklog entry, delete the open occurrence and check the series ends.
- Browser: set a weekly repeat, complete it, see the snackbar and the new task, click Undo, check the row icon, and check a
  non-repeating task behaves exactly as before.

## 6. Risks

- The one-row-per-occurrence approach adds a row per completion. For personal use this is tiny.
- Reopen removes the spawned occurrence only if it is untouched by completion; any edits you made to that new occurrence are lost
  with it. The Undo snackbar is the main path for this, so it happens right after completing.
- Due dates are stored as UTC midnight but read in local time. This works for India (UTC+5:30), and the recurrence maths will use
  the same `YYYY-MM-DD` convention as the rest of the module, so it can't be worse than the existing behaviour.

## 7. Decisions (all taken as recommended)

1. **Late completion:** next due is the first date after today (my recommendation; refined during the build from "on or after today", which could bring a task back on the day it was finished), or the first date after the old due
   date even if that is already in the past (so a task completed 3 days late comes back already overdue)?
2. **"Repeat after completion"** ("2 days after I finish it", for things like watering plants): not in this plan. Want it as an
   extra option now, or later?
3. **Monthly on the 31st:** accept that it drifts to the 28th after February (simple), or remember the original day (needs one
   more field)?
4. **End date or count** ("stop after 10 times"): leave out for now (my recommendation)?
5. **Subtasks** reset to unticked on the new occurrence (my recommendation), or not copied at all?

Decisions taken: 1 late completion gives the first date after today (and after the old due date); 2 "repeat after completion" is
left for later; 3 monthly repeats clamp to the month's last day and may drift (31 Jan, 28 Feb, 28 Mar); 4 no end date or count;
5 subtasks are copied unticked.

## 8. As built (differences and notes)

- Late-completion rule: "after today" rather than "today or later", so a task never reappears on the day it was finished.
- Import reads `Repeat Unit`, `Repeat Every` and `Repeat Days` (Excel, CSV) or `repeatUnit`, `repeatEvery`, `repeatDays` (JSON). A
  repeat with no due date or an unknown unit is dropped rather than failing the import.
- The Repeat control sits under Due date in the task detail. Choosing a repeat on a task with no due date sets it to today. The due
  date cannot be cleared while the task repeats.
- Verified: 36 date-rule cases, 28 API checks on a scratch copy of the real database (spawn, subtasks, Worklog guard, reopen,
  delete-ends-series, validation), the three export formats and an import round trip, and 11 browser checks.
