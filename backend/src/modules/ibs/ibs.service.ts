import dayjs from 'dayjs';
import prisma from '../../shared/db/prisma';
import {
  DayFields,
  MovementFields,
  SickReason,
  Status,
  addDays,
  AutoMeal,
  autoHabitDone,
  bristolStats,
  dateRange,
  dayBristolValue,
  dayRedFlags,
  disagrees,
  HabitAuto,
  gutScore,
  isNonIbsDay,
  RED_FLAG_MIN_DAYS,
  RED_FLAG_WINDOW_DAYS,
  statusCounts,
  statusStreak,
  toDayNumber,
  trendNote,
  triggerInsights,
} from './ibs.engine';
import { BRISTOL_NOTE, BRISTOL_TYPES, bristolBand } from './ibs.bristol';
import {
  CreateHabitInput,
  CreateMealInput,
  CreateMedicationInput,
  UpdateMedicationInput,
  CreateMovementInput,
  CreateTriggerInput,
  SaveDayInput,
  UpdateHabitInput,
  UpdateMealInput,
  UpdateMovementInput,
  UpdateTriggerInput,
} from './ibs.types';
import { HttpError } from '../../shared/utils/httpError';

const MAX_RANGE_DAYS = 400;
export const todayString = () => dayjs().format('YYYY-MM-DD');

// ─── Defaults ───────────────────────────────────────────────

const DEFAULT_TRIGGERS: { name: string; category: string }[] = [
  { name: 'Dairy', category: 'FOOD' },
  { name: 'Gluten', category: 'FOOD' },
  { name: 'Onion and garlic', category: 'FOOD' },
  { name: 'Spicy food', category: 'FOOD' },
  { name: 'Outside food', category: 'FOOD' },
  { name: 'Fast food', category: 'FOOD' },
  { name: 'Oily food', category: 'FOOD' },
  { name: 'Fatty or fried food', category: 'FOOD' },
  { name: 'Sweeteners', category: 'FOOD' },
  { name: 'Large meal', category: 'OTHER' },
  { name: 'Late meal', category: 'OTHER' },
  { name: 'Caffeine', category: 'DRINK' },
  { name: 'Alcohol', category: 'DRINK' },
  { name: 'Beans and lentils', category: 'FOOD' },
  { name: 'Maida or refined wheat', category: 'FOOD' },
  { name: 'Raw salad', category: 'FOOD' },
  { name: 'Carbonated drinks', category: 'DRINK' },
  { name: 'Skipped meal', category: 'OTHER' },
  { name: 'Poor sleep', category: 'OTHER' },
  { name: 'High stress', category: 'OTHER' },
  { name: 'Travel or routine change', category: 'OTHER' },
];

// Daily food habits: each one is a thing to do (ticked = done), so more ticks is better.
export const DEFAULT_HABITS: { name: string; auto?: HabitAuto }[] = [
  { name: 'Home-cooked food only' },
  { name: 'Ate meals on time' },
  { name: 'Did not skip a meal', auto: 'ALL_MEALS' },
  { name: 'Light, early dinner', auto: 'EARLY_DINNER' },
  { name: 'No spicy or oily food', auto: 'NO_SPICY_OILY' },
  { name: 'No outside or fast food', auto: 'NO_OUTSIDE_FOOD' },
  { name: 'Drank enough water' },
  { name: 'Ate slowly, no screens' },
  { name: 'Walked after a meal' },
];

let defaultsReady = false;

// Creates the starter trigger tags and food habits the first time the module is used (not by `prisma db seed`).
export async function ensureDefaults() {
  if (defaultsReady) return;
  if ((await prisma.ibsTrigger.count()) === 0) {
    await prisma.ibsTrigger.createMany({ data: DEFAULT_TRIGGERS });
  }
  if ((await prisma.ibsHabit.count()) === 0) {
    await prisma.ibsHabit.createMany({ data: DEFAULT_HABITS.map((h, i) => ({ name: h.name, auto: h.auto ?? null, sortOrder: i })) });
  }
  defaultsReady = true;
}

// ─── Reference ──────────────────────────────────────────────

export function getReference() {
  return { bristol: BRISTOL_TYPES, note: BRISTOL_NOTE };
}

// ─── Loading and assembling a day ───────────────────────────

type MealRow = Awaited<ReturnType<typeof loadMeals>>[number];

async function loadMeals(from: string, to: string) {
  return prisma.ibsMeal.findMany({
    where: { date: { gte: from, lte: to } },
    include: { triggers: { include: { trigger: true } } },
  });
}

