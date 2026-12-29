# CLAUDE.md - Project Context for Claude Code

## Project Overview
ProductivityApp is a local-first personal productivity suite: a monorepo with a React
frontend and an Express backend, using SQLite (Prisma ORM) for persistence. Single user,
no authentication.

## Commands
- `npm run dev` (root) — starts both backend and frontend concurrently
- `npm run build` then `npm start` (root) — production mode: the backend compiles to `backend/dist`, the frontend to `frontend/dist`, and Express serves both on port 4000 (`FRONTEND_DIR` overrides the folder; API paths are never answered with the page). Nothing is served in dev, where Vite does it
- `cd backend && npm run dev` — Express server on port 4000
- `cd frontend && npm run dev` — Vite dev server on port 5173
- `cd backend && npx prisma migrate dev` — run database migrations
- `cd backend && npx prisma db seed` — seed default categories, accounts, and task list
- `cd backend && npx prisma generate` — regenerate the Prisma client after schema edits
- `cd backend && npx tsc --noEmit` — type-check backend
- `cd frontend && npx tsc --noEmit` — type-check frontend

- `cd backend && npm run smoke` — starts the server on a temporary database and walks the main To-Do/Worklog flows (never touches the real DB)
- `cd backend && npm test` — unit tests (`*.test.ts`, Node's built-in runner); `todos/recurrence.test.ts`, `streaks/streaks.engine.test.ts`, `streaks/leetcode.stats.test.ts`, `ibs/ibs.engine.test.ts` and `shared/utils/dateUtils.test.ts`

There are no other tests and no ESLint/Prettier config in this project.
Type-checking both packages plus `npm test` is the automated verification available.

## Database location
`DATABASE_URL` in `backend/.env` points at a OneDrive-synced path
(`C:/Users/<user>/OneDrive/productivity-app-data/dev.db`), not at `backend/prisma/dev.db`.
That is deliberate — OneDrive sync is how data moves between machines. `backend/prisma/dev.db`
is an abandoned leftover from before the move; do not use it.

Migration history was baselined on 2026-03-06 (`20260306120000_baseline`) after a long
period of schema changes applied with `db push`. That single migration reflects the whole
current schema. Going forward, change the schema with `prisma migrate dev` so history and
database stay in sync — and back up the OneDrive `dev.db` before any migration that drops
or rewrites a table.

## Architecture

### Backend (`backend/`)
- Pattern: `routes → controller → service → prisma` (no repository layer)
- Entry point: `backend/src/server.ts`
- Shared utilities: `backend/src/shared/` (db, middleware, types, utils)
- Modules: `backend/src/modules/<module-name>/`
- Database: SQLite (see above), schema at `backend/prisma/schema.prisma`
- Validation: Zod schemas in `*.types.ts` files
- All routes use `asyncHandler`; `errorHandler` maps `ZodError` → 400, everything else → 500
- File uploads use `multer` with memory storage and a 10MB cap
- Errors: throw `HttpError.badRequest / notFound / conflict` (`shared/utils/httpError.ts`) for anything the client should see as
  400 / 404 / 409. `errorHandler` also maps Prisma P2025 → 404, P2002 → 409, P2003 → 400, malformed JSON and multer errors → 400. A plain
  `Error` is a 500, so reserve it for real bugs.
- The server listens on `127.0.0.1` only (there is no login). Env overrides: `HOST`, `PORT`, `CORS_ORIGIN` (comma separated).
- Backups: `shared/db/backup.ts` writes a dated copy (`dev-YYYY-MM-DD.db`, `VACUUM INTO`) to `backups/` next to the database file at start-up
  and every 6 hours, keeping 14. Env: `BACKUP_DIR`, `BACKUP_DISABLED=true`.

### Frontend (`frontend/`)
- Pattern: RTK Query for data fetching, modular feature folders
- Entry point: `frontend/src/main.tsx`
- State: Redux store at `frontend/src/store/index.ts`, one RTK Query API slice per module
- Shared components: `frontend/src/shared/components/` (AppLayout, PageHeader, ConfirmDialog,
  LoadingSpinner, EmptyState, IconPicker)
- Modules: `frontend/src/modules/<module-name>/` with `types/`, `store/`, `hooks/`,
  `components/`, `pages/`
- Vite proxies `/api` to `127.0.0.1:4000`
- Failed requests: `store/apiErrorSlice.ts` records every failed RTK Query request; `ApiErrorNotice` (in `AppLayout`) shows a snackbar, and
  `LoadingSpinner` shows the error with a retry instead of spinning forever when a load has failed

## Implemented Modules

### Finance Tracker (`/expenses`)
Expenses **and** income, across multiple accounts, with budgets. Despite the `expenses`
folder and route names, the core model is `Transaction` with a `type` of `EXPENSE` or `INCOME`.
- Backend: `backend/src/modules/expenses/` (transaction.*, category.*, account.*, budget.*,
  importExport.*)
- Frontend: `frontend/src/modules/expenses/` — 7 pages: Dashboard, Transactions (search, filters, paging), Calendar, Analytics, Budgets, Repeating, Categories & Accounts
- DB models: `Transaction`, `Category`, `Account`, `Budget`, `RecurringTransaction`, `FinanceSettings`
- Summaries (daily/monthly/yearly/category) are aggregated server-side, not in the browser
- `GET /transactions/search` (mounted before `/:id`) is the paged, searchable list behind the Transactions page; it also returns totals for every match
- `GET /data/export` takes the same filters as `/transactions/search` (`q`, `type`, `categoryId`, `accountIds`, `startDate`, `endDate`, `minAmount`, `maxAmount`; shared `buildTransactionWhere`) plus the older `year`, `month`, `accountId`
- **Currency:** `FinanceSettings` (single row, id 1; `GET/PUT /api/v1/finance-settings`, created on first read with INR). Amounts carry no currency and are never converted; the setting only decides how they are shown (`useCurrency()` in `frontend/src/modules/expenses/hooks/`, Intl-based `fmt(n, decimals?)` and `symbol`; never write a literal ₹ again) and the `CCY` columns of the Excel export. Offered codes are in `financeSettings.service.ts`; the selector is on Categories & Accounts.
- **Transfers and balances:** a `Transaction` of type `TRANSFER` moves money from `accountId` to `toAccountId`; it is neither income nor expense, so every summary (daily/monthly/yearly/category), budget and the page totals leave it out, and the Excel export skips it. It points at a hidden system category (`type: 'TRANSFER'`, created on first use, not listed by `GET /categories`). A transfer cannot be turned into an expense or income or back. `Account.openingBalance` is stored; `GET /accounts` returns a computed `balance` = opening + income - expenses - transfers out + transfers in. A transfer shows under both accounts in the Transactions list filter, and an account used by one cannot be deleted.
- **Repeating transactions:** `RecurringTransaction` rules (`/api/v1/recurring-transactions`; `recurring.service.ts`; Finance > Repeating) hold type (expense, income or transfer), amount, category/accounts, the repeat (same pure date rule as To-Do, `todos/recurrence.ts`), `startDate` (its day of the month is the anchor, so a rule on the 31st stays on the 31st or the month's last day), `nextDate`, optional `endDate` and `active`. `generateDue()` writes every occurrence up to today as an ordinary `Transaction` (dated on its due day, missed days included; `Transaction.recurringId` links back, set to null when the rule is deleted) and moves `nextDate` in the same database transaction, so nothing is written twice. There is no scheduler: `ensureGeneratedToday()` runs from a middleware before Finance requests at most once a day, and a save runs it too. An account or category used by a rule cannot be deleted.
- Most endpoints accept an `accountIds` query param — comma-separated, e.g. `1,2,3`

### To-Do (`/todos`)
Microsoft To-Do style: `TaskList → Task → Sub-task → Step`, plus smart views (My Day, Important,
Planned, All) resolved server-side in `task.service.ts`.
- Backend: `backend/src/modules/todos/` (task.*, taskList.*, todoImportExport.*)
- Frontend: `frontend/src/modules/todos/` — single page with its own three-pane layout
- DB models: `TaskList`, `Task` (self-referencing), `TicketCounter`

**Recurring tasks:** a task can repeat (daily, weekdays, weekly on chosen days, monthly, yearly, every N). Completing a repeating task
(`updateTask`) creates the **next occurrence as a new `Task`** in the same transaction, so every completion keeps its own id and the
Worklog guard above still works unchanged. The date rule is pure code in `backend/src/modules/todos/recurrence.ts`: first scheduled
date after the old due date **and** after today (a late task never comes back overdue or on the day it was finished). The new task
copies title, note, list, priority, importance and the rule, with its sub-tasks and steps copied unticked (due dates shifted) and not in My Day. `Task.spawnedTaskId` stops a
second spawn; reopening a completed task deletes the occurrence it spawned if that one is still open. A repeating task must have a due
date. The response to completing one carries `nextTask`, which the UI uses for the "Next due ..." message with Undo. Excel, CSV and
JSON export and import carry `Repeat Unit` / `Repeat Every` / `Repeat Days`. Plan: `docs/plans/recurring-tasks.md`.

**Hierarchy:** three levels in one `Task` table (`parentId`, `level` 0/1/2; a sub-task is a task whose parent is a task, a step
has a sub-task as parent). Each item has a unique `ticketKey` (`PER-12`) from its list's `keyPrefix` (`TSK` for no list); numbers come
from `TicketCounter`, are never reused, and an item keeps its id when moved. Sub-tasks and steps always live in the parent's list, show
as their own rows in every view labelled with the parent's path, and open in the side panel with a breadcrumb back up. Repeat is level 0
only. Deleting cascades. Import/export carry the tree. Plan: `docs/plans/task-hierarchy.md`.
**Search:** `GET /tasks?q=` matches ticket id, title and note across all levels, lists and statuses (completed included, max 100, exact
ticket id first); `GET /tasks/key/:key` looks up one ticket id (mounted before `/:id`). The sidebar search box uses them (`todoUiSlice.searchQuery`),
Enter on a full id opens it, and `/todos?task=PER-15` is a deep link handled in `TodoPage`. Project status and backlog: `plan.md`.
- List extras: drag to reorder (`PUT /tasks/reorder`, manual order only), select mode with bulk complete/star/My Day/delete, keyboard shortcuts (`hooks/useTodoShortcuts.ts`), and an optional nested view (tree icon; `localStorage` key `todo.nested`) that draws sub-tasks and steps under their task when it is in the same list
- **My Day time slots and e-mail:** a My Day task can carry `startTime` / `endTime` ("HH:mm", machine clock; end needs a start and must be later; leaving My Day clears them). `reminders.service.ts` runs every minute from `server.ts` (`startReminders`) and, through `shared/utils/mailer.ts` (nodemailer, Gmail app password: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `MAIL_TO`, optional `REMINDER_MINUTES`, `SMTP_HOST`/`SMTP_PORT`, `REMINDERS_DISABLED`; see `backend/.env.example`), sends a reminder before the start and a "Not done" mail after the end for open tasks in today's My Day. The pure rule is `reminders.engine.ts` (unit tested); each mail is sent once (`reminderSentAt`, `missedSentAt`, marked only after the send worked, cleared when the slot changes). A slot already over when saved never sends a "missed" mail. `GET /reminders/status`, `POST /reminders/test`. Nothing is sent while the backend is off.
- This module renders its own sidebar; `AppLayout` hides the global drawer on `/todos`
- `todoUiSlice` holds the selected view/list/task (the only non-RTK-Query client state)

### Worklog / Workbook (`/worklog`)
The Excel-like work log, modelled on the user's `My_WorkBook.xlsx`. Pages: Workbook (grid), Dashboard, Achievements, Lists; every page has the search box of the whole log (`GET /worklog/search`, every word must match in any column; on the grid page the same box filters the grid).
- Backend: `backend/src/modules/worklog/` (worklog.*, `worklog.engine.ts` pure rules and dashboard numbers, `worklogOptions.*` dropdown lists, worklogImportExport.*)
- Frontend: `frontend/src/modules/worklog/` (`components/WorkbookFields.tsx` holds the shared dropdown fields used by the grid, the To-Do completion dialog and the task panel)
- DB models: `WorklogEntry` (`date` may be null; `status`; `achievement`; `rowColor` is gold/red only), `WorklogOption` (kind NATURE, ACCOUNT, STATUS, PROJECT or TOOL; a project's `parentId` is its account; a tool is one name of the comma separated Tools field, kept in the list by `learnOptions`, renaming it rewrites the entries and tasks that use it)
- **Derived on read, never stored:** `month` ("2026-05"), ISO `week`, and `missing` (which of nature, account, project, status are empty).
- **Dropdown lists:** `/worklog/options` (GET lists with usage counts and tool suggestions; POST/PUT/DELETE). Entries and tasks store the chosen *text*, so removing an option changes no row and renaming one rewrites the rows and tasks that used it. Saving an entry or task with a value that is not on a list adds it (`learnOptions`, a project goes under its account). Defaults (statuses, natures) are created lazily; accounts and projects come from your data or the import.
- **Achievements** are the green rows of the workbook (`achievement` flag, shown green, trophy toggle, Achievements page, Dashboard).
- **Dashboard** (`GET /worklog/dashboard?month=&account=`): KPIs, by month (18 months, account filter only), nature, account, status, weekday, 53-week heatmap, top projects and tools, latest achievements and entries.
- **Import / export:** the importer reads the workbook layout by header names (any case or punctuation), the `Lists` sheet, and **green row fills** (`shared/utils/xlsxFills.ts` reads the fills from the xlsx XML because SheetJS community edition does not expose them); Excel dates are read as day numbers, rows without a date are kept, empty rows skipped, `?preview=true` runs it all in a transaction and rolls back. Rows already there are skipped (count based), but gain a status or the achievement mark from the file. Export writes the same layout plus a Lists sheet.

**Task → Worklog automation:** completing a task, sub-task or step auto-creates a `WorklogEntry`
(`task.service.ts`, in `updateTask`; `sourceType` TASK, SUBTASK or STEP, all keyed by the task id). Duplicates are prevented by looking
up an existing entry with the same `sourceType` + `sourceId` before inserting, so re-completing
a reopened task does not add a second row. Until a project is chosen, a sub-task is logged under its parent's title and a step under "parent > sub-task". If you touch task completion, preserve that guard. `PUT /tasks/:id` with `completed: true, completeChildren: true` also completes every open item under it (each logged once); the UI asks first (`useCompleteItem`).
**Workbook details on tasks:** a task carries optional `wlNature`, `wlAccount`, `wlProject`, `wlTools`; the task response adds `wlEffective` (its own, else the nearest item above it that has them). The row is logged with those. `useCompleteItem` opens the "Log to Workbook" dialog when nature, account or project are still unknown (skippable; "don't ask again" is `localStorage` `worklog.askOnComplete`, switch on the Lists page); the answers go in `PUT /tasks/:id { completed: true, worklog: {...} }`, are remembered on the task (so a repeating task's next occurrence has them) and children closed with it inherit them. Bulk complete asks once for the whole selection (`TaskListView`, the same dialog without remarks or achievement) when some picked task still lacks nature, account or project; each task takes the answers only for what it does not know.

**LeetCode auto-log:** completing an item that mentions LeetCode (title, project, account or a tool tag) fills Streaks for the completion day (`streaks/leetcode.autolog.ts`, called from `logWorklog`; failures are logged and never undo the completion). It ticks the active habit whose name contains "leetcode" (the most used one; an existing tick or N/A is left alone) and, when the title carries a problem (`LeetCode #1299: Name`, or any title under a project called LeetCode), adds a `LeetCodeEntry` (problem `#1299 Name`, link from the name, pattern = first non-generic tool tag, difficulty from an easy/medium/hard word, else EASY, solved solo). The same problem on the same day is never added twice.

### Daily Streaks (`/streaks`)
Habit tracker driven by the `sridhar_habit_tracker.xlsx` workbook (daily grid, weekly
review, LeetCode log). Six pages: Today (check-in + streak chains), Tracker (monthly grid),
Weekly, Trends (day heatmap and weekly charts), LeetCode, Settings.
- Backend: `backend/src/modules/streaks/` (streaks.*, leetcode.*, streaksImportExport.*)
- Frontend: `frontend/src/modules/streaks/`
- DB models: `HabitSettings` (single row, id 1), `Habit`, `HabitDay`, `HabitEntry`,
  `LeetCodeEntry`
- **Scores and streaks are computed, never stored.** All rules live in `streaks.engine.ts` as pure
  functions (productive / Plan C / not-yet result, week from the start date, streaks,
  weekly stats), so changing a threshold or the start date recalculates all history.
- Dates are `"YYYY-MM-DD"` strings, not `DateTime`, so a habit day never shifts with timezones.
- An entry row means `DONE` or `NA` (not applicable); no row means missed. A day with no entries is
  "not logged" (no result); a past day that is not logged breaks streaks, today never does.
- LeetCode page: `GET /streaks/leetcode` also returns `patterns` (per-pattern counts, solo rate, average minutes; `leetcode.stats.ts`, pure and unit tested); search and filters run in the browser over the full list.
- Settings (start date, thresholds, weekly goal, LeetCode gates) and habits are all editable
  in the Settings page. Defaults (the workbook's 19 habits) are created lazily by
  `ensureDefaults()` on first use, not by `prisma db seed`.
- **A Productive Day is four checks, no points.** At least `productiveThreshold` of that day's Anchor habits, `foodNeeded` (3) Food habits (group `FOOD`: Breakfast, Lunch, Dinner, Fruits/Dry fruits; added 2026-12-30, migration `streaks_food_group`), `bodyNeeded` (2) Body habits and `brainNeeded` (1) Brain habits, the
  Food/Body/Brain minimums capped at what the group has available that day. N/A habits drop out. A habit has an optional
  `weekdays` schedule (`"1,2,3,4,5"`, 0=Sun; unscheduled days never break its streak; a one-off tick on an
  unscheduled day just counts), an optional `startDate` (before it the habit is not part of the day), or a
  `weeklyTarget` ("N days a week", Monday-Sunday): a bonus that counts when done, never required; its streak
  counts weeks. Plan C uses `planCThreshold` on Anchor only. Phases, `Habit.points` and `Habit.activeFromPhase` were removed on
  2026-12-23 (migration `remove_streaks_phases`); old backups and workbooks that still contain them import fine, the extra fields are ignored.
- **Day well spent**: `HabitDay.wellSpent` is a manual mark (Today page switch, Tracker checkbox) that makes a day a
  good day whatever the points say (a trip, say). Result codes: `PRODUCTIVE` (shown as "Productive Day"), `WELL_SPENT`,
  `PLAN_C_OK`, `NOT_YET`. The overall streak ("Productive streak") counts productive days, well spent and Plan C ok. The weekly-goal count (and its streak) counts the same three. A day where every entry is N/A and it is not marked well spent is **neutral** (`DayScore.neutral`): not logged, no result, and it neither extends nor breaks a streak (shown as N/A in the chain).
  The JSON importer can map a file habit (e.g. "Productive Day") to well-spent marks instead of a habit.
- Archiving a habit (switch off) keeps its history but excludes it from scoring; deleting cascades.
- **Full backup** (`streaksBackup.service.ts`): `GET /streaks/data/backup` is a lossless JSON of everything Streaks stores (every habit field, days, ticks, notes, well-spent marks, LeetCode); `POST /streaks/data/restore?confirm=replace` replaces all of it in one transaction after saving a `streaks-before-restore-*.json` snapshot in the backups folder. Excel and the other-app JSON are lossy by design.
- Import reads the workbook by sheet/header names (Settings, Tracker, LeetCode log); export writes
  the same layout. Import with `overwriteSettings` (default true) replaces start date, thresholds
  and habit list from the file.
- JSON import/export (`streaksJson.service.ts`) handles the "completions per habit" format of other habit apps:
  preview suggests a name match for each file habit, the UI confirms a mapping (map / create / skip), and
  import only adds DONE entries (idempotent). Per-habit streaks run from the earliest logged day, so
  history imported from before the plan start date still counts.

### IBS Tracker (`/ibs`)
Gut-health log: daily status, bowel movements (Bristol scale), meals with trigger tags, and views over time.
Pages: Today, Calendar, Trends, Doctor report (`/ibs/report`, printable summary of a range built in the browser from the existing endpoints), Settings. Plan and decisions: `docs/plans/ibs-tracker.md`.
- Backend: `backend/src/modules/ibs/` (ibs.*, ibsImportExport.*, `ibs.bristol.ts`, `ibs.engine.ts`)
- Frontend: `frontend/src/modules/ibs/`
- DB models: `IbsDay` (manual status/reason/flags, bloating, peak pain), `IbsMovement`, `IbsMeal`, `IbsTrigger`,
  `IbsMealTrigger`, `IbsHabit`, `IbsHabitCheck`, `IbsMedication`
- **Everything derived is computed on read, never stored**, in the pure functions of `ibs.engine.ts`: the gut score
  (0-100, weighted Bristol/pain/bloating/urgency/blood, bands GOOD/OKAY/ROUGH/SEVERE), status streak, month counts,
  Bristol stats, trend note and trigger insights. Weights and thresholds are constants at the top of that file.
- The manual status (GOOD/OKAY/FLARE/SICK + `sickReason`) and the computed score are both always shown; neither
  overrides the other. Trigger insights exclude every day whose `sickReason` is set and is not `IBS_FLARE`, and compare
  exposure days only with "clean" days (no exposure the day before, that day or the day after). A verdict needs `INSIGHT_MIN_DAYS` (6) days on each side; each insight carries `confidence` (`low` under `INSIGHT_SOLID_DAYS` = 10 on a side) and the result carries `tagsTested`, which the UI uses for a chance note.
- The 7 Bristol types live once, in `ibs.bristol.ts`, served at `GET /api/v1/ibs/reference`; the frontend loads them
  and adds only colour and glyph (`ibsStyle.tsx`). Transit times there are rounded approximate averages.
- Dates are `"YYYY-MM-DD"` and times `"HH:mm"` strings. Default trigger tags are created lazily by `ensureDefaults()`.
- Tracking, not medical advice: red flags (blood, mucus, pain 7+/10, fever) are highlighted, never diagnosed.
- **Food habits checklist**: a daily list of things to do (home-cooked food, ate on time, ...), editable in Settings, ticked on
  the Today page, shown in the day drawer. A `IbsHabitCheck` row means done, no row means not done; counts are computed on read.
  Archiving a habit keeps its history; deleting removes its ticks. Defaults are created lazily by `ensureDefaults()`.
  A habit can be **automatic** (`IbsHabit.auto`): its default is worked out from the day's meals in `autoHabitDone` (`ibs.engine.ts`),
  never stored. The user can still tick or untick it for a day: that stores an override (`IbsHabitCheck.done`, true or false), and
  setting it back to what the rule says deletes the override. Rules: `ALL_MEALS` (breakfast, lunch and dinner logged), `EARLY_DINNER` (dinner before 20:00),
  `NO_OUTSIDE_FOOD` and `NO_SPICY_OILY` (at least one meal logged and none carries the listed trigger tags, matched by name).
- **Medication log**: `IbsMedication` rows (date, optional time, name, optional dose and notes) via `/ibs/medications` (+ `/medications/names`, most-used first with the last dose, for suggestions). A day's `tookMedication` is the manual yes/no switch **or** any logged dose; `medicationSwitch` is the switch alone, and the Today switch is locked while doses exist. Included in the day payload (`medications`), JSON export/import (count-based duplicate check), the Excel Medication sheet (and names in the Days sheet) and the doctor report.
- JSON import/export (`ibsImportExport.service.ts`) is idempotent: count-based duplicate detection. An existing day is **merged**: empty fields are filled from the file, yes/no flags the file says yes to are switched on, and a differing value is kept and reported as a conflict (never overwritten). `POST /ibs/data/import?preview=true` runs the same code and rolls the transaction back, so the Settings page can show the exact result before saving.

### Import / Export
All five modules support import and export via `multer` + `xlsx`. `xlsx` is SheetJS 0.20.3 installed from the vendor's own tarball (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` in `backend/package.json`; the npm registry copy stops at the vulnerable 0.18.5), so `npm install` needs internet access to that host. exceljs was tried and rejected: it pulls in vulnerable `unzipper` and `uuid`. The To-Do importer reads Excel, CSV and JSON (the PDF importer for
Microsoft To-Do print exports was retired on 2026-12-23; a `.pdf` upload is refused with a clear message).

## API Routes (mounted in `backend/src/server.ts`)
| Base path | Module |
|-----------|--------|
| `/api/v1/transactions` | Transactions + `/summary/{daily,monthly,yearly,category}` |
| `/api/v1/categories` | Categories (CRUD) |
| `/api/v1/accounts` | Accounts (CRUD) |
| `/api/v1/budgets` | Budgets (CRUD) + `/summary` with spent/remaining |
| `/api/v1/recurring-transactions` | Repeating transactions (CRUD) |
| `/api/v1/data` | Finance import/export |
| `/api/v1/lists` | Task lists (CRUD) |
| `/api/v1/tasks` | Tasks + `/stats` + `/:taskId/subtasks` (legacy wrappers over `parentId`) |
| `/api/v1/tasks/data` | To-Do import/export (mounted before `/tasks`) |
| `/api/v1/worklog` | Worklog entries (CRUD) + `/search`, `/dashboard` |
| `/api/v1/worklog/options` | Dropdown lists (mounted before `/worklog`) |
| `/api/v1/worklog/data` | Worklog import/export (mounted before `/worklog`) |
| `/api/v1/streaks` | Habit config (`/config`, `/settings`, `/habits`), daily log (`/days`), `/summary`, `/weekly` |
| `/api/v1/streaks/leetcode` | LeetCode log (CRUD + stats; mounted before `/streaks`) |
| `/api/v1/streaks/data` | Habit tracker Excel import/export, plus JSON (`/import-json/preview`, `/import-json`, `/export-json`) (mounted before `/streaks`) |
| `/api/v1/ibs` | IBS tracker: `/reference`, `/days`, `/movements`, `/meals`, `/triggers`, `/habits`, `/summary`, `/bristol`, `/insights` |
| `/api/v1/ibs/data` | IBS JSON export/import (mounted before `/ibs`) |
| `/api/health` | Health check |

Note the ordering constraint (`/ibs/data` likewise before `/ibs`): `/tasks/data`, `/worklog/data` and the `/streaks/*` sub-paths must stay
mounted **before** `/tasks`, `/worklog` and `/streaks`, or the `/:id` routes will swallow them.

## Conventions
- **Dates are "YYYY-MM-DD" text in every module** (Finance `Transaction.date` / `Budget.startDate`, To-Do `dueDate` / `myDayDate`, Worklog `date`, Streaks, IBS), never `DateTime`; only `createdAt`, `updatedAt` and `completedAt` are instants. Use `toDay()` / `todayDay()` from `shared/utils/dateText.ts` for anything coming in (it also accepts an ISO time and turns it into the local day), compare ranges as strings (`gte` / `lte`), and `getMonthRange` / `getYearRange` (`dateUtils.ts`) return day strings. Responses carry the plain day, so the frontend must not `new Date()` them for arithmetic; `dayjs('2026-12-23')` is fine. The migration converted old instants with a fixed India offset (UTC+5:30).
- Backend API responses use shape: `{ success: boolean, data?: T, error?: string }`
- Frontend RTK Query slices use `transformResponse` to unwrap the `data` field
- Cache invalidation via RTK Query tags — finance: `['Transaction', 'Category', 'Summary',
  'Account', 'Budget']`; todos: `['Task', 'TaskList', 'TaskStats']`; worklog: `['Worklog']`; streaks: `['StreakConfig', 'StreakDay', 'LeetCode']`; ibs: `['IbsDay', 'IbsTrigger', 'IbsHabit']`
- Partial updates: services build an `updateData` object with `if (x !== undefined)` guards
  rather than passing the payload straight through
- MUI for all UI components, Inter font family
- Day.js for date operations; Recharts for charts; Zod for validation on both sides

## Adding a New Module
1. Add Prisma models to `backend/prisma/schema.prisma`, run `prisma migrate dev`
2. Create backend module: `backend/src/modules/<name>/` with types, service, controller, routes
3. Mount routes in `backend/src/server.ts`
4. Create frontend module: `frontend/src/modules/<name>/` with types, store (RTK Query),
   hooks, components, pages
5. Register RTK Query slice (reducer *and* middleware) in `frontend/src/store/index.ts`
6. Add routes in `frontend/src/App.tsx`
7. Add nav items in `frontend/src/shared/components/AppLayout.tsx` (flip `ready: true`)
