# IBS Tracker: plan

Status: **built** on branch `feature/ibs-tracker` (uncommitted when this note was written). The sections below are the plan it
was built from; the assumptions in section 6 were built as written, and one rule was tightened while testing: see section 4.

This plan has three parts:

1. **Base design.** The module that Addendum A and B extend. It was not in the repo, so it is *inferred from the
   addendum* and the repo's existing conventions. Items that are my guess, not your requirement, are listed in
   "Assumptions and open questions" at the end. Please correct them before the build starts.
2. **Addendum A: daily status (good or sick).** Your requirements, with the rules spelled out.
3. **Addendum B: Bristol scale.** Your requirements, with the rules spelled out.

> **Tracking, not medical advice.** The module records and summarises what you log. It never diagnoses. The note is
> shown on the Today and Trends pages.

---

## 1. Base design

### 1.1 What it is
A personal gut-health log: what you ate, each bowel movement (Bristol type, pain, urgency, blood or mucus), how the
day felt overall, and views that show patterns over time. Single user, local first, same as the rest of
ProductivityApp.

### 1.2 Repo conventions it follows (from CLAUDE.md)
- Backend `backend/src/modules/ibs/`: `routes -> controller -> service -> prisma`, Zod in `ibs.types.ts`,
  `asyncHandler`, responses `{ success, data?, error? }`, partial updates with `if (x !== undefined)` guards.
- Frontend `frontend/src/modules/ibs/` with `types/ store/ hooks/ components/ pages/`, one RTK Query slice
  (`ibsApi`) registered as reducer *and* middleware, tags `['IbsDay', 'IbsMovement', 'IbsMeal', 'IbsTrigger']`.
- Dates are `"YYYY-MM-DD"` strings and times are `"HH:mm"` strings, never `DateTime`, so a day never shifts with
  timezones (same reason as Streaks).
- **Everything derived is computed on read, never stored** (gut score, bands, streaks, stats, insights). Pure functions
  in `ibs.engine.ts`, like `streaks.engine.ts`, so editing a log entry recalculates all history.
