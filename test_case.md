# Manual test cases

Short steps to check each feature by hand. Each section matches one commit, newest last.
Before you start: run `npm run dev` from the repo root (restart it if it was already running), open http://localhost:5173
and hard-refresh (Ctrl+Shift+R). Use throwaway data. Automated checks: `cd backend && npm test` (all should pass).

Format: **Steps**, then **Expect**.

---

## A. Automated unit tests (backend)
1. `cd backend` then `npm test`.
2. Expect: every test passes, `fail 0` (repeat-date rules, Streaks engine, IBS engine).

---

## B. To-Do: ask before completing a parent (commit 2606ab5)
1. `/todos`: add task `test-parent`, open it, add sub-task `test-sub`, open that, add step `test-step`. Add a second sub-task.
2. Tick `test-parent` in the list. Expect a dialog "3 items under it ... still open". Click **Cancel**: nothing changes, the panel does not open.
3. Tick it again, **Only this one**. Expect the parent done, sub-tasks still open. Untick it (no question asked).
4. Tick it, **Complete all**. Expect everything done. `/worklog` shows one row per item (4).
5. Tick a sub-task (in the panel) that has an open step. Expect "1 item under it (steps) is still open".
6. Tick a task with nothing under it. Expect it to complete at once, no dialog.

## C. Worklog: filtered export, source link, home card (commit bf1a903)
1. `/worklog`, open Import/Export. With no filter on: no tick box.
2. Close it, type in the search box (or pick a priority/account), open Import/Export again. Expect the tick box "Only the entries matching my current filters".
3. Export Excel with it ticked: only the shown rows. Untick and export: everything.
4. A row made by completing a task has an open-link icon. Click it: opens that task in To-Do. Manual rows have no icon.
5. Home page `/`: the Task Worklog card is in full colour, no "Coming Soon", and opens `/worklog`.

## D. To-Do: drag to reorder (commit 5b12e45)
1. `/todos` > All Tasks (3+ open tasks). Drag the bottom task onto the top one: blue line, task moves to the top.
2. Drag the top task onto the last one: it moves to the bottom. Refresh: the order stays.
3. Sort icon > Title (A-Z): rows cannot be dragged. Back to Manual order: your order returns.
4. Planned view (grouped by date): not draggable. Search results: not draggable.

## E. To-Do: select several tasks (commit abf8ee8)
1. `/todos` > All Tasks, add `bulk-a`, `bulk-b`, `bulk-c`.
2. Click the checklist icon in the header: action bar "0 selected", buttons greyed out.
3. Click the three rows: "3 selected", the task panel stays closed.
4. **Star / unstar**: all three starred (see Important), select mode closes.
5. Select `bulk-a`, `bulk-b`, **Complete**: both done, two new Worklog rows.
6. Select `bulk-c`, **Add to My Day**: it shows in My Day.
7. Select `bulk-c`, **Delete**: dialog says "Delete 1 selected item". Cancel keeps it; confirm removes it.

## F. IBS: Today page rolls over at midnight, invalid custom range warning
1. Open `/ibs` shortly before midnight and leave it open (or leave the tab open overnight).
2. Expect: after midnight the header changes to the new day by itself, no refresh. Switching back to a tab that slept through midnight also updates.
3. `/ibs/trends` > **Custom**: set From later than To (for example From 11 Mar, To 1 Mar).
4. Expect: a yellow warning "That range is not valid ... Showing today only." and the numbers show today only. Fix the dates and the warning goes.

## G. Smoke test and CI check (commit follows ed1bc26)
1. `cd backend` then `npm run smoke`.
2. Expect: it starts a server on a temporary database, 10 checks pass (lists, repeating task spawn/reopen, parent + children, error codes, search, reorder, import/export, worklog export, list delete), then cleans up. Your real database is not touched.
3. Push to GitHub, open the repo's **Actions** tab. Expect a "CI" run with green steps for type-check, unit tests and smoke test. The two "Audit" steps may show warnings (known, listed in plan.md); they do not fail the run.
4. Note: re-importing a file whose tasks have no list goes into a list called "Imported Tasks" (created on first import); importing the same file again skips every task. This is the existing behaviour, now covered by the smoke test.

## H. Worklog: entries per day, week and month
1. `/worklog`: add rows dated Mon 4 Jan, Mon 4 Jan, Sun 10 Jan, Mon 11 Jan and 3 Feb of any year (use the date cell), each with project `ROLL-x`.
2. Type `ROLL-` in the search box and open **Summary**. A new row "Over time" shows Day / Week / Month buttons (Week is selected).
3. Week: "Week of 4 Jan: 3" (Sunday 10 Jan belongs to the week that starts Monday 4 Jan), "Week of 11 Jan: 1", "Week of 1 Feb: 1".
4. Month: "Jan <year>: 4", "Feb <year>: 1". Day: "Mon 4 Jan: 2", "Sun 10 Jan: 1".
5. Change the search or a filter: the numbers follow what is shown. (Counts of entries, not hours: the worklog has no time field.)

