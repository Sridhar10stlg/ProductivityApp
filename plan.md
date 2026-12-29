# ProductivityApp: status and plan

Written 2026-12-18 from a read-through of the whole codebase (one reviewer per module, all code read, nothing run).
Items marked **(checked)** I confirmed myself in the code afterwards; the rest are from the reviews and should be
confirmed when the work starts. Sizes: S = under a day, M = a few days, L = a week or more.

Details of the larger features live in `docs/plans/` (`ibs-tracker.md`, `recurring-tasks.md`, `task-hierarchy.md`).
`CLAUDE.md` describes how the code is laid out; this file is about what is done and what is left.

## 1. Where things stand

| Module | Built | Main gaps | Main risks |
|---|---|---|---|
| Finance Tracker (`/expenses`) | Transactions page (search, filters, paging, bulk delete, Excel export of the filtered list), categories and accounts screen, budgets with Dashboard alerts, 4 analysis pages, Excel import/export | Recurring transactions done 2026-12-28 | Summaries are summed in JavaScript (fine for now) |
| To-Do (`/todos`) | Lists, 3-level hierarchy with ticket ids, recurring tasks, smart views, search and deep links, drag to reorder, bulk actions, keyboard shortcuts, nested view, import/export | Timezone-sensitive due dates, Excel import dates | Brittle PDF importer |
| Worklog (`/worklog`) | Editable grid, task auto-entries with a link back to the task, filters, Day/Week/Month roll-ups, filtered export, Excel/CSV/JSON import/export | Entries are counts only (no hours field) | |
| Daily Streaks (`/streaks`) | Scoring engine, 6 pages (Today, Tracker, Weekly, Trends, LeetCode, Settings), habit dashboard, LeetCode log with filters and pattern stats, lossless JSON backup and restore, Excel and JSON import | No phase editor (phases do not affect scoring), every tick refetches | Phases removed (migration written, not yet applied to the real database) |
| IBS Tracker (`/ibs`) | 5 pages (Today, Calendar, Trends, Doctor report, Settings), score, Bristol, triggers, auto habits, Excel/CSV/JSON export | Import skips an existing day whole | Insights test many tags with little data (wording to decide) |
| Shared / platform | Responsive app shell, RTK Query slices, Prisma migrations, OneDrive sync, dated backups, `npm run build` + `npm start`, 96 unit tests + 17-step smoke test + CI | | Server is local-only by design (no login) |

*(Table refreshed 2026-12-22. Item-level detail below is the source of truth.)*

## 2. Cross-cutting work (do first: it touches every module)

**Progress (updated 2026-12-23):** all nine items are done. Details of what was done are under each item.

1. **DONE. Bind the server to `127.0.0.1` (S, checked).** `server.ts` calls `app.listen(PORT)` with no host, so any device on
   the network can read and change everything, and there is no login. Now `HOST` defaults to `127.0.0.1`, CORS origin comes from
   `CORS_ORIGIN`, the Vite proxy points at `127.0.0.1`, and the JSON body limit is explicit (2 MB).