- Route mounting: `/api/v1/ibs/data` (import/export) is mounted *before* `/api/v1/ibs`.
- Nav: add the module to `AppLayout.tsx` (`ready: true`) and `HomePage.tsx`; routes in `App.tsx`.
- Schema change via `prisma migrate dev`. It only **adds tables**, so nothing existing is rewritten. I will still copy
  `dev.db` to `C:\Users\sridhar.vetrivel\backups\productivity-app\` first, as I did for earlier migrations.

### 1.3 Data model (Prisma, additive)

| Model | Fields |
|---|---|
| **IbsDay** (one row per logged day) | `id`, `date` (unique), `status` (nullable: GOOD / OKAY / FLARE / SICK), `sickReason` (nullable: IBS_FLARE / COLD_FEVER / FOOD_POISONING / STOMACH_BUG / OTHER), `fever` (bool), `vomiting` (bool), `tookMedication` (bool), `bloating` (0-10, nullable), `painMax` (0-10, nullable; the day's peak pain when not tied to one movement), `notes` |
| **IbsMovement** (zero or more per day) | `id`, `date`, `time` ("HH:mm", nullable), `bristol` (1-7), `urgency` (0 none, 1 mild, 2 strong, 3 could not wait), `pain` (0-10, nullable), `blood` (bool), `mucus` (bool), `notes` |
| **IbsMeal** | `id`, `date`, `time` (nullable), `kind` (BREAKFAST / LUNCH / DINNER / SNACK / DRINK), `description` (free text), many-to-many to triggers |
| **IbsTrigger** (a tag you can put on a meal) | `id`, `name` (unique), `category` (FOOD / DRINK / OTHER), `archived` |
| **IbsMealTrigger** | join table `mealId`, `triggerId` |

A starter list of triggers is created lazily on first use (`ensureDefaults()`, like Streaks), not by
`prisma db seed`. Examples: dairy, gluten, caffeine, alcohol, spicy food, fatty or fried food, high-FODMAP
(onion and garlic), sweeteners, large meal, late meal. You can add, rename and archive tags.

`status` and `sickReason` are *manual marks*, like `HabitDay.wellSpent` in Streaks. A `IbsDay` row is created when
you mark anything on a day. Movements and meals can exist without a day row.

### 1.4 Pages (route `/ibs`)

| Page | Route | Purpose |
|---|---|---|
| **Today** | `/ibs` | Log for the chosen day (date picker, defaults to today): status selector, movements, symptoms, meals, flags, notes |
| **Calendar** | `/ibs/calendar` | Month grid coloured by manual status, month counts, status streak, day-detail drawer |
| **Trends** | `/ibs/trends` | Bristol monitoring charts and stats, trend note, trigger insights |
| **Settings** | `/ibs/settings` | Manage trigger tags; export and import |

### 1.5 API (`/api/v1/ibs`)

| Method and path | Purpose |
|---|---|
| `GET /reference` | Bristol reference data (section B, the single source of truth) |
| `GET /days?from&to` | Each day with its manual fields, its movements and meals, and the computed gut score |
| `PUT /days/:date` | Set status, sickReason, flags, bloating, painMax, notes (partial update) |
| `POST/PUT/DELETE /movements`, `/movements/:id` | Movement CRUD |
| `POST/PUT/DELETE /meals`, `/meals/:id` | Meal CRUD (with trigger ids) |
| `GET/POST/PUT/DELETE /triggers` | Trigger tag CRUD |
| `GET /summary?from&to` | Status streak, month counts, red-flag hint |
| `GET /bristol?from&to` | Timeline points, distribution, per-day heatmap values, stats cards, trend note |
| `GET /insights?from&to` | Trigger analysis with excluded-day counts |
| `GET /data/export`, `POST /data/import` | JSON and Excel backup with duplicate detection (see 1.7) |

### 1.6 Verification
There are no tests in this project, so verification is:
1. `npx tsc --noEmit` in `backend` and `frontend`.
2. A scratch script against a **copy** of the database that checks the engine on fixed fixtures (gut score,
   bands, streak, exclusions, stats, trend note, insights). The same approach used for the streak engine.
3. **In the browser:** exercise the Bristol picker, a status change (including the reason dropdown for FLARE and
   SICK) and each trend chart. If the browser tooling cannot be used in this environment I will say so rather than
   claim it was verified.

### 1.7 Import and export (assumption)
A JSON export is the backup (everything above) and a matching import. The import uses the repo's count-based duplicate
detection (`backend/src/shared/utils/dedupe.ts`). Movements match on date, time, type and the other fields; meals on
date, time, kind and description. Re-importing the same file adds nothing. Excel export is optional. Say if you
do not want this in the first build.

---

## 2. Addendum A: daily status (good or sick)

### A.1 Fields
- `IbsDay.status`: `GOOD | OKAY | FLARE | SICK`, nullable (null = not marked).
- `IbsDay.sickReason`: `IBS_FLARE | COLD_FEVER | FOOD_POISONING | STOMACH_BUG | OTHER`, nullable. Only meaningful when
  status is FLARE or SICK. It is cleared when the status changes to GOOD, OKAY or null.
- `IbsDay.fever`, `IbsDay.vomiting`, `IbsDay.tookMedication`: booleans.
- It is a **manual mark**, like `HabitDay.wellSpent`.

### A.2 Computed gut score (in `ibs.engine.ts`, never stored)
Inputs: the day's movements and the day's `bloating` and `painMax`. Each component is a "badness" from 0 (fine) to 1:

| Component | Weight | Badness |
|---|---|---|
| Bristol types of the day's movements | 35 | the *worst* movement: type 4 = 0, 3 = 0.1, 5 = 0.35, 2 = 0.45, 6 = 0.7, 1 = 0.8, 7 = 1 |
| Max pain | 25 | the highest of `painMax` and every movement's `pain`, divided by 10 |
| Bloating | 15 | `bloating` divided by 10 |
| Urgency | 10 | the highest movement urgency, divided by 3 |
| Blood flag | 15 | any blood = 1, mucus only = 0.5, neither = 0 |

`score = round(100 x (1 - weighted average of badness))`. A component with no data is left out and the remaining
weights are rescaled. A day with no component at all has no score (null). **A day with no movements is not
treated as a good day.**

Four-level **band**: `GOOD` 80-100, `OKAY` 60-79, `ROUGH` 35-59, `SEVERE` 0-34. These weights and thresholds are
constants at the top of the engine file so they are easy to change.

### A.3 Showing manual status and computed score together
Both are always shown. Neither overrides the other.
- The manual status maps to a level (GOOD 0, OKAY 1, FLARE 2, SICK 3) and the computed band maps to the same four levels
  (GOOD 0, OKAY 1, ROUGH 2, SEVERE 3). They **disagree** when the levels differ.
- A small marker appears on the day when they disagree, with a tooltip: "You marked this Good; the log scores it Rough."
- **No disagreement marker** when `sickReason` is not IBS_FLARE: a cold or food poisoning is not expected to match the
  gut score.

### A.4 Excluding non-IBS days from insights
Trigger and insight analysis **excludes every day whose `sickReason` is set and is not `IBS_FLARE`** (cold or fever,
food poisoning, stomach bug, other), because those are not IBS signals. Days with no reason, and FLARE days with
reason IBS_FLARE, are kept. The Insights view shows how many days were excluded, and why ("4 days excluded: 2 cold or
fever, 1 food poisoning, 1 stomach bug").

### A.5 Today page
- A prominent **four-button status selector**: Good, Okay, Flare, Sick. Colours: green, light green, amber, red.
- Colours are not the only signal: every button also has its own icon and a text label (green and red are hard to
  tell apart for colour-blind users).
- A **reason dropdown** appears only when Flare or Sick is selected. Fever, vomiting and "took medication" are toggles.

### A.6 Calendar and history
- Each day is coloured by its **manual status** (and also shows the status icon or letter). Days with no status are neutral.
- A small marker where the computed score disagrees (A.3).
- **Status streak:** "N good days in a row", counting consecutive `GOOD` days up to today. Today not being marked yet does
  not break it. A past day that is not marked, or is anything other than GOOD, does. It shows current and best.
- **Per month:** count of Flare days and Sick days (with the Sick count split by reason).

---

## 3. Addendum B: Bristol scale

### B.1 Reference data: one shared constant
The seven types live in **one** constant, `backend/src/modules/ibs/ibs.bristol.ts`, which is the single source of truth.
The backend serves it at `GET /api/v1/ibs/reference`. The frontend loads it once through RTK Query (cached for the
session) and adds only presentation (colour, icon) keyed by type number. A `satisfies` check makes the build fail if
any of the 7 types is missing. This keeps the frontend and backend in sync without a shared package. The two
packages cannot import each other's files.

| Type | Short name | Description | Band | Approx. transit | What it means |
|---|---|---|---|---|---|
| 1 | Hard lumps | Separate hard lumps, like nuts | CONSTIPATED | about 100 h | Severe constipation |
| 2 | Lumpy sausage | Sausage-shaped but lumpy | CONSTIPATED | about 72 h | Mild constipation |
| 3 | Cracked sausage | Sausage with cracks on the surface | HEALTHY | about 48 h | Normal |
| 4 | Smooth sausage | Smooth, soft sausage or snake | HEALTHY | about 32 h | Normal, the ideal |
| 5 | Soft blobs | Soft blobs with clear-cut edges | WATCH | about 24 h | Low fibre, or trending loose |
| 6 | Mushy | Fluffy, mushy pieces with ragged edges | LOOSE | about 15 h | Mild diarrhoea |
| 7 | Watery | Watery, no solid pieces | LOOSE | about 10 h | Severe diarrhoea |

**Transit times are approximate averages**, rounded, and vary a lot between people and days. They are shown as
"about X h" with a note. They are for orientation only and are not used in any calculation.

### B.2 Colours (colour-blind safe)
Band colours come from the Okabe-Ito palette, so no band relies on a red-versus-green distinction. They are always paired
with the type number and an icon.

| Band | Types | Colour |
|---|---|---|
| CONSTIPATED | 1, 2 | blue `#0072B2` (type 1), sky blue `#56B4E9` (type 2) |
| HEALTHY | 3, 4 | bluish green `#009E73` |
| WATCH | 5 | orange `#E69F00` |
| LOOSE | 6, 7 | vermillion `#D55E00` (type 6), reddish purple `#CC79A7` (type 7) |