## I. Finance: select and delete several transactions, "View all" link
1. `/expenses` (Dashboard): the "Recent Transactions" box has a **View all** button. Click it: opens `/expenses/transactions`.
2. Add three throwaway transactions with descriptions `bulk-one`, `bulk-two`, `bulk-three`. Search `bulk-` on the Transactions page.
3. Click **Select**: a tick box appears on every row and a bar shows "0 selected" with **Select this page**, **Delete selected**, **Cancel**.
4. Tick two rows: "2 selected". Click **Delete selected**: the dialog says "Delete 2 transactions (₹... in total)". **Cancel** keeps everything.
5. Tick two rows, change a filter (for example click **Expense**): the ticks reset to "0 selected" (a selection belongs to what is on screen). Same when you change page.
6. Tick two, **Delete selected**, confirm: they are gone, the totals at the top update, and select mode closes. The third remains.
7. With a search that matches nothing while in select mode, the **Stop selecting** button still works.

## J. Finance search treats % and _ literally
1. `/expenses/transactions`: add two throwaway transactions with descriptions `sale 50% off` and `snake_case`.
2. Search `%`: only the `50% off` one (not everything). Search `50%`: the same one. Search `_`: only `snake_case`. Search `SNAKE_` (capitals): finds `snake_case`.
3. Normal searches (for example a category name or an amount) behave as before.

## K. To-Do keyboard shortcuts
Click an empty part of the page first so no text box has focus. A **keyboard icon** in the list header (or the `?` key) lists them.
1. `j`: opens the first task in the list (the panel appears). `j` again: the next task. `k`: back up.
2. `Esc`: closes the task panel.
3. `n`: the cursor jumps into the "Add a task" box. Type letters such as `jjk`: they are just typed, nothing else happens.
4. Click away, press `/`: the cursor jumps into the search box.
5. `?`: a "Keyboard shortcuts" dialog opens. While it is open, `n`, `j`, `k` do nothing. `Esc` closes it.
6. Turn on select mode (checklist icon): `j`/`k` do nothing there. Shortcuts also never fire with Ctrl/Alt held, or while the Rename/Delete dialogs are open.

## L. To-Do: show sub-tasks under their task (collapsible tree)
1. `/todos` > All Tasks. Add a task `tree-parent`, open it, add sub-tasks `tree-sub1` and `tree-sub2`; open `tree-sub1`, add a step `tree-step`. Add another plain task `tree-other`.
2. Default (flat list): every item is its own row, sub-tasks show a path like `tree-parent › tree-sub1`. No chevrons.
3. Click the **tree icon** (Nest sub-tasks) in the list header. Expect: `tree-sub1` and `tree-sub2` are indented under `tree-parent`, `tree-step` further under `tree-sub1`, the path labels are gone, and `tree-parent` and `tree-sub1` have a chevron.
4. Click the chevron on `tree-parent`: its sub-tasks and step disappear (the others stay). Click again: they return. Collapsing `tree-sub1` hides only `tree-step`.
5. Refresh the page: nested mode is remembered. Click the tree icon again: back to the flat list.
6. Complete `tree-step` (tick it): it stays under `tree-sub1`, struck through (it does not jump to "Completed").
7. In nested mode, add `tree-sub2` to My Day and open **My Day**: it appears on its own with its path label (its parent is not in that view).
8. Type in the search box: results are flat (the tree icon is hidden while searching). Dragging to reorder is off in nested mode, and `j`/`k` follow the on-screen order.

## M. Streaks: full backup and restore
1. `/streaks/settings`, section "Import / Export". Click **Download full backup**: a file `streaks-backup-<date>.json` is saved.
2. Change something so you can see the restore work: for example set Weekly goal to a different number and save, tick a day on `/streaks`, add a LeetCode problem.
3. Click **Restore from backup**, choose the file you downloaded. A dialog says "Replace ALL Streaks data ... with the contents of <file>". Click **Cancel**: nothing changes.
4. Choose the file again, click **Replace everything**. Expect a green message "Restored N days (... habit entries), N habits and N LeetCode problems. Your previous data was saved first ...".
5. Check: the weekly goal, the day you ticked and the LeetCode problem are back to how they were at the backup. Streak numbers match what you had then.
6. The "before restore" copy of what you had just before step 4 is in the `backups` folder next to your database (`streaks-before-restore-<time>.json`); it can be restored the same way.
7. Choose any other JSON file (for example the other-app habits export) and confirm: it is refused with "That is not a Streaks backup file ..." and nothing changes.

## N. IBS: Excel / CSV export for a date range
1. `/ibs/settings`, section "Import / Export", row **Spreadsheet export**. Leave From and To empty and click **Excel**: a file `ibs-log.xlsx` downloads.
2. Open it. Expect three sheets: **Days** (one row per day that has anything logged, with Status, Fever, Vomiting, Medication, Bloating, Peak pain, number of Movements and Meals, the computed **Gut score** and **Gut band**, Notes), **Movements** (Date, Time, Bristol type and name, Urgency, Pain, Blood, Mucus, Notes) and **Meals** (Date, Time, Meal, Description, Tags).
3. Set From and To to a short range (for example one week) and click **Excel** again: only rows inside the range. Click **CSV (days)**: a single table with the Days columns for that range.
4. Set From later than To: a warning "From must be on or before To" shows and both buttons are disabled.
5. The existing **Export to JSON** button still gives the complete backup (it ignores the dates).