const byTime = <T extends { time: string | null }>(a: T, b: T) =>
  (a.time ?? '99:99').localeCompare(b.time ?? '99:99');

const asStatus = (v: string | null) => (v as Status | null) ?? null;
const asReason = (v: string | null) => (v as SickReason | null) ?? null;

type MedicationRow = Awaited<ReturnType<typeof prisma.ibsMedication.findMany>>[number];

function medicationView(m: MedicationRow) {
  return { id: m.id, date: m.date, time: m.time, name: m.name, dose: m.dose, notes: m.notes };
}

function dayFields(date: string, row?: { status: string | null; sickReason: string | null; fever: boolean; vomiting: boolean; tookMedication: boolean; bloating: number | null; painMax: number | null } | null, medicationCount = 0): DayFields {
  return {
    date,
    status: asStatus(row?.status ?? null),
    sickReason: asReason(row?.sickReason ?? null),
    fever: row?.fever ?? false,
    vomiting: row?.vomiting ?? false,
    // The yes/no switch, or any dose in the medication log
    tookMedication: (row?.tookMedication ?? false) || medicationCount > 0,
    bloating: row?.bloating ?? null,
    painMax: row?.painMax ?? null,
  };
}

interface MovementRow extends MovementFields {
  id: number;
  notes: string | null;
}

function mealView(m: MealRow) {
  return {
    id: m.id,
    date: m.date,
    time: m.time,
    kind: m.kind,
    description: m.description,
    triggers: m.triggers.map((t) => ({ id: t.trigger.id, name: t.trigger.name, category: t.trigger.category })),
  };
}

interface HabitRow {
  id: number;
  name: string;
  archived: boolean;
  sortOrder: number;
  auto: string | null;
}

const toAutoMeal = (m: MealRow): AutoMeal => ({ kind: m.kind, time: m.time, tags: m.triggers.map((t) => t.trigger.name) });

interface HabitState {
  done: boolean;
  autoValue: boolean | null; // what the rule says for an automatic habit, otherwise null
  overridden: boolean; // an automatic habit the user changed by hand for this day
}

// How each habit stands on a date. A manual habit is done when it has a tick row. An automatic habit follows its
// meal rule unless the user changed it by hand that day (a row, with done = true or false, then wins).
function habitStates(habits: HabitRow[], rows: { habitId: number; done: boolean }[], meals: AutoMeal[]) {
  const byHabit = new Map(rows.map((r) => [r.habitId, r.done]));
  const states = new Map<number, HabitState>();
  for (const h of habits) {
    const row = byHabit.get(h.id);
    if (h.auto) {
      const autoValue = autoHabitDone(h.auto as HabitAuto, meals);
      states.set(h.id, { done: row ?? autoValue, autoValue, overridden: row !== undefined });
    } else {
      states.set(h.id, { done: row === true, autoValue: null, overridden: false });
    }
  }
  return states;
}

// The checklist for one day: every active habit, plus an archived one only if it was ticked that day.
function habitView(habits: HabitRow[], states: Map<number, HabitState>) {
  return habits
    .filter((h) => !h.archived || states.get(h.id)?.done)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((h) => {
      const st = states.get(h.id) as HabitState;
      return { id: h.id, name: h.name, archived: h.archived, auto: (h.auto as HabitAuto | null) ?? null, done: st.done, autoValue: st.autoValue, overridden: st.overridden };
    });
}

function assembleDay(
  date: string,
  row: Awaited<ReturnType<typeof prisma.ibsDay.findUnique>>,
  movements: MovementRow[],
  meals: MealRow[],
  habits: HabitRow[],
  states: Map<number, HabitState>,
  medications: MedicationRow[]
) {
  const fields = dayFields(date, row, medications.length);
  const gut = gutScore(fields, movements);
  const habitList = habitView(habits, states);
  return {
    ...fields,
    habits: habitList,
    habitsDone: habitList.filter((h) => h.done).length,
    habitsTotal: habitList.length,
    notes: row?.notes ?? null,
    movements: [...movements].sort(byTime),
    meals: meals.map(mealView).sort(byTime),
    medications: medications.map(medicationView).sort(byTime),
    // True when the switch itself is on (the log alone also makes tookMedication true)
    medicationSwitch: row?.tookMedication ?? false,
    gut,
    // Both the manual mark and the computed score are shown; this only says whether they disagree.
    disagrees: disagrees(fields.status, fields.sickReason, gut.band),
    redFlags: dayRedFlags(fields, movements),
    excludedFromInsights: isNonIbsDay(fields.sickReason),
    hasData: !!row || movements.length > 0 || meals.length > 0 || medications.length > 0 || Array.from(states.values()).some((st) => st.done),
  };
}