### B.3 Picker
A visual 1-7 selector: one large button per type with a simple SVG glyph (separate lumps, lumpy log, cracked log,
smooth log, soft blobs, mushy pieces, liquid), the number, the band colour, and the description on hover or tap.
It is keyboard accessible. The selected type is shown with a thick outline *and* a check mark, not colour alone.

### B.4 Monitoring views (Trends page)
Range selector: week, month, 3 months, or custom dates. The charts use Recharts, which the app already uses.
1. **Bristol timeline:** a scatter of every movement over time (date and time on x, type 1-7 on y) with the
   **3-4 "healthy" band shaded**. Points use the band colour and a different marker shape per band.
2. **Distribution:** a bar chart of how many movements fell on each type 1-7 in the range, bars in band colour, counts labelled.
3. **Calendar heatmap:** each day coloured by that day's **worst** Bristol type (distance from the 3-4 band), with a
   toggle for **average**. The type number is printed in each cell, so colour is not the only signal.
4. **Stats cards:** percent of movements in the healthy band (3-4), average type, movements per day, longest gap between
   movements, days since the last type 3-4. Each shows the sample size.
5. **Trend note:** a gentle, deterministic sentence ("More loose than the previous 4 weeks") from comparing the range with
   the preceding range of equal length. It compares the share of loose (6-7) and hard (1-2) movements, needs at least
   8 movements in each period, and only reports a change of 15 percentage points or more. Otherwise it says "about
   the same" or "not enough data yet". Sample sizes are always shown ("12 vs 15 movements").