## O. IBS: Doctor visit report (printable)
1. Open the IBS sidebar: there is a new entry **Doctor report** (`/ibs/report`). Have a few days logged in the last 30 days, ideally one with blood or pain 7+/10, one with fever and one with medication ticked.
2. The page opens on **30 days**. Expect an "IBS summary" sheet with the date range, then Overview (days with a log, movements, % in the healthy range, average Bristol type, longest gap, average gut score, how the days were marked), a Bristol type table, Warning signs, Medication/fever/vomiting, Hardest days, Possible food or drink links (only if any), and a Day by day table.
3. Warning signs lists each flagged day with what it was (for example "Blood, Severe pain (blood, pain 8/10)") and that day's note. Medication/fever/vomiting list the dates. Compare a few numbers with the Calendar and Trends pages: they match.
4. Click **14 days** / **90 days**: the report recalculates. Click **Custom**, set From after To: a warning shows and no report is drawn. Set a valid range: it returns.
5. Click **Print / save as PDF**. In the print preview the sidebar, top bar and the range buttons are gone and only the report sheet remains (choose "Save as PDF" to hand it to a doctor). Cancel the preview.
6. The report only shows what you logged; the footer line states it is self-tracked information, not a diagnosis. It records medication as yes/no only, and says so.

## P. Streaks: Trends page (heatmap and weekly charts)
1. Open **Daily Streaks > Trends** (`/streaks/trends`). It opens on **16 weeks**.
2. Heatmap: one column per week (Monday to Sunday, newest on the right), one square per day. Green = Productive Day, teal = Well spent, blue = Plan C ok, orange = Not yet, empty outline = not logged. Today has a blue outline; days after today are not drawn. Hover a square: a tooltip shows the date and the result.
3. Compare 3 or 4 squares with the **Tracker** page for the same dates: the result matches.
4. The text above the heatmap says how many days were logged and what percentage were good days (productive, well spent or Plan C ok).
5. "Productive days per week": stacked bars (Productive, Plan C ok, Not yet) with a dashed line at your weekly goal. Compare a week's bar with the same week on the **Weekly** page: the numbers match. Weeks you did not log are empty.
6. "Average completion per week": a line of the Avg column from the Weekly page.
7. Click **8 weeks** and **26 weeks**: the heatmap and the charts change length. Before you have logged anything in the period, "Nothing logged in this period yet" shows instead.

## Q. Run the app without dev tools (production mode)
1. Stop `npm run dev` if it is running. In the repo root run `npm run build` (compiles the backend and builds the frontend; it takes under a minute).
2. Run `npm start`. The console says `Server running on http://127.0.0.1:4000` and `Serving the built app from ...\frontend\dist`.
3. Open `http://localhost:4000/` in the browser: the app opens with your real data (the same database as dev).
4. Go to **To-Do**, then press the browser's reload: the page reloads normally (it does not show "Cannot GET /todos"). Do the same on `/ibs/report` and `/streaks/trends`.
5. `http://localhost:4000/api/health` shows `{"status":"ok"}`; `http://localhost:4000/api/v1/nope` shows an error and not the app.
6. Stop it with Ctrl+C. `npm run dev` still works as before (port 5173).

## R. Streaks: LeetCode search, filters and pattern stats
1. Open **Daily Streaks > LeetCode**. Log (or have) a few problems with different patterns, difficulties and notes. Spell one pattern two ways (for example `Hash map` and `hash map`).
2. Under the phase gates there is a **By pattern** table: per pattern the problem count, Easy/Medium/Hard counts, solo rate, average minutes and last date. Most practised first, "No pattern" last. The two spellings are one row. A pattern with 3+ problems and under 50% solo shows its solo rate in red.
3. Above the log: a search box (matches problem, pattern and notes), a Difficulty filter, a Pattern filter, a "Redo pending" switch. Try each: the log shows only matching rows and a line "N of M shown" appears with a **Clear filters** link.
4. Click a row in the By pattern table: the log filters to that pattern (row highlighted). Click it again: the filter clears.
5. "Redo pending" shows only problems not solved solo whose redo is not ticked. Tick a redo box: it drops out of that view.
6. Filters that match nothing show "No problems match these filters" with a Clear filters button. The totals cards and gates at the top do not change with filters.

## S. Streaks: drag to reorder habits, clearer habit errors
1. `/streaks/settings`, the habit list. The up/down arrows are gone; each row has a grip icon on the left and can be dragged.
2. Drag the last habit onto the first: it becomes the first. Drag the first habit onto the third: it lands after the third (moving down puts it after the one you drop on, moving up puts it before).
3. Reload the page, then open **Today** and **Tracker**: the new order is kept everywhere.
4. Drop a habit on itself or outside the list: nothing changes. Archived (switched off) habits can be moved too.
5. Add a habit with the name of an existing one (**Add habit**): it is refused with `A habit named "<name>" already exists`. Edit a habit and rename it to another habit's name: the same message.

## T. IBS: errors are clear (automatic check)
This one is covered by `cd backend && npm run smoke` (test "ibs: bad dates, unknown ids and duplicate names ..."): impossible dates such as `2026-13-45` and `2026-02-30` are refused (400), unknown movement/meal/tag/habit ids give 404, and a duplicate tag or habit name gives 409. By hand: in IBS Settings add a trigger tag whose name already exists; a message says so and nothing is duplicated.