function checkRange(from: string, to: string) {
  if (toDayNumber(to) < toDayNumber(from)) throw HttpError.badRequest('"to" must not be before "from"');
  if (toDayNumber(to) - toDayNumber(from) + 1 > MAX_RANGE_DAYS) throw HttpError.badRequest(`Date range is limited to ${MAX_RANGE_DAYS} days`);
}

export async function getDays(from: string, to: string) {
  checkRange(from, to);
  await ensureDefaults();
  const [dayRows, movements, meals, habits, checks, medications] = await Promise.all([
    prisma.ibsDay.findMany({ where: { date: { gte: from, lte: to } } }),
    prisma.ibsMovement.findMany({ where: { date: { gte: from, lte: to } } }),
    loadMeals(from, to),
    prisma.ibsHabit.findMany(),
    prisma.ibsHabitCheck.findMany({ where: { date: { gte: from, lte: to } } }),
    prisma.ibsMedication.findMany({ where: { date: { gte: from, lte: to } } }),
  ]);
  const statesOn = (date: string, dayMeals: MealRow[]) =>
    habitStates(habits, checks.filter((c) => c.date === date), dayMeals.map(toAutoMeal));
  const dates = new Set<string>([
    ...dayRows.map((d) => d.date),
    ...movements.map((m) => m.date),
    ...meals.map((m) => m.date),
    ...checks.map((c) => c.date),
    ...medications.map((m) => m.date),
  ]);
  return Array.from(dates)
    .sort()
    .map((date) =>
      assembleDay(
        date,
        dayRows.find((d) => d.date === date) ?? null,
        movements.filter((m) => m.date === date),
        meals.filter((m) => m.date === date),
        habits,
        statesOn(date, meals.filter((m) => m.date === date)),
        medications.filter((m) => m.date === date)
      )
    );
}

// Always returns a day, with empty defaults when nothing has been logged yet.
export async function getDay(date: string) {
  await ensureDefaults();
  const [row, movements, meals, habits, checks, medications] = await Promise.all([
    prisma.ibsDay.findUnique({ where: { date } }),
    prisma.ibsMovement.findMany({ where: { date } }),
    loadMeals(date, date),
    prisma.ibsHabit.findMany(),
    prisma.ibsHabitCheck.findMany({ where: { date } }),
    prisma.ibsMedication.findMany({ where: { date } }),
  ]);
  return assembleDay(date, row, movements, meals, habits, habitStates(habits, checks, meals.map(toAutoMeal)), medications);
}

// ─── Manual daily marks ─────────────────────────────────────

export async function saveDay(date: string, data: SaveDayInput) {
  const update: Record<string, unknown> = {};
  if (data.status !== undefined) {
    update.status = data.status;
    // A reason only makes sense for a flare or a sick day.
    if (data.status !== 'FLARE' && data.status !== 'SICK') update.sickReason = null;
  }
  if (data.sickReason !== undefined && (update.sickReason === undefined)) update.sickReason = data.sickReason;
  if (data.fever !== undefined) update.fever = data.fever;
  if (data.vomiting !== undefined) update.vomiting = data.vomiting;
  if (data.tookMedication !== undefined) update.tookMedication = data.tookMedication;
  if (data.bloating !== undefined) update.bloating = data.bloating;
  if (data.painMax !== undefined) update.painMax = data.painMax;
  if (data.notes !== undefined) update.notes = data.notes;

  // A reason sent on its own is only kept while the saved status is a flare or sick day.
  if (update.sickReason && data.status === undefined) {
    const existing = await prisma.ibsDay.findUnique({ where: { date } });
    if (existing?.status !== 'FLARE' && existing?.status !== 'SICK') update.sickReason = null;
  }

  await prisma.ibsDay.upsert({ where: { date }, update, create: { date, ...update } });
  return getDay(date);
}

// ─── Movements ──────────────────────────────────────────────

export async function createMovement(data: CreateMovementInput) {
  return prisma.ibsMovement.create({
    data: {
      date: data.date,
      time: data.time ?? null,
      bristol: data.bristol,
      urgency: data.urgency ?? 0,
      pain: data.pain ?? null,
      blood: data.blood ?? false,
      mucus: data.mucus ?? false,
      notes: data.notes ?? null,
    },
  });
}