### B.5 Bristol and food
The **day-detail drawer** (opened from Calendar or the heatmap) lists that day's meals with times and trigger tags next to
the day's movements and Bristol types, in time order, so you can eyeball the link. It also shows the day's status, flags,
computed score and notes.

### B.6 Red flags (non-alarmist)
Highlighted in the log and drawer: **blood or mucus, severe pain (7 or more out of 10), fever**. A short hint appears when a
red flag appears on 3 or more of the last 14 days: "These have shown up several times recently. If they keep happening,
consider speaking to a doctor." No diagnosis claims anywhere. The "tracking, not medical advice" note stays visible.

---

## 4. Trigger insights (base design, used by Addendum A.4)
- An **exposure day** is a day with a meal tagged with that trigger. The **outcome** is the worst computed band over that
  day and the next day.
- A **bad outcome** is band `ROUGH` or `SEVERE`.
- For each trigger: the rate of bad outcomes after exposure versus on **clean comparison days**, with the counts of both. A clean
  day has no exposure the day before, that day, or the day after (a day next to an exposure is ambiguous, so it counts on neither side).
- Labels: **"possible link"** when the exposed rate is at least 20 percentage points higher and there are at least 4
  exposure days and 4 comparison days; **"no clear link"** when not; **"not enough data"** under those counts. It shows
  associations, not proof, and the page says so.
- Excluded days (A.4) are removed first. A pair is dropped if either of its days is excluded.