## U. Finance: Excel export follows your filters
1. `/expenses/transactions`. With no filter the button next to Select reads **Export all**. Click it: `transactions-export.xlsx` downloads with every transaction.
2. Type a search word (or pick an account, a category, a date range, an amount range). The button changes to **Export matches**. Click it: the file contains exactly the matching transactions, all pages of them (not only the page on screen). Compare the row count with the "N results" total shown on the page.
3. Pick two accounts in the account filter and a date range, export: only those accounts and dates.
4. Dashboard (`/expenses`): pick one account in the account filter, then **Export**: the file for the shown month has only that account's rows (before, the account filter was ignored).
5. The file layout is unchanged (Date, Category, Remark, Amount out, CCY, Amount in, CCY, Wallet) and it can still be imported back.

## V. Finance: budget alerts on the Dashboard
1. Have at least one budget (`/expenses/budgets`). Make one go over its limit (spend more than its amount in the current week, month or year) and another reach 80% to 99%.
2. Open the Dashboard (`/expenses`). Above the period filter there is a red bar "Over budget this period: <category> (130%)" with a **Budgets** button, and an orange bar "Close to the limit: <category> (85%)". Budgets under 80% are not listed.
3. Pick an account in the account filter: the percentages follow that account (the same as on the Budgets page).
4. When no budget is at 80% or more, no bar is shown at all. The alerts always describe the current period, whatever month the dashboard is browsing.

## W. Automatic checks (no manual steps)
Run these any time; they need no browser:
1. `cd backend && npm test` should end with `pass 96`, `fail 0` (recurrence rules, Streaks scoring, IBS scoring, LeetCode pattern stats, month and year ranges).
2. `cd backend && npm run smoke` should end with `pass 17`, `fail 0` (starts the server on a throw-away database and walks To-Do, Worklog, Finance, Streaks, IBS and production-mode serving).
3. `cd backend && npx tsc --noEmit` and `cd frontend && npx tsc --noEmit` print nothing.
4. The same four run on GitHub for every push (Actions tab, workflow "CI").

## X. To-Do: PDF import retired
1. `/todos`, open the import/export dialog. The file picker accepts only Excel, JSON and CSV, and the text says "Supports Excel (.xlsx), JSON, CSV".
2. Choose a `.pdf` anyway (rename one if needed): the import is refused with "PDF import has been removed...". Nothing is imported.
3. Excel, CSV and JSON import and export work as before (re-import your own export: everything is skipped as already present).

## Y. Streaks: Plan C counts for the weekly goal; an all-N/A day is neutral
1. Weekly goal 5 (Settings). In one week make 3 Productive days and 2 days on Plan C that meet the Plan C share (Today page: switch the day to Plan C, tick enough Anchor habits). The **This week** card on Today shows 5 / 5 in green, and the Weekly page shows the week as "Met". Before, it showed 3 / 5.
2. The "weekly goal streak" number on Today and the Weekly page agrees with the overall streak: a week made of good days of any kind (productive, well spent, Plan C ok) counts.
3. Pick a past day and mark every habit **N/A** (tap until each shows not applicable), without ticking anything and without "Day well spent". The day has no result ("Not logged") and the streak chain shows it as grey "Not applicable". The overall streak neither grows nor resets across that day.
4. Mark the same day "Day well spent": it becomes a Well spent day (counts as good).
5. A day with one habit done and the rest N/A still scores normally.

## Z. Streaks: phases removed
**Before you test, apply the migration to your real database** (it drops an unused table and two unused columns):
1. Stop `npm run dev`. Copy `C:\Users\sridhar.vetrivel\OneDrive\productivity-app-data\dev.db` somewhere safe (for example next to it as `dev-before-phases.db`).
2. In `backend`: `npx prisma migrate deploy`, then `npx prisma generate`. Start `npm run dev` again.
3. Check: **Streaks** pages (Today, Tracker, Weekly, Trends, LeetCode, Settings, a habit page) all open and show your habits, streaks and history unchanged (21 habits; counts the same as before). No page mentions "phase" (the LeetCode gates are now just "Gates").
4. Settings > Import / Export: **Export to Excel**: the Tracker sheet has no Phase column and Settings has no phase table. Import that file back (with "Also import the start date...") and nothing changes. Importing your original `sridhar_habit_tracker.xlsx` still works (its phase columns are ignored).
5. Restore an older full backup (made before today): it restores fine.
If anything looks wrong, close the app and copy your backup file back over `dev.db`.

## AA. IBS: trigger insights show how reliable they are
1. Open **IBS > Trends** with a range of a few weeks. In the trigger insights, a tag needs at least **6 days** with it and 6 days without it before it gets a verdict; below that it says "Not enough data".
2. A tag with a verdict but fewer than **10 days** on either side carries a "Low confidence" chip. With 10 or more on both sides there is no chip.
3. When more than one tag was tested, a note says how many tags were tested at once, so a single "possible link" can be a coincidence.
4. Open **IBS > Doctor report** for the same range: linked tags with few days read "..., low confidence".