2. **DONE. Real backups (S).** OneDrive sync copies a damaged file as happily as a good one. Add a daily dated copy of
   `dev.db` made with `VACUUM INTO`, keep the last 14. Now `shared/db/backup.ts` does this at start-up and every 6 hours into
   `backups/` next to the database (checked: a copy passes SQLite's integrity check). Restoring is copying a file back.
3. **DONE (mostly). Proper error codes (S).** Only validation errors map to 400. Not-found, duplicates, bad ids and bad JSON all return
   500. Add one `HttpError` (400/404/409) and map Prisma "not found" and "unique" errors in `errorHandler`. This single
   fix removes about a dozen separate findings across modules. Done: `HttpError`, Prisma not-found/duplicate/foreign-key mapping,
   malformed JSON and upload errors, every plain `throw new Error` converted, budget input validated. Still open: services that
   check by hand (Finance account and category controllers, Worklog dates, the Streaks/IBS `parseInt` ids) belong to each module's
   correctness pass.
4. **DONE. Error states in the UI (S-M).** `isError` is used in only two files (checked). A failed request shows an empty
   page or a spinner that never stops. Now one slice records every failed request: a snackbar says what failed ("Could not save: ..."),
   and the loading spinner turns into the error with a Try again button when a load failed. Covers all five modules at once.
5. **PARTLY DONE. Dependencies (S).** `npm audit` reports vulnerabilities in the backend (checked), most likely the `xlsx` package,
   which is no longer published to npm. `npm audit fix` is done (Express, multer, body-parser and others updated; critical and
   high issues in the server are gone). **Done 2026-12-23:** `zod` 4 (both packages), `react-router-dom` 7, `vite` 7 + `@vitejs/plugin-react` 5 (frontend audit is clean). `xlsx` replaced by SheetJS 0.20.3 from the vendor tarball (same API, both advisories fixed; `exceljs` was tried first and brings its own high advisories). Parsing of your two real workbooks is byte-identical to before. Backend and frontend audits report 0 vulnerabilities. **Dependencies: done.**
6. ~~**Dates (S-M).** Dates are stored as UTC midnight and read back in local time...~~ **Done 2026-12-23** (migration `dates_as_day_strings`): `Transaction.date`, `Budget.startDate`, `Task.dueDate`, `Task.myDayDate` and `WorklogEntry.date` are `"YYYY-MM-DD"` text, like Streaks and IBS. Your old values were converted to the India-time calendar day (tested on a copy: all 689 + 238 + 6 + 4 rows matched, monthly totals identical).
7. **A minimum of automated checks (M).** There are no tests. Worth adding: unit tests for the pure functions
   (`recurrence.ts`, `streaks.engine.ts`, `ibs.engine.ts`, the Finance date ranges), one smoke script that runs the
   server on a temporary database and walks create, complete, spawn, reopen, import and export, and a GitHub Action
   that runs both `tsc --noEmit` checks and `npm audit`.
8. **DONE (2026-12-22). Run it without dev tools (M).** Root `npm run build` and `npm start`; Express serves `frontend/dist` (and falls back to `index.html` for page routes) when it exists. One process, one port (4000).
9. **DONE. Docs (S).** `AGENTS.md` is a copy of `CLAUDE.md` (collapse it to a pointer), `CLAUDE.md` says "four modules"
   for import/export (there are five) and does not yet mention search or `/tasks/key/:key`, and
   `docs/claude-architecture-prompt.md` is the original bootstrap prompt, not documentation. Done: `AGENTS.md` is now a pointer to
   `CLAUDE.md`, and `CLAUDE.md` covers search, errors, binding and backups. The bootstrap prompt file is still there; delete it if you
   do not want it.
10. **Later, if wanted:** dark mode and shared colour tokens, self-hosted fonts (Inter loads from Google), Prisma 7 and
    Express 5 upgrades (L).

## 3. Module by module

### 3.1 Finance Tracker

**Built:** transactions (income and expense) with filters; categories and accounts with delete blocked while in use;
budgets with spent/remaining for the current week, month or year; daily, monthly, yearly and category summaries
computed on the server; Dashboard, Calendar, Analytics and Budgets pages; Excel import that tolerates different
headers and date formats and skips duplicates; Excel export; add/edit dialog with inline new category and account.

**To build, in order:**
1. *Correctness fixes (S-M).*
   - `dateUtils.ts` month ranges: the review suspected a wrong month on the 29th to 31st. Tested: dayjs clamps correctly, so this
     is **not a bug** (nothing changed).
   - Week view on the Dashboard filters only the loaded month, so a week that crosses a month end loses days.
   - "Today's expense" shows 0 when you browse another month.
   - Budget, account and category endpoints are hand-written with no Zod schema. An invalid budget period is saved
     and then makes the whole budget summary fail (checked: no period check, and the service throws on it).
   - A transaction can be given a category of the other type (expense vs income).
   - Import is not atomic, reports distinct names as "created", and matches category names case-sensitively.
2. *Transactions page (M), done:* `/expenses/transactions` with search (description, category, account,
   amount), type, category, account, date range and amount range, paging (10-100 a page) and totals for every match.
   Server side: `GET /transactions/search`. `%` and `_` in the search box are searched literally (fixed 2026-12-22).
   Bulk delete and the Dashboard "View all" link done 2026-12-22.
3. *Category and account management screen (S-M), done 2026-12-18:* `/expenses/manage` lists, adds, edits (name, icon,
   colour) and deletes categories and accounts, shows how many transactions use each, and disables delete while one is in use.
   A category with budgets also cannot be deleted (it used to fail with a vague error).
4. ~~*Transfers and balances (L, needs a migration):* opening balance per account, a transfer type that is left out of
   income and expense totals.~~ **Done 2026-12-23** (migration `finance_transfers`, adds columns only): `Account.openingBalance`, `Transaction.toAccountId`, type `TRANSFER`. Balances are computed on read. Transfers are left out of every summary, budget and the Excel export.
5. *Summaries in the database (S-M):* monthly, yearly and category totals are summed in JavaScript, and budgets run one
   query per budget. Fine now, worth changing before the data grows.
6. **DONE (2026-12-28, migration `recurring_transactions`: one table and one column).** *Recurring transactions (L):* Finance > Repeating. A rule (expense, income or transfer; daily, weekly on chosen days, monthly, yearly, every N; optional end date; pause) writes ordinary transactions on the day each is due, including missed days (rent due on the 1st is dated the 1st). Monthly rules keep their day (the 31st stays the 31st or the month's last day). Done once a day while the server is used, plus whenever a rule is saved; there is no scheduler. Deleting a rule keeps what it wrote. Not built: skipping one occurrence, auto-matching an existing transaction to a rule.
7. *Smaller:* ~~currency setting instead of a hardcoded ₹ and "INR"~~ (**done 2026-12-23**, see CLAUDE.md); use `Budget.startDate` (stored, never read);
   budget alerts (done 2026-12-22: Dashboard bars for budgets at 80%+ and over; rollover not built); ~~export that follows the chosen accounts and dates~~ (done 2026-12-22: the export takes the Transactions page filters, and the Dashboard export honours the account filter); a mobile pass on the Dashboard header.

### 3.2 To-Do

**Built:** lists with a ticket prefix; Task > Sub-task > Step in one table with ticket ids that are never reused;
side panel with breadcrumb; sub-tasks and steps as rows in every view; My Day, Important, Planned, All with counts;
recurring tasks (daily, weekdays, weekly, monthly, yearly, every N) with Undo; worklog entry on completion for all
three levels; Excel, CSV, JSON and PDF import, Excel/CSV/JSON export, all carrying the tree and repeat rules.

**On branch `feature/todo-search` (finished and browser-tested, not committed):** search box in the sidebar (ticket id,
title and note, all levels, completed included, exact ticket id first), Enter on a full ticket id opens it,
`/todos?task=PER-15` deep link, copy-link button in the panel, `GET /tasks/key/:key`. Still to do for it: commit and
merge, then update `CLAUDE.md` and the "Not built" note in `docs/plans/task-hierarchy.md`.

**To build, in order:**
1. *Status codes and validation (S):* not-found, "a step cannot have sub-tasks" and repeat-rule errors all return 500
   today. Covered by cross-cutting item 3.
2. *Lists (S), done 2026-12-18:* a "List options" menu in the list header renames or deletes the list (delete names the task count and asks first).
3. *Planned view and sorting (M), done 2026-12-18:* Planned groups by Overdue / Today / Tomorrow / This week / Later; a sort menu (manual,
   due date, priority, title, newest) is in every view header. Sorting is in the browser, the choice resets when you change view.
4. *Quick add (S), done 2026-12-18:* the "Add a task" row has a Due date box; in Planned it defaults to today.
5. *Import fixes (S-M), done 2026-12-18 (PDF importer excluded, see item 10):* Excel date cells, ISO text, day-first text (`20/02/2027`)
   and `20 Feb 2027` are read; an unreadable date leaves the task without a due date instead of failing the file. An unknown `listId`
   is a 400. Cyclic or missing Parent rows come in as top-level tasks, and items nested below a step are counted, and all of this
   comes back as `warnings` shown in the import dialog. Duplicates now mean same title **and** same due day, among top-level tasks only
   (a monthly "Pay rent" no longer skips). Day-first is assumed for `dd/mm/yyyy`; `mm/dd/yyyy` files will be misread.
6. *Phone layout (M), done 2026-12-18:* under 900px the sidebar is a slide-in drawer (menu button in the list header, closes when you
   pick something) and the task panel covers the page under the app bar. Checked at 390px and 1500px; other modules not reviewed on phones.
7. *Parent completion (S), done 2026-12-18:* ticking an item that still has open sub-tasks or steps asks "Complete all / Only this one /
   Cancel" (your choice: ask). `PUT /tasks/:id` takes `completeChildren: true`; each child gets its own Worklog row, never twice.
   Un-ticking never asks and never touches the children.
8. *Drag to reorder (done 2026-12-21; `PUT /tasks/reorder`, works in Manual order only), bulk actions done 2026-12-21 (Select mode: complete, star, add to My Day, delete; complete does not close open sub-tasks). Keyboard shortcuts done 2026-12-22 (`n`, `/`, `j`, `k`, `Esc`, `?`). Collapsible tree done 2026-12-22 (tree icon in the list header, remembered, off by default). Item 8 is complete.*
9. *Tests (M):* **`recurrence.ts` done 2026-12-22** (18 tests: month end, leap day, multi-day weekly, a late task; `cd backend && npm test`, Node's built-in runner). **`streaks.engine.ts` done 2026-12-22** (30 tests: the three checks of a productive day, rounding, N/A, well spent, Plan C, schedules, weekly targets, streaks, chains, weekly review). **`ibs.engine.ts` done 2026-12-22** (28 tests: gut score and bands, red flags, streak, Bristol stats, trend note, trigger insights, automatic food habits). **Smoke script done 2026-12-22** (`cd backend && npm run smoke`, temporary database, 10 checks). **GitHub check done** (`.github/workflows/ci.yml`: both type-checks, unit tests, smoke test, audit report). **Finance date ranges done 2026-12-22** (`dateUtils.test.ts`, 14 tests with a mocked clock on the 29th to 31st, leap years). All of item 9 is done.
10. **DONE (2026-12-23, retired by your decision).** *PDF importer (L):* hand-written line parser tied to one layout, assumes year 2025 for dates without a year, has no
    preview, and `pdf-parse` is unmaintained. Either harden it with a preview step and a year prompt, or retire it if
    you no longer import from Microsoft To-Do.

**Known edge cases to decide on:** reopening a task deletes the occurrence it created even if you edited it; deleting a
list deletes its tasks (worklog rows stay, their source link goes stale); out of scope by earlier decision: repeating
sub-tasks, board view, converting a task to a sub-task, end dates and "2nd Tuesday" repeats.

### 3.3 Worklog

**Built:** full create/read/update/delete; editable grid (inline edit, date picker, priority, row colour, sticky
header); automatic rows from completed tasks, sub-tasks and steps with a duplicate guard; Excel, CSV and JSON import
and export with header aliases and duplicate skipping.

**To build, in order:**
1. **DONE (2026-12-18).** *Find your own entries (S-M):* the page always loads every row. The backend already filters by date; add date range,
   priority, project and text search in the UI.
2. **DONE.** *Delete confirmation (S):* the trash icon now asks first (no undo).
3. **DONE (2026-12-22).** *Totals and summary (M):* a Summary panel counts the shown entries by account, project and priority, and per day, week (Monday start) or month (the worklog has no hours or duration field, so these are entry counts).
4. **DONE (2026-12-18).** *Export what you filtered (S):* the export dialog has a tick box "Only the entries matching my current filters" (shown when a filter is on); `GET /worklog/data/export` takes `from`, `to`, `q`, `priority`, `account`, `noAccount`.
5. *Clean-up (S), mostly done earlier (shared client, `STEP`, date validation, one transaction); only the DB default (`TASK`) vs service default (`MANUAL`) still differs. Original note: the import file creates its own `PrismaClient` (checked) instead of the shared one; the `STEP` source
   type is missing from the validation and the front-end types; the database default (`TASK`) differs from the service
   default (`MANUAL`); validate dates; run the import in one transaction.
6. **DONE (2026-12-18).** *Show the source task (S):* rows made from a completed task have an open-link icon to `/todos?task=<ticket id>` (`GET /worklog` adds `sourceTicketKey`, null once the task is deleted).
7. **DONE (2026-12-29).** *Workbook rebuild from `My_WorkBook.xlsx` (L):* the Excel is the model. New columns Status, Month and Week (derived), and an Achievement flag (the workbook's green rows; old `rowColor` green rows were converted by the migration). Dropdown lists (Nature of Work, Account, Status, Projects per account) are editable on a Lists page and drive the Workbook grid and the To-Do page (`WorklogOption` table; a typed new value joins the list; renaming follows the rows). Ticking a task asks for the details the task does not know yet (tasks can also carry nature/account/project/tools ahead of time; sub-tasks inherit). Pages: Workbook, Dashboard, Achievements, Lists; search of the whole log on every page. The Excel importer reads the workbook layout, the Lists sheet and green fills, with a preview. `WorklogEntry.date` may now be empty (11 rows of the workbook have none). Not built: hours/time spent (the workbook has none), attachments as real files (still text), a per-status colour setting. **Follow-up 2026-12-28:** wrap/"...read more" on long cells (10 words), gold achievements and Red/Yellow dots, and To-Do Excel/CSV/JSON export and import now carry the task's Workbook details (`Nature of Work`, `Account`, `Project / Work`, `Tools`; imported values join the dropdown lists). Bulk-complete in To-Do now asks once for the whole selection (done 2026-12-28).

**To-Do: My Day time slots and e-mail reminders (done 2026-12-29).** A task in My Day can have a start and an optional end time (`startTime`, `endTime`); My Day lists timed tasks first. The backend checks every minute (`reminders.service.ts`) and e-mails through Gmail SMTP (app password in `backend/.env`, see `.env.example`): a reminder `REMINDER_MINUTES` (10) before the start, and a "Not done" message once the end has passed with the task still open. Each mail is sent once (`reminderSentAt`, `missedSentAt`). Only while the backend runs. Not built: reminders for tasks outside My Day, snooze, a settings screen (it is `.env`).

### 3.4 Daily Streaks

**Built:** the scoring engine (productive day, Plan C, well spent, weekday schedules, weekly targets, streaks) as pure
functions matching `CLAUDE.md`; Today, Tracker, Weekly, LeetCode and Settings pages; per-habit dashboard; LeetCode log
with stats; Excel import/export; JSON import with a mapping preview.

**To build, in order:**
1. *Archived-habit stats (S):* an archived habit is excluded from scoring, so its own streak very likely reads 0 while
   its ticks still show. Confirm, then score archived habits for their own page.
2. **DONE (2026-12-23, your decision: remove).** Migration `20261223090000_remove_streaks_phases` drops the `HabitPhase` table and `Habit.points` / `Habit.activeFromPhase`. **Not yet applied to your real `dev.db`:** back it up, then run `cd backend && npx prisma migrate deploy` (the code works before and after). *Phases (S-M):* `CLAUDE.md` says phases are editable in Settings, but there is no phase screen and the save
   function is never called (checked). Phases do not affect scoring. Either add the editor or remove phases,
   `Habit.points` and `activeFromPhase` for good (needs a migration), and make the docs match.
3. **DONE (2026-12-23, your decisions).** Weekly goal and its streak now count Plan C ok days; an all-N/A day is neutral. *Rule loopholes (S):* a day where every habit is N/A becomes a Productive Day; the weekly-goal streak counts
   Productive and Well spent but not Plan C ok, while the overall streak counts all three, so the two numbers on the
   Today page can disagree.
4. **DONE (2026-12-22, `GET /streaks/data/backup`, `POST /streaks/data/restore?confirm=replace`, buttons in Settings).** *Lossless backup (M):* the Excel export drops well-spent marks, weekday schedules, weekly targets, start dates,
   archived habits, Body/Brain minimums, LeetCode gates and the redo flag, and stops at 365 days. Add a full JSON backup
   or make the Excel export complete.
5. ~~*Trend charts (M):* productive days over time, a heatmap and a weekly trend.~~ **Done 2026-12-22:** `/streaks/trends` (day heatmap, productive days per week with the goal line, weekly average completion; 8/16/26 weeks; frontend only).
6. **DONE (2026-12-28).** *Speed (M):* a tick now shows at once (optimistic update of the cached days, rolled back if the save fails), and a quick second tap no longer reads stale state. Measured on a copy of your data: the server answers in 10-70 ms (summary 42 ms, save 68 ms), so narrowing the recompute was left alone; the lag was waiting for the save plus three refetches.
7. **DONE (2026-12-22).** *LeetCode search, filters and pattern/difficulty stats (S-M):* By-pattern table (`leetcode.stats.ts`, 6 unit tests; names merged ignoring case and spaces), search, difficulty, pattern and redo-pending filters.
8. **DONE (2026-12-22).** *Smaller:* duplicate habit names answer 409 with the name in the message, bad and unknown ids answer 400 and 404 (checked in the smoke test; `saveDay` was already one transaction); habits reorder by drag instead of arrows.

### 3.5 IBS Tracker

**Built:** all of `docs/plans/ibs-tracker.md` plus the food-habits addendum: Today, Calendar, Trends and Settings pages;
manual status plus computed gut score; Bristol scale; meals with 21 trigger tags; trigger insights; red-flag
highlighting; food-habits checklist with automatic rules and by-hand overrides; JSON import/export.

**To build, in order:**
1. **DONE (safety pass; the shared `LoadingSpinner` shows the error with a retry).** *Error states and retry (S).*
2. **DONE (safety pass; now pinned by a smoke test, 2026-12-22).** *Input checks and status codes (S):* impossible dates are 400, a missing movement, meal, tag or habit is 404, duplicate names are 409.
3. *Small corrections (S):* the habit tick count in the delete dialog includes "unticked override" rows; the schema
   comment lists 2 of 4 auto rules; ~~the Today page computes "today" once and goes stale after midnight; an invalid
   custom range silently falls back to today~~ (both done 2026-12-22: `useToday` hook, warning on a bad range).
4. *Make the numbers harder to misread (S-M):* "longest gap" counts days you did not log as gaps; "movements per day"
   divides by any logged day; insights test about 20 tags with no allowance for chance and need only 4 exposure days, and
   ignore the manual status, fever and vomiting. Add a confidence note and drop unlogged days from the gap stat. **Insights done 2026-12-23:** minimum 6 days per side, a low-confidence label under 10, a multiple-tags note; the gap stat is still open.
5. ~~*Doctor-visit report (M):* a printable page for a date range with stats, red-flag days, medication and notes.~~ **Done:** `/ibs/report` (frontend only, composed from the existing days/bristol/summary/insights endpoints; print styles hide the app chrome). Medication log added 2026-12-23 (`IbsMedication`: name, dose, time per dose; the report lists medicines and doses).
6. **DONE (2026-12-22, `GET /ibs/data/export-sheet`, Settings page).** *Excel/CSV export, optionally for a date range (M):* Excel has Days (with the computed gut score), Movements and Meals sheets; CSV is the Days table.
7. *Medication log with name, dose and time; optionally sleep, stress and water (M).*
8. **DONE (2026-12-28).** *Merge-style import with a preview (M):* Settings > Backup > Preview import shows a dry run (`POST /ibs/data/import?preview=true`, the real import rolled back, so the counts are exact). An existing day gets its empty fields filled from the file (status, reason, bloating, pain, notes; fever, vomiting and medication switched on when the file says yes); values you already have are never overwritten and are listed as conflicts. Movements, meals and doses are still matched by the duplicate check.
9. *Reminders (L):* needs a scheduler, which this local-only app does not have. Probably leave out.

## 4. Suggested order

**Correctness pass, done 2026-12-18 (branch `feature/correctness-pass`, 30 API checks on a copy of the real data + browser checks):**
- *Finance:* week view now fetches the week by its own dates (a week across two months was missing days); "Today's expense" is today's whatever
  month is shown; year selector reaches older data; a transaction's category must match its type (the real data had no mismatches);
  account, category and budget input validated with Zod; summaries reject month 13; bad ids give 400. Import is now one transaction, matches
  categories and accounts ignoring case, treats a row with Amount In = 0 and money out as an expense (it used to be skipped), skips
  unreadable dates instead of aborting, and reports the real created counts.
- *Streaks:* an archived habit's own page now keeps its streak (it read 0); a day where every habit is N/A is no longer a Productive Day
  (none in the real data); saving a day and its ticks is one transaction; dates must be real days (`2026-02-31` is refused).
- *IBS:* real-date check on every date; the delete-habit tick count ignores "unticked" override rows; schema comment lists all 4 auto rules;
  "Longest gap" ignores stretches that include a day with no log.
- *Worklog:* one shared database client; dates validated; `STEP` source type accepted; import in one transaction and compared by
  calendar day including row colour (it missed duplicates of rows created from tasks).
- *All modules:* ids in URLs are checked (`parseId`), task due dates validated.
- *Not changed, needs your decision:* the Streaks weekly-goal streak does not count Plan C days while the overall streak does (which
  should it be?); phases (restore the editor or remove them); IBS insight statistics and "movements per day" wording; IBS Today page
  going stale after midnight and the silent fall-back for an invalid custom range.


1. **Now:** commit and merge the To-Do search (done and tested).
2. **Safety pass (about 2 days):** bind to localhost, daily backup, `npm audit fix`, `HttpError` mapping, shared error
   component. Touches every module and prevents data loss.
3. **Correctness pass (about 3 days):** Finance date ranges and validation, Streaks archived-habit stats and rule
   loopholes, IBS input checks, Worklog clean-up.
4. **Everyday usability:** Worklog filters and totals, Finance transactions page and category/account screen, To-Do
   Planned grouping, list rename/delete and phone layout.
5. **Then the bigger features, by what you use most:** Finance transfers and balances, IBS doctor report, Streaks
   charts and lossless backup, To-Do drag and drop.
6. **Alongside:** unit tests for the pure engines and the CI check, starting with `recurrence.ts`.

## 5. Questions that change the plan

- **Phases in Streaks:** do you want them back (editor, used in scoring) or removed?
- **Finance:** do you use transfers between your own accounts? If so, balances and transfers move up.
- **PDF import:** will you still import from Microsoft To-Do? If not, the brittle importer can go.
- **Other devices:** is the app only ever used on this machine? If you want to open it from a phone, the localhost
  binding in item 2.1 needs a different answer (a login or a private tunnel).