## 5. Build order
1. Migration (new tables) after a `dev.db` backup, then Prisma generate.
2. Bristol reference constant and `GET /reference`.
3. `ibs.engine.ts` with the scratch-script check (A and B logic).
4. CRUD routes (days, movements, meals, triggers), summary, bristol and insights endpoints.
5. Frontend slice, types, Bristol picker, Today page (status selector, movements, meals).
6. Calendar page and day-detail drawer.
7. Trends page (charts, stats, trend note, insights).
8. Import and export, nav, home card, docs (`CLAUDE.md`, `AGENTS.md`, `README.md`).
9. Type-check both packages, and exercise the picker, a status change and the trend charts in the browser.

## 6. Assumptions and open questions (please review)
These are my inferences, not requirements from you:
1. **Data captured:** movements (type, time, urgency 0-3, pain 0-10, blood, mucus), day-level bloating and peak pain, meals as free
   text plus trigger tags. No sleep, stress or water logging in v1.
2. **Gut score weights and band thresholds** (A.2) are my first guess and are easy to change. Is blood counting 15% right?
3. **Fever and vomiting flags** are shown but do **not** by themselves exclude a day from insights. Only a non-IBS
   `sickReason` does. Should they exclude too?
4. **Streak rule:** an unmarked past day breaks the "good days in a row" streak. The alternative is to skip unmarked days.
5. **Insight window** is the exposure day plus the next day, and the 20-point and 4-day thresholds are guesses.
6. **Red-flag hint** shows at 3 or more flagged days in 14, and severe pain means 7 or more out of 10.
7. **Transit times** are rounded illustrative averages and I could not verify exact published figures from here. Treat them
   as approximate and tell me if you want them removed.
8. **Import and export** is included (1.7). Say if you want it left out or deferred.
9. The module is named **IBS Tracker**, route `/ibs`.
10. The addendum asks me to follow the **dataviz skill**. That skill is not available in this session, so the charts
    will follow general good practice instead: colour-blind-safe palette, direct labels, shape and number as well as
    colour, and readable at phone width.

## 7. Addendum C: food habits checklist

Added after the first build. A short daily checklist of food habits, separate from the meal log and its trigger tags.

- **Model:** `IbsHabit` (name, archived, sortOrder) and `IbsHabitCheck` (date + habit; a row means done, no row means not done).
  Additive migration `add_ibs_food_habits`.
- **Defaults** (created lazily, editable): home-cooked food only, ate meals on time, light early dinner, no spicy or oily food,
  no outside or fast food, drank enough water, ate slowly with no screens, walked after a meal.
- **API:** `GET/POST /habits`, `PUT/DELETE /habits/:id`, `PUT /days/:date/habits/:habitId` with `{ done }`. Days carry `habits`,
  `habitsDone` and `habitsTotal`. Archived habits show on a day only if they were ticked that day.
- **UI:** a "Food habits" card on the Today page (progress shown as "5 of 8", not a score), a chip list in the day drawer, and a
  habit manager in Settings (add, rename, reorder, archive, delete, plus "N of the last 7 / 30 days").
- **Backup:** habits and ticks are part of the JSON export and import (idempotent).
- **Automatic habits:** a habit can carry a rule (`IbsHabit.auto`) and then ticks itself from the meal log (computed on read) and
  can still be changed by hand for a day: that stores an override row (`IbsHabitCheck.done`), and changing it back to what the
  rule says removes the override. An "Auto" chip explains the rule; "Edited" marks an overridden day. Rules: all three meals logged; dinner before 8 pm (a dinner with no
  time does not count); no meal tagged Outside food or Fast food; no meal tagged Spicy food, Oily food or Fatty or fried food.
  The two "no ..." rules need at least one logged meal, because a day with nothing logged is unknown, not clean. Tags are matched
  by name, so renaming a tag takes it out of the rule.
- **Not done (open):** the habits do not feed the gut score or the trigger insights. Relating habit days to gut days is a possible
  follow-up once there is enough data.