## AB. Finance: transfers and account balances
**Before you test, apply the migration to your real database** (it only adds two columns): stop `npm run dev`, copy `dev.db` somewhere safe, then in `backend` run `npx prisma migrate deploy` and `npx prisma generate` (if you did section Z already, this applies only the new one). Start `npm run dev` again.
1. **Finance > Categories & Accounts > Accounts**: each account shows a "Balance". Edit an account and set an **Opening balance** (for example 1000): its balance changes by that amount.
2. **Transactions** page, the round **+** button: the dialog has a third switch, **Transfer**. Pick it: the fields become Amount, Date, **From account**, **To account**, Description. There is no category.
3. Press "Add Transfer" with nothing filled in: the form tells you what is missing. Choose the same account twice: it will not let you (the To list leaves out the From account).
4. Add a transfer of 250 from account A to account B. In the list it shows a grey "Transfer" tag, "A → B" and the amount with no plus or minus sign. A's balance went down by 250 and B's up by 250.
5. Look at the **Dashboard** (month and week views), **Analytics** and **Calendar**: total expense and total income did not change, and "Transfer" is not in any category chart.
6. On the Transactions page, the **Transfer** filter button shows only transfers. Filtering by account B also shows the transfer (it belongs to both accounts).
7. Edit the transfer (pencil): change the amount, it saves and the balances follow. The Expense and Income switches are disabled when editing a transfer.
8. Try to delete account B: it is refused, because a transfer uses it. Delete the transfer (bin): both balances go back.
9. **Export to Excel**: the file does not contain the transfer (it has no column for a second account).
10. Your old transactions, budgets and totals look exactly as before.

## AC. IBS: medication log
**Before you test, apply the migration to your real database** (it only adds a table): stop `npm run dev`, back up `dev.db`, then in `backend` run `npx prisma migrate deploy` and `npx prisma generate`, and start `npm run dev` again.
1. **IBS > Today**: below Meals there is a **Medication** card. Press **Log medication**, leave the name empty and press Add: it asks for the name.
2. Type a name (for example "Buscopan"), dose "10 mg", and Add. It appears in the list with the dose and time. The **Took medication** switch above turns on and is locked ("see the log below").
3. Log it again: when you pick "Buscopan" from the suggestions, the dose "10 mg" is filled in for you.
4. Edit a dose (pencil) and delete one (bin, with a confirmation). Delete them all: the switch unlocks and goes back to what you had set by hand (an old yes/no mark is kept).
5. **IBS > Calendar**, open a day with doses: the side panel lists them under "Medication", and the day shows "Took medication".
6. **IBS > Doctor report**: "Medication, fever and vomiting" has a table of medicines with the number of doses and the doses used.
7. **Settings > Export**: the Excel file has a **Medication** sheet, and the Days sheet's Medication column lists "Name dose". Export JSON, then import it again: it reports 0 medication doses added and the day's doses are not doubled.
8. Days where you only used the old yes/no switch still show "Took medication" and in the report's table say no names were logged.

## AD. Finance: currency setting
**Before you test, apply the migration to your real database** (it only adds a table): stop `npm run dev`, back up `dev.db`, then in `backend` run `npx prisma migrate deploy` and `npx prisma generate`, and start `npm run dev` again.
1. **Finance > Categories & Accounts**: at the top is a **Currency** box showing INR (₹). Nothing looks different yet: all amounts still show ₹.
2. Change it to **USD ($)**. Open Dashboard, Transactions, Calendar, Analytics, Budgets and Categories & Accounts (account balances): every amount, chart axis and tooltip now shows $ and no ₹ is left. The numbers themselves did not change (nothing is converted).
3. Transactions page: the "Min" and "Max" amount boxes use the new symbol. Searching "$12" (or "₹12") finds amount 12.
4. Choose **JPY**: amounts show ¥ without decimals. Choose **EUR** or **GBP**: they show € or £ with two decimals.
5. Export to Excel: the CCY columns hold the chosen code (for example USD).
6. Reload the page: the choice is kept. Set it back to INR when done.

## AE. Dependency upgrades (zod 4, react-router 7, vite 7)
Nothing should look different. After `npm install` in both `backend` and `frontend` (the lock files changed) and restarting `npm run dev`:
1. Click through every page of every module from the side menu and the Home page: all open, and the browser back and forward buttons work.
2. Open a deep link directly, for example `/todos?task=PER-15` and `/ibs?date=2026-12-20`, and reload the page: it opens the right place.
3. Finance: add a transaction with the form empty: it shows the same red messages as before ("Amount must be greater than 0", "Category is required").
4. Send a bad request by hand, for example `http://localhost:4000/api/v1/transactions/search?page=0`: you get a 400 "Validation Error", not a crash.
5. `npm run build` then `npm start` in the project folder still serves the app on port 4000.

## AF. Spreadsheet library replaced (xlsx 0.20)
After `npm install` in `backend` (it downloads SheetJS from cdn.sheetjs.com, so it needs internet):
1. `cd backend && npm audit` says "found 0 vulnerabilities".
2. Habit tracker: Streaks > Settings > import your `Sridhar_Habit_Tracker.xlsx`: the same habits and history as before. Export to Excel and import that file again: nothing changes.
3. Finance: import your Money Tracker Excel (a second import adds nothing, "already exist"), and export to Excel: it opens in Excel with the same columns as before.
4. To-Do, Worklog and IBS: export to Excel and CSV and open the files; import the Excel and CSV files back into To-Do and Worklog: no duplicates, dates intact.