export async function updateMovement(id: number, data: UpdateMovementInput) {
  const update: Record<string, unknown> = {};
  if (data.date !== undefined) update.date = data.date;
  if (data.time !== undefined) update.time = data.time;
  if (data.bristol !== undefined) update.bristol = data.bristol;
  if (data.urgency !== undefined) update.urgency = data.urgency;
  if (data.pain !== undefined) update.pain = data.pain;
  if (data.blood !== undefined) update.blood = data.blood;
  if (data.mucus !== undefined) update.mucus = data.mucus;
  if (data.notes !== undefined) update.notes = data.notes;
  return prisma.ibsMovement.update({ where: { id }, data: update });
}

export async function deleteMovement(id: number) {
  return prisma.ibsMovement.delete({ where: { id } });
}

// ─── Meals ──────────────────────────────────────────────────

const mealInclude = { triggers: { include: { trigger: true } } };

export async function createMeal(data: CreateMealInput) {
  const meal = await prisma.ibsMeal.create({
    data: {
      date: data.date,
      time: data.time ?? null,
      kind: data.kind,
      description: data.description ?? '',
      triggers: { create: (data.triggerIds ?? []).map((triggerId) => ({ triggerId })) },
    },
    include: mealInclude,
  });
  return mealView(meal);
}

export async function updateMeal(id: number, data: UpdateMealInput) {
  const update: Record<string, unknown> = {};
  if (data.date !== undefined) update.date = data.date;
  if (data.time !== undefined) update.time = data.time;
  if (data.kind !== undefined) update.kind = data.kind;
  if (data.description !== undefined) update.description = data.description;
  if (data.triggerIds !== undefined) {
    update.triggers = { deleteMany: {}, create: data.triggerIds.map((triggerId) => ({ triggerId })) };
  }
  const meal = await prisma.ibsMeal.update({ where: { id }, data: update, include: mealInclude });
  return mealView(meal);
}

export async function deleteMeal(id: number) {
  return prisma.ibsMeal.delete({ where: { id } });
}

// ─── Medication ─────────────────────────────────────────────

export async function createMedication(data: CreateMedicationInput) {
  const row = await prisma.ibsMedication.create({
    data: { date: data.date, time: data.time ?? null, name: data.name, dose: data.dose || null, notes: data.notes || null },
  });
  return medicationView(row);
}

export async function updateMedication(id: number, data: UpdateMedicationInput) {
  const update: Record<string, unknown> = {};
  if (data.date !== undefined) update.date = data.date;
  if (data.time !== undefined) update.time = data.time;
  if (data.name !== undefined) update.name = data.name;
  if (data.dose !== undefined) update.dose = data.dose || null;
  if (data.notes !== undefined) update.notes = data.notes || null;
  return medicationView(await prisma.ibsMedication.update({ where: { id }, data: update }));
}

export async function deleteMedication(id: number) {
  return prisma.ibsMedication.delete({ where: { id } });
}

// Medicines already logged, most used first, each with the dose it was last taken at (for one-tap re-entry)
export async function medicationNames() {
  const rows = await prisma.ibsMedication.findMany({ orderBy: [{ date: 'desc' }, { id: 'desc' }] });
  const byName = new Map<string, { name: string; lastDose: string | null; count: number }>();
  for (const r of rows) {
    const key = r.name.toLowerCase();
    const e = byName.get(key);
    if (e) e.count++;
    else byName.set(key, { name: r.name, lastDose: r.dose, count: 1 });
  }
  return Array.from(byName.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// ─── Triggers ───────────────────────────────────────────────

export async function listTriggers() {
  await ensureDefaults();
  const rows = await prisma.ibsTrigger.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { meals: true } } },
  });
  return rows.map((t) => ({ id: t.id, name: t.name, category: t.category, archived: t.archived, mealCount: t._count.meals }));
}

async function assertUniqueTrigger(name: string, exceptId?: number) {
  const all = await prisma.ibsTrigger.findMany({ select: { id: true, name: true } });
  if (all.some((t) => t.id !== exceptId && t.name.toLowerCase() === name.toLowerCase())) {
    throw HttpError.conflict('A trigger with that name already exists');
  }
}

export async function createTrigger(data: CreateTriggerInput) {
  await ensureDefaults();
  await assertUniqueTrigger(data.name);
  return prisma.ibsTrigger.create({ data: { name: data.name, category: data.category ?? 'FOOD' } });
}

