# Task hierarchy: Task > Sub-task > Step, with ticket ids (To-Do module)

Status: **being built** on branch `feature/task-hierarchy`. Section 8 records the decisions as taken.

## 1. What you asked for

- "Steps" are renamed **Sub-tasks**.
- Clicking a sub-task opens it in **its own side panel**, like Jira, linked back to its parent task.
- A sub-task is as capable as a task (due date, priority, notes, important) **and can have its own steps**. Three levels:
  Task, Sub-task, Step.
- Every item gets a **ticket id**.
- Sub-tasks also show up as **their own rows in the task lists** (My Day, Planned, All, a list), labelled with the parent's name.

## 2. How it works today

- `Task` and `SubTask` are two tables. A `SubTask` has only a title, a done flag, a sort order and its `taskId`. It has no due date,
  priority, notes or children.
- The detail panel shows the parent's sub-tasks under "Steps". Nothing opens a sub-task on its own.
- Used in: the task service, import/export (Excel, CSV, JSON, the PDF importer), recurring tasks (they copy sub-tasks), the Worklog
  link, the row counter ("2/5"), and four frontend components.
- Completing a task or sub-task creates a Worklog entry, guarded by `sourceType` + `sourceId`. **Sub-task ids are Worklog source
  ids**, so changing how sub-tasks are stored must keep those links valid (the real DB has 66 sub-tasks and 2 Worklog entries).

## 3. Design: one table, three levels

Replace the separate `SubTask` table with a **self-referencing `Task`**: a task has an optional `parentId` and a `level`
(0 task, 1 sub-task, 2 step). Why one table:

- A sub-task "same as a task" means every field and every screen works for it with no copying: due date, priority, notes,
  important, My Day, panel, completion, Worklog.
- The row in the list, the panel and the API are the same code at every level, so nothing is built three times.
- Limit of three levels is enforced by the service (a step cannot have children), as in Jira where sub-tasks cannot nest further.

### 3.1 Data model (migration `task_hierarchy`)

New columns on `Task`:

| Column | Meaning |
|---|---|
| `parentId` | Parent item, null for a top-level task. Cascade delete: deleting a task deletes its sub-tasks and steps. |
| `level` | 0, 1 or 2. Derived from the parent, stored so the smart views can filter cheaply. |
| `ticketKey` | Unique ticket id such as `PER-12`. Assigned once at creation and never changes or gets reused. |

Existing `SubTask` rows are **moved into `Task`** as level 1 with their parent. Inside one migration:
1. Insert each `SubTask` as a `Task` (`parentId` = its task, same list as the parent, title, done state, sort order).
2. Re-point Worklog entries: `sourceType = 'SUBTASK'` and the old id become `SUBTASK` with the new task id, so the guard keeps working
   and a completed sub-task is not logged twice.
3. Give every existing item a ticket id in creation order.
4. Drop `SubTask`.
The real database is backed up first, and I compare row counts, completed counts and Worklog links before and after, as with the
recurring-tasks migration.

### 3.2 Ticket ids

`<PREFIX>-<number>`, unique, shown as a small tag on rows and in the panel header, and searchable. Details depend on your answer
to decision 1.

### 3.3 Inheritance rules

- A sub-task or step **belongs to its parent's list**. Moving the parent to another list moves all its descendants.
- **Done is independent**: completing a parent does not auto-complete children, and finishing all children does not auto-complete
  the parent (as in Jira). The parent row shows progress, for example "2/5 sub-tasks".
- **Repeat applies to top-level tasks only.** When a repeating task completes, its whole tree is copied to the next occurrence,
  unticked, with new ticket ids.
- **Worklog**: completing any level creates one entry, as now (`TASK`, `SUBTASK` or `STEP` as the source type). A sub-task's entry
  carries the parent's title in `projectWork`, a step's entry carries the task and sub-task titles.

### 3.4 What shows in the lists (the "mirror")

- **All, a list, Planned, My Day, Important** show top-level tasks **and** sub-tasks as their own rows. A sub-task row is labelled
  `Parent title > Sub-task title` with its ticket id, and ticking it updates the parent's progress.
- Sub-tasks have their own due date, important flag and My Day toggle, so the smart views pick them up like any task.
- **Steps are full items too** (decision 2): same fields as a sub-task, shown as their own rows labelled `Task > Sub-task > Step`.
- Counts in the sidebar (My Day 5, All 14) count sub-tasks as well, since they are rows.

### 3.5 The panel and navigation

- Clicking a row or a sub-task opens it in the right-hand panel. The selection state already holds one task id, so it just points at
  any level.
- The panel header shows a **breadcrumb**: `PER-12 Plan trip  >  PER-15 Book flights  >  PER-17 Compare fares`, each part clickable,
  so you can always go back up. A sub-task's panel lists its steps; a task's panel lists its sub-tasks, each clickable.