## AG. Dates stored as plain days (Finance, To-Do, Worklog)
**Before you test, apply the migration to your real database. It rewrites four tables (transactions, budgets, tasks, worklog)**: stop `npm run dev`, copy `dev.db` somewhere safe (for example `dev-before-dates.db`), then in `backend` run `npx prisma migrate deploy` and `npx prisma generate`, and start `npm run dev` again. If anything looks wrong, close the app and copy the backup back over `dev.db`.
1. **Finance > Dashboard / Analytics**: pick each month you have data for. Totals (expense, income, net) are exactly what you saw before the migration. Do a quick check on a month you remember.
2. **Transactions**: the newest and oldest transactions show the same dates as before, and the month and year pickers still list the same months. Filter by a date range whose last day has a transaction: it is included.
3. **Calendar**: a transaction on the last day of a month appears on that day, not on the next month.
4. Add a transaction with the date input, edit its date, and reload: the date stays.
5. **Budgets**: each budget shows the same period and spent amount as before.
6. **To-Do**: tasks keep their due dates (compare a few with the screen before). **Planned** shows the same tasks. Add a task to **My Day**: it shows there today. A task you added to My Day on an earlier day does not (as before).
7. Complete a repeating task: the next one is due on the right day and a Worklog row for today appears.
8. **Worklog**: all rows keep their dates; add a row, change its date, filter a date range, and export: the Date column holds `YYYY-MM-DD`.
9. Export to Excel and import it again (Finance, To-Do, Worklog): nothing is duplicated and dates are unchanged.