export async function updateTrigger(id: number, data: UpdateTriggerInput) {
  const update: Record<string, unknown> = {};
  if (data.name !== undefined) {
    await assertUniqueTrigger(data.name, id);
    update.name = data.name;
  }
  if (data.category !== undefined) update.category = data.category;
  if (data.archived !== undefined) update.archived = data.archived;
  return prisma.ibsTrigger.update({ where: { id }, data: update });
}

// Deleting a tag removes it from the meals that used it; the meals themselves stay.
export async function deleteTrigger(id: number) {
  return prisma.ibsTrigger.delete({ where: { id } });
}

// ─── Food habits ────────────────────────────────────────────

// Ticks or clears one habit on one day. For a manual habit a row means done and no row means not done. An automatic
// habit starts from its meal rule; changing it to something else stores an override, and changing it back to what the
// rule says removes the override again.
export async function setHabitCheck(date: string, habitId: number, done: boolean) {
  const habit = await prisma.ibsHabit.findUnique({ where: { id: habitId } });
  if (!habit) throw HttpError.notFound('Habit not found');
  const key = { date_habitId: { date, habitId } };
  if (habit.auto) {
    const meals = await loadMeals(date, date);
    const ruleSays = autoHabitDone(habit.auto as HabitAuto, meals.map(toAutoMeal));
    if (done === ruleSays) await prisma.ibsHabitCheck.deleteMany({ where: { date, habitId } });
    else await prisma.ibsHabitCheck.upsert({ where: key, update: { done }, create: { date, habitId, done } });
  } else if (done) {
    await prisma.ibsHabitCheck.upsert({ where: key, update: { done: true }, create: { date, habitId, done: true } });
  } else {
    await prisma.ibsHabitCheck.deleteMany({ where: { date, habitId } });
  }
  return getDay(date);
}

// Habits with how often each was ticked over the last 7 and 30 days (today included).
export async function listHabits() {
  await ensureDefaults();
  const today = todayString();
  const from30 = addDays(today, -29);
  const from7 = addDays(today, -6);
  const [habits, checks, totals, meals] = await Promise.all([
    prisma.ibsHabit.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.ibsHabitCheck.findMany({ where: { date: { gte: from30, lte: today } } }),
    prisma.ibsHabitCheck.groupBy({ by: ['habitId'], where: { done: true }, _count: { _all: true } }),
    prisma.ibsMeal.findMany({ where: { date: { gte: from30, lte: today } }, include: { triggers: { include: { trigger: true } } } }),
  ]);
  // The days of the last 30 on which a habit counts as done (an automatic one: its rule, unless changed by hand that day)
  const doneDays = (h: (typeof habits)[number]) => {
    if (!h.auto) return checks.filter((c) => c.habitId === h.id && c.done).map((c) => c.date);
    return dateRange(from30, today).filter((d) => {
      const row = checks.find((c) => c.habitId === h.id && c.date === d);
      return row ? row.done : autoHabitDone(h.auto as HabitAuto, meals.filter((m) => m.date === d).map(toAutoMeal));
    });
  };
  return habits.map((h) => {
    const days = doneDays(h);
    return {
      id: h.id,
      name: h.name,
      archived: h.archived,
      sortOrder: h.sortOrder,
      auto: (h.auto as HabitAuto | null) ?? null,
      last7: days.filter((d) => d >= from7).length,
      last30: days.length,
      total: totals.find((t) => t.habitId === h.id)?._count._all ?? 0,
    };
  });
}

async function assertUniqueHabit(name: string, exceptId?: number) {
  const all = await prisma.ibsHabit.findMany({ select: { id: true, name: true } });
  if (all.some((h) => h.id !== exceptId && h.name.toLowerCase() === name.toLowerCase())) {
    throw HttpError.conflict('A habit with that name already exists');
  }
}

export async function createHabit(data: CreateHabitInput) {
  await ensureDefaults();
  await assertUniqueHabit(data.name);
  const last = await prisma.ibsHabit.aggregate({ _max: { sortOrder: true } });
  return prisma.ibsHabit.create({ data: { name: data.name, auto: data.auto ?? null, sortOrder: (last._max.sortOrder ?? -1) + 1 } });
}