- The "Add a step" box becomes **Add a sub-task** in a task's panel and **Add a step** in a sub-task's panel. All wording changes
  from "Steps" to "Sub-tasks" at the task level.
- A sub-task panel has the same controls as a task (due date, priority, notes, important, My Day, list shown read-only because it
  follows the parent) except Repeat, plus a "Parent" link.
- Selecting an item deep-links: `/todos?task=PER-15` opens it directly.

### 3.6 API

The `/tasks` endpoints already do the work: `POST /tasks` accepts `parentId`, `GET /tasks/:id` returns the item with its children and
its breadcrumb, and `PUT`/`DELETE` work at any level. The old `/tasks/:taskId/subtasks` routes stay as thin aliases that create or edit
a level 1 task, so nothing else breaks while the screens move over. The list endpoints get a `topLevelOnly` option for the places that
want parents only.

### 3.7 Import and export

- **Export:** JSON nests `subtasks` with their own `steps`, with fields and ticket ids. Excel and CSV stay one row per **task and
  sub-task** with `Ticket`, `Parent` and `Level` columns (steps in a `Steps` cell), so they stay filterable.
- **Import:** old files (sub-tasks as a list of titles) still load as level 1 sub-tasks. New ticket ids are always assigned fresh, so
  an import can never clash with an existing key.
- The PDF importer is unchanged: Microsoft To-Do only has tasks and one level of steps, and those become tasks and sub-tasks.

## 4. Build order

1. Migration, with the backup and the before-and-after checks above.
2. Service: parent and level rules, ticket assignment, list inheritance, tree copy for recurrence, Worklog source types.
3. API: `parentId`, breadcrumb, children, the aliases, `topLevelOnly`.
4. Frontend: types and API slice, breadcrumb header, clickable sub-task and step lists, the renaming, sub-task rows with the parent label
   and ticket tag, progress count.
5. Import and export.
6. Docs (`CLAUDE.md`, `AGENTS.md`, this plan).
7. Verify.

## 5. Verification

- `npx tsc --noEmit` in both packages.
- Migration check on a scratch copy of the real DB: counts of tasks (170), sub-tasks (66) and completed before and after, every sub-task
  attached to the right parent, Worklog entries still pointing at the right items, every item has a unique ticket id.
- API on the scratch copy: create at each level, the three-level limit, move a parent between lists, delete a parent (children go),
  completion and Worklog at each level with no duplicates, a repeating task copying its whole tree.
- Browser: open a task, add a sub-task, open it, add a step, use the breadcrumb back to the top, tick things and watch the progress
  counts, see the sub-task as its own row in All and in Planned with its parent's name, rename check ("Sub-tasks" everywhere), phone width.

## 6. Risks

- This is the biggest change to the To-Do module so far: it replaces a table that several features read. The migration check and the
  scratch-copy runs above are the main safety net, and the real database is backed up first.
- Counts and the "All tasks" total will go up, because sub-tasks become rows. That is intended, but the numbers you are used to will
  change.
- A task tree can get long. The first version lists sub-tasks flat under their parent (no collapsing tree in the list).

## 7. Out of scope

Dragging to reorder or re-parent, converting a task into a sub-task and back, repeating sub-tasks on their own, per-item sharing,
and a separate board view.

## 8. Decisions (taken)

1. **Ticket ids:** per-list prefix. Each list has an editable prefix (default: its first three letters, `TSK` for tasks with no list).
   Numbers count up per prefix, are never reused, and a task keeps its id if moved to another list.
2. **Steps:** full, the same as a sub-task, and shown as list rows.
3. **Build:** go ahead.

## 9. As built (differences from the plan)

- Prefix counters live in a small `TicketCounter` table keyed by prefix, so two lists that share a prefix still never clash.
- The `/todos?task=PER-15` deep link and search by ticket id were added afterwards (sidebar search box, `GET /tasks?q=`,
  `GET /tasks/key/:key`, copy-link button in the panel). Ticket ids are shown on rows and in the panel and breadcrumb.
- The sub-task and step routes (`/tasks/:taskId/subtasks`) remain as thin wrappers over `POST/PUT/DELETE /tasks` with `parentId`.
- The panel loads the selected item with `GET /tasks/:id` (a sub-task or step is not always a row of the current view), and a delete
  of a sub-task or step returns to its parent.
- Verified: migration rehearsed on copies, then applied to the real database (no drift); 51 API checks; browser run on a copy of the real
  data (create task, sub-task, step, breadcrumb back up, rows with parent path in All Tasks, ticking a step writes one `STEP` worklog
  entry, list prefix chip) with no console errors.