## AH. Streaks: ticks show instantly
No migration, frontend only. To see the effect plainly, open the browser dev tools (F12) > Network > set throttling to "Slow 3G" (or stop `npm run dev`'s backend after the page has loaded for step 4).
1. **Streaks > Today**: tap a habit. It turns to the green tick at once, before the request finishes. The "Today" counts, the streak and the chip catch up a moment later.
2. Tap the same habit twice quickly: it goes done, then N/A (it used to send "done" twice when the first save had not come back).
3. **Streaks > Tracker**: click a cell in the monthly grid: same, it changes at once.
4. Stop the backend, then tap a habit: it flips, then goes back to its old state when the save fails, and the red "Could not save" message appears. Start the backend again and reload: your data is as it was.
5. Reload after a few ticks: everything you ticked is still there (it was really saved).

## AI. IBS import: merge with a preview
No migration. Make a small file `merge.json` (Notepad is fine), using a date you already logged, for example 2026-12-20, where you set a status but no bloating:
`{"days":[{"date":"2026-12-20","status":"SICK","bloating":6}],"movements":[],"meals":[]}`
1. **IBS > Settings > Backup**: Choose JSON file > `merge.json` > **Preview import**. A dialog says what would happen and "Nothing has been saved yet": 0 new days, "fill in empty fields on 1 existing days", and a blue note listing "status: yours ..., file SICK" if your day already had a different status.
2. Press **Cancel**, then open that day in IBS > Calendar: nothing changed.
3. Preview again and press **Import**: the green message says it filled in empty fields on 1 existing day. The day now shows bloating 6, and your own status is still there.
4. Preview the same file again: "leave 1 existing days as they are", no fill-ins.
5. Export to JSON, then preview that same export: nothing new is added, every entry is "already have", and no values differ.

## AJ. Repeating transactions
**Before you test, apply the migration to your real database.** It adds one table and one column (no existing row is rewritten, but back up first anyway): stop `npm run dev`, copy `dev.db` to `dev-before-recurring.db`, then in `backend` run `npx prisma migrate deploy` and `npx prisma generate`, and start `npm run dev` again.
1. **Finance > Repeating** (new item in the side menu): "No repeating transactions yet".
2. Press the **+** button. Choose Expense, amount 100, description "Test rent", any category and account, repeat every 1 month, **First date: the 28th of three months ago**. A blue note says every month since then is added when you save. Save.
3. The card shows "Test rent", "Every month", status Active and a "Next:" date on the 28th of next month.
4. **Finance > Transactions**, search "Test rent": four transactions, one per month, each dated on the 28th, each with a small repeat icon. The month totals on the Dashboard include them.
5. Edit one of those four (change the amount): it saves like any transaction and the rule does not change.
6. Back on **Repeating**: turn the switch off: status Paused. Turn it on again: Active.
7. Edit the rule (pencil): change the amount to 150 and save. The four old transactions keep 100; the next one written will be 150.
8. Add a **Transfer** rule (From one account, To another, weekly, first date today): one transfer is written today; **Categories & Accounts** shows the two balances moved, and the Dashboard income and expense totals did not change.
9. Add a monthly rule with first date the 31st of a month with 31 days and an end date a few months later: the dates go 31st, 28th or 30th, then back to the 31st, and the card says "Ended" after the end date.
10. Try to delete an account or category that a rule uses: refused with a message naming the repeating transactions.
11. Delete the "Test rent" rule: the card goes, the four transactions stay (no repeat icon any more). Delete them from the Transactions page (select, delete) to clean up.
12. Close the app for a few days (or leave a rule whose next date is a few days ago) and open Finance: the missed ones appear on the days they were due.

## AK. Workbook: lists, import of your Excel, dashboard, achievements, To-Do link
**Before you test, apply the migration to your real database.** It rebuilds the small `WorklogEntry` table (so a row may have no date), adds Status and Achievement, adds the lists table and four columns on tasks. Your old green row colours become achievements. Stop `npm run dev`, copy `dev.db` to `dev-before-workbook.db`, then in `backend` run `npx prisma migrate deploy` and `npx prisma generate`, and start `npm run dev` again.
1. **Task Worklog** now has four menu items: Workbook, Dashboard, Achievements, Lists. Open **Lists**: Nature of Work and Status already hold the workbook's choices; Accounts is empty.
2. **Workbook > Import / Export > Import**: choose `tmp/My_WorkBook.xlsx` and press **Preview**. A green box says "Would import 358 entries, 42 achievements, 11 without a date" and how many accounts and projects the lists get. Nothing is saved yet. Press **Import**: same numbers, "Imported ...". Import the file again: "0 entries ... already in the Workbook".
3. **Workbook**: your sheet's rows are there with Status, Month and Week columns. The 42 rows that were green in Excel are green here, with a filled trophy. Press the **Achievements** chip: only those. Click a trophy: the row loses its green; click again: it is back.
4. Click a Nature cell: a dropdown with the list; pick one and it saves. Click an Account cell, type a brand-new name and press Enter: it saves and the name is now in **Lists**. In the Project cell only the projects of that row's account are offered. Click a Tools cell: type a skill and Enter makes a chip.
5. Clear a row's date (open the date, clear it, click away): it shows "No date". The **Incomplete (n)** chip lists rows still missing nature, account, project or status; the small warning icon at the end of the row says which.
6. **Lists**: add a nature ("Research"); adding "research" again is refused. Open an account: add a project to it. Rename an account (pencil): the Workbook rows and To-Do tasks that used it show the new name. Remove an item: it leaves the dropdown, rows that used it keep their text.
7. **Search** (box at the top of every page): on Dashboard type two words from a task and a project (for example `tableau powerbi`). A list of hits appears; click one: the Workbook opens filtered by those words, scrolled to that row (it flashes yellow). On the Workbook page itself the box filters the grid.
8. **Dashboard**: coloured cards (entries, projects, accounts, active days, achievements, need details), entries by month, nature donut, accounts, status, weekdays, a year heatmap, top projects, tools, recent achievements and latest entries. Pick a Month or an Account in the top right: the cards and charts follow (the month chart ignores the month pick). Click an account bar to filter by it.
9. **Achievements**: the 42 as green cards grouped by month; the account chips filter; the trophy on a card removes it from the list.
10. **To-Do link, details asked on completion:** add a task "Link test" with no workbook details and tick it. A **Log to Workbook** window opens: pick Nature, Account, Project (only that account's projects), type a tool, set Status (default Completed), tick "Mark as an achievement", **Complete & log**. In **Workbook** the new row has all of it (green, because of the achievement) and the trophy.
11. Open a task (click it): the side panel has **Workbook details** (Nature, Account, Project, Tools). Fill the first three, then tick the task: no window, the row is logged with them.
12. Open a task, fill the details, add a sub-task and tick the sub-task: no window; its Workbook row has the task's nature, account, project and tools.
13. Tick another task and press **Skip details**: it completes and the Workbook row shows the warning icon (and counts under **Incomplete**). Tick one more and tick "Don't ask again" in the window: later ticks do not ask. **Lists > When a task is completed** turns it back on.
14. A repeating task with details filled: complete it; the next occurrence already has the same details in its panel.
15. **Export** (Workbook > Import / Export > Export > Excel): the file has a "Workbook" sheet (with Status, Month, Week, Achievement) and a "Lists" sheet; importing it into the app again adds nothing.

## AL. Workbook: "...read more" on long text

1. Open **Workbook**. A cell (Task, Remarks, Attachments) with more than 10 words shows its first 10 words followed by a purple **...read more**. Cells with 10 words or fewer show no link.
2. Click **...read more**: that cell shows its full text and a **Show less** link appears under it. Click it: back to 10 words. Only that cell changes.
3. Click the text itself (not the link): the cell opens for editing with the full text, as before.

## AM. To-Do export and import keep the Workbook details

1. In **To-Do**, open a task, fill **Workbook details** (Nature, Account, Project, Tools) and add a sub-task.
2. Use the list's export (Excel). The file has the columns Nature of Work, Account, Project / Work and Tools filled for that task. Export JSON too: the task has `wlNature`, `wlAccount`, `wlProject`, `wlTools`.
3. Import either file into a new list (give it a new name). Open the imported task: the Workbook details are there.
4. Type a brand-new account in the file before importing: after the import it is on the **Lists** page.

## AN. To-Do: bulk Complete asks for the Workbook details once

1. In **To-Do**, add three tasks. Give the third one Workbook details (Nature, Account, Project) in its side panel.
2. Press the select icon, pick all three, press **Complete**. One **Log to Workbook** window opens ("Completing 3 tasks"). It has no Remarks or achievement box.
3. Fill Nature, Account and Project, press **Complete 3 & log**. All three are done. In **Workbook**, the first two rows have your answers; the third keeps its own nature.
4. Select tasks that all have their details and press Complete: no window, they just complete.
5. Select two tasks without details, press Complete, then **Skip details**: both complete, and their Workbook rows show the warning icon.
6. With "Don't ask again" on (Lists page), bulk Complete never asks.

## AO. My Day time slots and e-mail reminders

Set up e-mail once: in `backend/.env` add `GMAIL_USER`, `GMAIL_APP_PASSWORD` (a Gmail app password, see `backend/.env.example`) and `MAIL_TO`, then restart the backend. Run `cd backend && npx prisma migrate deploy` first (the migration only adds columns).

1. In **To-Do**, open a task that is in **My Day**. Under "Added to My Day" there are **From** and **To** time boxes. Set From 14:00 and To 14:30: the row shows a clock with `14:00-14:30`.
2. Set a To earlier than From: a red message says the end must be after the start, nothing is saved. **Clear time** removes the slot.
3. Open **My Day**: tasks with a time are listed first, earliest first; the rest follow.
4. Under the time boxes the note says where the e-mail goes. Press **Send test e-mail**: a mail "ProductivityApp test" arrives.
5. Give a task a From time 5 minutes from now. Within a minute you get "Coming up: ..." (10 minutes before the start; `REMINDER_MINUTES` changes it).
6. Give another task a slot that ends in 1 or 2 minutes and do not tick it. After the end you get "Not done: ...". Tick a task before its end: no mail. Each mail comes once.
7. Remove a task from My Day: its time is cleared. Mails only go while the backend is running; a slot from yesterday never sends anything.

## AP. Tools list, and adding choices from the To-Do page

1. Open **Worklog > Lists**: next to Nature of Work and Status there is a **Tools / Technology / Skills** card. Tools you already used in the Workbook are listed with a count.
2. Type a new tool (say `Alteryx`) in its box and press Enter: it is added. Typing the same name again is refused.
3. Pencil on a tool renames it: Workbook rows and To-Do tasks that used the old name show the new one. The bin removes it from the dropdown only; rows keep their text.
4. Open **To-Do**, pick a task, scroll to **Workbook details**. In **Tools / Technology / Skills** type a new tool and press Enter. Go to Worklog > Lists: it is there at once.
5. The same works for **Nature of Work**, **Account** and **Project / Work** (a project goes under the chosen account). The line under the fields says so and links to the Lists page.
6. Tick a task off with the "Log to Workbook" dialog: new text typed into its dropdowns joins the lists the same way.

## AQ. Add a timed task to your calendar (phone alert while the laptop is off)

1. In **To-Do > My Day**, open a task and give it a From time (and a To time). Under the time boxes two buttons appear: **Add to Google Calendar** and **Download .ics**.
2. Click **Add to Google Calendar**: Google Calendar opens in a new tab with the title, today's date and the times filled in. Press Save there. With no To time the event is 30 minutes long.
3. Click **Download .ics**: a file named after the task downloads. Open it (double-click, or import it in Google/Outlook/Apple Calendar): the event has a 10 minute alert before the start.
4. Check your phone: the Google Calendar app shows the event and alerts you at the calendar's default time (the .ics file asks for 10 minutes).
5. Change the time on the task: the buttons use the new time. The calendar event is not updated by itself (delete the old one and add again). Clearing the time hides the buttons.

## AR. LeetCode in To-Do fills the Streaks module

1. In **To-Do** create a task `LeetCode #1 : Two Sum` (any number and name). In its Workbook details put Tools `DSA, Array`.
2. Tick it off (accept or skip the Log to Workbook dialog).
3. Open **Streaks > LeetCode**: a row `#1 Two Sum` is there for today with a link, pattern `Array`, difficulty Easy (a word easy/medium/hard in the title or note changes it) and "solved solo". Edit the difficulty or minutes there if the guess is wrong.
4. Open **Streaks > Today**: the LeetCode habit is ticked for the day (a day you ticked yourself, or marked N/A, is left as it was).
5. Reopen the task and tick it again: nothing is added twice.
6. A task like `Leetcode DSA (Learn or Solve)` (no problem number) only ticks the habit. A task that does not mention LeetCode changes nothing in Streaks.

## AS. Streaks: Food group

1. Open **Streaks > Today**: habits are in four groups: Anchor, **Food** (Breakfast, Lunch, Dinner, Fruits/Dry fruits), Body, Brain. The summary card has a Food line (needed 3).
2. Tick 3 Food habits, half of the Anchor habits, 2 Body and 1 Brain: the day shows Productive. Untick one Food habit: it falls back to "Not yet" and the hint says "1 more Food".
3. Streaks > Settings: **Food habits needed** is next to Body and Brain; the sentence under the fields lists all four checks. Changing it recalculates every past day.
4. In Settings, a habit's group can be set to Food (new habits too).

## AT. Streaks Excel import never clears a blank tick
1. On Streaks > Today, tick a habit (say LeetCode) for a day, e.g. today.
2. Import a tracker Excel that contains that same day with the LeetCode cell blank (other habits filled).
3. After import, the LeetCode tick is still there; the habits the file did fill are updated to the file's values.
4. Problems already in the LeetCode log stay; only rows with a new date + problem are added.

## AU. Delete icon on every To-Do row
1. Open **/todos**: each row now has a small bin icon next to the star (it turns red on hover).
2. Click it: a "Delete" confirmation asks first and names the task (and how many items sit under it). Cancel keeps the task and does not open the side panel.
3. Confirm: the task disappears with its sub-tasks and steps. Works for sub-task and step rows too.
4. With a task open in the side panel, delete that same task from its row: the panel closes.