export async function updateHabit(id: number, data: UpdateHabitInput) {
  const update: Record<string, unknown> = {};
  if (data.name !== undefined) {
    await assertUniqueHabit(data.name, id);
    update.name = data.name;
  }
  if (data.archived !== undefined) update.archived = data.archived;
  if (data.sortOrder !== undefined) update.sortOrder = data.sortOrder;
  if (data.auto !== undefined) update.auto = data.auto;
  return prisma.ibsHabit.update({ where: { id }, data: update });
}

// Deleting a habit also deletes its ticks; archive it instead to keep the history.
export async function deleteHabit(id: number) {
  return prisma.ibsHabit.delete({ where: { id } });
}

// ─── Summary (status streak, monthly counts, red-flag hint) ─

export async function getSummary(from: string, to: string) {
  checkRange(from, to);
  const today = todayString();
  const allDays = await prisma.ibsDay.findMany({ select: { date: true, status: true, sickReason: true } });
  const marks = new Map<string, Status | null>(allDays.map((d) => [d.date, asStatus(d.status)]));

  // Red flags over the last 14 days (today included).
  const winFrom = addDays(today, -(RED_FLAG_WINDOW_DAYS - 1));
  const [winDays, winMoves] = await Promise.all([
    prisma.ibsDay.findMany({ where: { date: { gte: winFrom, lte: today } } }),
    prisma.ibsMovement.findMany({ where: { date: { gte: winFrom, lte: today } } }),
  ]);
  let flaggedDays = 0;
  for (const date of dateRange(winFrom, today)) {
    const flags = dayRedFlags(
      dayFields(date, winDays.find((d) => d.date === date)),
      winMoves.filter((m) => m.date === date)
    );
    if (flags.length) flaggedDays++;
  }

  return {
    streak: statusStreak(marks, today),
    counts: statusCounts(
      allDays.map((d) => ({ date: d.date, status: asStatus(d.status), sickReason: asReason(d.sickReason) })),
      from,
      to
    ),
    redFlag: { flaggedDays, windowDays: RED_FLAG_WINDOW_DAYS, show: flaggedDays >= RED_FLAG_MIN_DAYS },
  };
}

// ─── Bristol monitoring ─────────────────────────────────────

export async function getBristol(from: string, to: string, heat: 'worst' | 'avg' = 'worst') {
  checkRange(from, to);
  const today = todayString();
  const length = toDayNumber(to) - toDayNumber(from) + 1;
  const prevFrom = addDays(from, -length);
  const prevTo = addDays(from, -1);

  const [movements, dayRows, prevMovements] = await Promise.all([
    prisma.ibsMovement.findMany({ where: { date: { gte: from, lte: to } } }),
    prisma.ibsDay.findMany({ where: { date: { gte: from, lte: to } }, select: { date: true } }),
    prisma.ibsMovement.findMany({ where: { date: { gte: prevFrom, lte: prevTo } }, select: { bristol: true } }),
  ]);

  const loggedDates = new Set<string>([...movements.map((m) => m.date), ...dayRows.map((d) => d.date)]);
  const stats = bristolStats(movements, loggedDates.size, today, loggedDates);

  const typesByDate = new Map<string, number[]>();
  for (const m of movements) typesByDate.set(m.date, [...(typesByDate.get(m.date) ?? []), m.bristol]);
  const heatmap = Array.from(typesByDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, types]) => ({ date, value: dayBristolValue(types, heat), count: types.length }));

  return {
    from,
    to,
    days: length,
    heat,
    points: movements
      .map((m) => ({ id: m.id, date: m.date, time: m.time, bristol: m.bristol, band: bristolBand(m.bristol) }))
      .sort((a, b) => (a.date + (a.time ?? '12:00')).localeCompare(b.date + (b.time ?? '12:00'))),
    heatmap,
    stats,
    trend: trendNote(
      movements.map((m) => m.bristol),
      prevMovements.map((m) => m.bristol),
      length
    ),
  };
}

// ─── Trigger insights ───────────────────────────────────────

export async function getInsights(from: string, to: string) {
  checkRange(from, to);
  const next = addDays(to, 1); // a meal on the last day can show up the day after
  const [dayRows, movements, meals] = await Promise.all([
    prisma.ibsDay.findMany({ where: { date: { gte: from, lte: next } } }),
    prisma.ibsMovement.findMany({ where: { date: { gte: from, lte: next } } }),
    loadMeals(from, to),
  ]);
  return triggerInsights(
    dayRows.map((d) => dayFields(d.date, d)),
    movements,
    meals.map((m) => ({ date: m.date, triggers: m.triggers.map((t) => t.trigger.name) })),
    from,
    to
  );
}
