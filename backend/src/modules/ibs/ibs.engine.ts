// Pure logic for the IBS tracker. No database access: everything here is derived from the rows the
// service loads, so editing a log entry recalculates all history. Nothing computed here is ever stored.
//
// Tracking, not medical advice: these functions summarise what was logged. They never diagnose.

import { BristolBand, bristolBand } from './ibs.bristol';

// ─── Vocabulary ─────────────────────────────────────────────

export const STATUSES = ['GOOD', 'OKAY', 'FLARE', 'SICK'] as const;
export type Status = (typeof STATUSES)[number];

export const SICK_REASONS = ['IBS_FLARE', 'COLD_FEVER', 'FOOD_POISONING', 'STOMACH_BUG', 'OTHER'] as const;
export type SickReason = (typeof SICK_REASONS)[number];

// The computed band uses the same four levels as the manual status so the two can be compared.
export type GutBand = 'GOOD' | 'OKAY' | 'ROUGH' | 'SEVERE';

// ─── Tunable constants ──────────────────────────────────────

// Weight of each component of the gut score (they are rescaled when a component has no data).
export const GUT_WEIGHTS = { bristol: 35, pain: 25, bloating: 15, urgency: 10, blood: 15 } as const;

// Badness (0 fine .. 1 worst) of the worst movement of the day, by Bristol type.
export const BRISTOL_BADNESS: Record<number, number> = { 1: 0.8, 2: 0.45, 3: 0.1, 4: 0, 5: 0.35, 6: 0.7, 7: 1 };

// Score thresholds for the four bands.
export const GUT_BAND_MIN = { GOOD: 80, OKAY: 60, ROUGH: 35 } as const;

export const SEVERE_PAIN = 7; // 7 or more out of 10 counts as a red flag
export const RED_FLAG_WINDOW_DAYS = 14;
export const RED_FLAG_MIN_DAYS = 3; // red flag on this many of the last 14 days shows the "consider a doctor" hint

export const TREND_MIN_MOVEMENTS = 8; // per period, to say anything about a trend
export const TREND_MIN_CHANGE = 15; // percentage points

export const INSIGHT_MIN_DAYS = 6; // exposure days and comparison days, each (raised from 4: with about 20 tags tested at once, small samples throw up links by chance)
export const INSIGHT_SOLID_DAYS = 10; // both sides at least this many days to call a verdict solid; fewer is low confidence
export const INSIGHT_MIN_GAP = 20; // percentage points

// ─── Date helpers (calendar maths on "YYYY-MM-DD", independent of timezone) ──

export const toDayNumber = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};
export const fromDayNumber = (n: number): string => new Date(n * 86400000).toISOString().slice(0, 10);
export const addDays = (ymd: string, days: number): string => fromDayNumber(toDayNumber(ymd) + days);
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let n = toDayNumber(from); n <= toDayNumber(to); n++) out.push(fromDayNumber(n));
  return out;
}

// ─── Row shapes the engine works with ───────────────────────

export interface DayFields {
  date: string;
  status: Status | null;
  sickReason: SickReason | null;
  fever: boolean;
  vomiting: boolean;
  tookMedication: boolean;
  bloating: number | null;
  painMax: number | null;
}

export interface MovementFields {
  date: string;
  time: string | null;
  bristol: number;
  urgency: number;
  pain: number | null;
  blood: boolean;
  mucus: boolean;
}

// ─── Gut score ──────────────────────────────────────────────

export interface GutScore {
  score: number | null; // 0 (worst) .. 100 (best); null when the day has nothing to score
  band: GutBand | null;
  // The components that had data, each with its badness (0..1) and its weight.
  components: { name: keyof typeof GUT_WEIGHTS; badness: number; weight: number }[];
}

export function bandForScore(score: number): GutBand {
  if (score >= GUT_BAND_MIN.GOOD) return 'GOOD';
  if (score >= GUT_BAND_MIN.OKAY) return 'OKAY';
  if (score >= GUT_BAND_MIN.ROUGH) return 'ROUGH';
  return 'SEVERE';
}

// A day with no movements is not treated as a good day: the Bristol, urgency and blood parts are simply
// left out. A day with no data at all has no score.
export function gutScore(
  day: Pick<DayFields, 'bloating' | 'painMax'> | null,
  movements: Pick<MovementFields, 'bristol' | 'urgency' | 'pain' | 'blood' | 'mucus'>[]
): GutScore {
  const components: GutScore['components'] = [];
  const add = (name: keyof typeof GUT_WEIGHTS, badness: number | undefined) => {
    if (badness === undefined) return;
    components.push({ name, badness: Math.min(1, Math.max(0, badness)), weight: GUT_WEIGHTS[name] });
  };

  add('bristol', movements.length ? Math.max(...movements.map((m) => BRISTOL_BADNESS[m.bristol] ?? 0)) : undefined);

  const pains = [day?.painMax, ...movements.map((m) => m.pain)].filter((p): p is number => typeof p === 'number');
  add('pain', pains.length ? Math.max(...pains) / 10 : undefined);

  add('bloating', typeof day?.bloating === 'number' ? day.bloating / 10 : undefined);
  add('urgency', movements.length ? Math.max(...movements.map((m) => m.urgency)) / 3 : undefined);
  add('blood', movements.length ? (movements.some((m) => m.blood) ? 1 : movements.some((m) => m.mucus) ? 0.5 : 0) : undefined);

  if (components.length === 0) return { score: null, band: null, components };
  const totalWeight = components.reduce((s, c) => s + c.weight, 0);
  const badness = components.reduce((s, c) => s + c.badness * c.weight, 0) / totalWeight;
  const score = Math.round(100 * (1 - badness));
  return { score, band: bandForScore(score), components };
}

// ─── Manual status versus computed band ─────────────────────

const MANUAL_LEVEL: Record<Status, number> = { GOOD: 0, OKAY: 1, FLARE: 2, SICK: 3 };
const COMPUTED_LEVEL: Record<GutBand, number> = { GOOD: 0, OKAY: 1, ROUGH: 2, SEVERE: 3 };
export const gutBandLevel = (band: GutBand) => COMPUTED_LEVEL[band];

// A cold or food poisoning is not an IBS signal, so it is left out of the insights and not expected to
// match the gut score. Days with no reason, or the reason IBS_FLARE, are kept.
export const isNonIbsDay = (sickReason: SickReason | null | undefined) =>
  sickReason != null && sickReason !== 'IBS_FLARE';

// Do the manual mark and the computed band disagree? Both are always shown, neither overrides the other.
export function disagrees(status: Status | null, sickReason: SickReason | null, band: GutBand | null): boolean {
  if (!status || !band) return false;
  if (isNonIbsDay(sickReason)) return false;
  return MANUAL_LEVEL[status] !== COMPUTED_LEVEL[band];
}

// ─── Red flags ──────────────────────────────────────────────

export type RedFlag = 'BLOOD' | 'MUCUS' | 'SEVERE_PAIN' | 'FEVER';

export function dayRedFlags(
  day: Pick<DayFields, 'fever' | 'painMax'> | null,
  movements: Pick<MovementFields, 'pain' | 'blood' | 'mucus'>[]
): RedFlag[] {
  const flags: RedFlag[] = [];
  if (movements.some((m) => m.blood)) flags.push('BLOOD');
  if (movements.some((m) => m.mucus)) flags.push('MUCUS');
  const pains = [day?.painMax, ...movements.map((m) => m.pain)].filter((p): p is number => typeof p === 'number');
  if (pains.length && Math.max(...pains) >= SEVERE_PAIN) flags.push('SEVERE_PAIN');
  if (day?.fever) flags.push('FEVER');
  return flags;
}

// ─── Status streak and monthly counts ───────────────────────

// "N good days in a row": consecutive GOOD days up to today. Today not being marked yet does not break it;
// a past day that is unmarked, or marked anything but GOOD, does.
export function statusStreak(marks: Map<string, Status | null>, today: string) {
  const dates = Array.from(marks.keys()).sort();
  if (dates.length === 0) return { current: 0, best: 0 };
  let run = 0;
  let best = 0;
  for (const date of dateRange(dates[0], today)) {
    const status = marks.get(date) ?? null;
    if (status === 'GOOD') {
      run++;
      best = Math.max(best, run);
    } else if (!(date === today && status === null)) {
      run = 0;
    }
  }
  return { current: run, best };
}

export interface StatusCounts {
  good: number;
  okay: number;
  flare: number;
  sick: number;
  sickByReason: Record<string, number>; // includes FLARE days that have a reason
}

export function statusCounts(days: Pick<DayFields, 'date' | 'status' | 'sickReason'>[], from: string, to: string): StatusCounts {
  const out: StatusCounts = { good: 0, okay: 0, flare: 0, sick: 0, sickByReason: {} };
  for (const d of days) {
    if (d.date < from || d.date > to || !d.status) continue;
    if (d.status === 'GOOD') out.good++;
    if (d.status === 'OKAY') out.okay++;
    if (d.status === 'FLARE') out.flare++;
    if (d.status === 'SICK') out.sick++;
    if ((d.status === 'FLARE' || d.status === 'SICK') && d.sickReason) {
      out.sickByReason[d.sickReason] = (out.sickByReason[d.sickReason] ?? 0) + 1;
    }
  }
  return out;
}

// ─── Bristol monitoring ─────────────────────────────────────

const HEALTHY_TYPES = [3, 4];
const timeToMinutes = (t: string | null) => {
  if (!t) return 12 * 60; // no time logged: assume midday so the gap maths still works (approximate)
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
const stamp = (m: Pick<MovementFields, 'date' | 'time'>) => toDayNumber(m.date) * 1440 + timeToMinutes(m.time);

export interface BristolStats {
  total: number;
  healthyPct: number | null; // share of movements that were type 3 or 4
  avgType: number | null;
  perLoggedDay: number | null; // movements per day that has any log
  longestGapHours: number | null; // approximate when times are missing
  daysSinceHealthy: number | null; // days since the last type 3 or 4 (up to today)
  distribution: number[]; // counts for types 1..7
}

export function bristolStats(
  movements: Pick<MovementFields, 'date' | 'time' | 'bristol'>[],
  loggedDays: number,
  today: string,
  loggedDates?: Set<string>
): BristolStats {
  const distribution = [0, 0, 0, 0, 0, 0, 0];
  for (const m of movements) if (m.bristol >= 1 && m.bristol <= 7) distribution[m.bristol - 1]++;
  const total = movements.length;

  const sorted = [...movements].sort((a, b) => stamp(a) - stamp(b));
  let longestGap: number | null = null;
  for (let i = 1; i < sorted.length; i++) {
    // A day with no log at all may just be a day nobody wrote anything down, not a day without a movement. Only count a gap
    // when every day between the two movements has some log (a movement or a day mark), so a break in logging is not read as constipation.
    if (loggedDates) {
      let allLogged = true;
      for (let d = toDayNumber(sorted[i - 1].date) + 1; d < toDayNumber(sorted[i].date); d++) {
        if (!loggedDates.has(fromDayNumber(d))) { allLogged = false; break; }
      }
      if (!allLogged) continue;
    }
    const gap = (stamp(sorted[i]) - stamp(sorted[i - 1])) / 60;
    if (longestGap === null || gap > longestGap) longestGap = gap;
  }

  const healthy = sorted.filter((m) => HEALTHY_TYPES.includes(m.bristol));
  const lastHealthy = healthy.length ? healthy[healthy.length - 1].date : null;

  return {
    total,
    healthyPct: total ? Math.round((healthy.length / total) * 100) : null,
    avgType: total ? Math.round((movements.reduce((s, m) => s + m.bristol, 0) / total) * 10) / 10 : null,
    perLoggedDay: total && loggedDays ? Math.round((total / loggedDays) * 10) / 10 : null,
    longestGapHours: longestGap === null ? null : Math.round(longestGap * 10) / 10,
    daysSinceHealthy: lastHealthy ? Math.max(0, toDayNumber(today) - toDayNumber(lastHealthy)) : null,
    distribution,
  };
}

// One value per day for the heatmap. "worst" = the type furthest from the healthy 3-4 band (a type 7 beats a
// type 5); "avg" = the mean type.
export function dayBristolValue(types: number[], mode: 'worst' | 'avg'): number | null {
  if (types.length === 0) return null;
  if (mode === 'avg') return Math.round((types.reduce((s, t) => s + t, 0) / types.length) * 10) / 10;
  const distance = (t: number) => (t < 3 ? 3 - t : t > 4 ? t - 4 : 0);
  return types.reduce((worst, t) => (distance(t) > distance(worst) ? t : distance(t) === distance(worst) && t > worst ? t : worst), types[0]);
}

export interface TrendNote {
  kind: 'more_loose' | 'more_hard' | 'more_healthy' | 'fewer_healthy' | 'less_loose' | 'less_hard' | 'same' | 'not_enough_data';
  text: string;
  current: number; // movements in the current period
  previous: number; // movements in the previous period
}

// Compares the current range with the range of equal length just before it. Deterministic: it only speaks
// when both periods have enough movements and the change is big enough.
export function trendNote(current: number[], previous: number[], lengthDays: number): TrendNote {
  const sizes = `${current.length} vs ${previous.length} movements`;
  if (current.length < TREND_MIN_MOVEMENTS || previous.length < TREND_MIN_MOVEMENTS) {
    return {
      kind: 'not_enough_data',
      text: `Not enough data yet to compare with the previous ${lengthDays} days (${sizes}; at least ${TREND_MIN_MOVEMENTS} in each period are needed).`,
      current: current.length,
      previous: previous.length,
    };
  }
  const share = (types: number[], test: (t: number) => boolean) => (types.filter(test).length / types.length) * 100;
  const loose = (t: number) => t >= 6;
  const hard = (t: number) => t <= 2;
  const healthy = (t: number) => t === 3 || t === 4;
  const deltas = [
    { kind: 'loose', delta: share(current, loose) - share(previous, loose) },
    { kind: 'hard', delta: share(current, hard) - share(previous, hard) },
    { kind: 'healthy', delta: share(current, healthy) - share(previous, healthy) },
  ].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const top = deltas[0];
  const window = `than the previous ${lengthDays} days`;
  const make = (kind: TrendNote['kind'], text: string): TrendNote => ({
    kind,
    text: `${text} (${sizes}).`,
    current: current.length,
    previous: previous.length,
  });

  if (Math.abs(top.delta) < TREND_MIN_CHANGE) return make('same', `About the same as the previous ${lengthDays} days`);
  if (top.kind === 'loose') return top.delta > 0 ? make('more_loose', `More loose ${window}`) : make('less_loose', `Less loose ${window}`);
  if (top.kind === 'hard') return top.delta > 0 ? make('more_hard', `More hard or lumpy ${window}`) : make('less_hard', `Less hard or lumpy ${window}`);
  return top.delta > 0
    ? make('more_healthy', `More movements in the healthy range ${window}`)
    : make('fewer_healthy', `Fewer movements in the healthy range ${window}`);
}

// ─── Trigger insights ───────────────────────────────────────

export interface MealFields {
  date: string;
  triggers: string[]; // trigger names
}

export type InsightLabel = 'possible_link' | 'no_clear_link' | 'not_enough_data';

export interface TriggerInsight {
  trigger: string;
  exposureDays: number;
  exposureBad: number;
  exposureRate: number | null; // percent of exposure days followed by a rough or severe day
  otherDays: number;
  otherBad: number;
  otherRate: number | null;
  gapPts: number | null; // exposure rate minus the rate on other days
  label: InsightLabel;
  // How much to trust the verdict: 'low' when either side has fewer than INSIGHT_SOLID_DAYS days, null when there is no verdict
  confidence: 'low' | 'solid' | null;
}

export interface InsightsResult {
  excluded: { total: number; byReason: Record<string, number> };
  daysConsidered: number;
  // Tags that were tested (every tag with a meal in range): the more there are, the likelier one looks linked by chance
  tagsTested: number;
  triggers: TriggerInsight[];
}

// Exposure day D = a meal tagged with the trigger. Outcome = the worst computed band over D and D+1. A bad
// outcome is ROUGH or SEVERE. It is compared with clean days (no exposure the day before, that day or the day
// after). Days whose sickReason is set and is not IBS_FLARE are excluded first, and a day
// is never paired with an excluded neighbour. Shows an association, not proof.
export function triggerInsights(
  days: Pick<DayFields, 'date' | 'sickReason' | 'bloating' | 'painMax'>[],
  movements: Pick<MovementFields, 'date' | 'bristol' | 'urgency' | 'pain' | 'blood' | 'mucus'>[],
  meals: MealFields[],
  from: string,
  to: string
): InsightsResult {
  const dayByDate = new Map(days.map((d) => [d.date, d]));
  const movesByDate = new Map<string, typeof movements>();
  for (const m of movements) movesByDate.set(m.date, [...(movesByDate.get(m.date) ?? []), m]);

  const excludedByReason: Record<string, number> = {};
  const excluded = new Set<string>();
  for (const d of days) {
    if (d.date >= from && d.date <= to && isNonIbsDay(d.sickReason)) {
      excluded.add(d.date);
      excludedByReason[d.sickReason as string] = (excludedByReason[d.sickReason as string] ?? 0) + 1;
    }
  }

  const levelOf = (date: string): number | null => {
    const g = gutScore(dayByDate.get(date) ?? null, movesByDate.get(date) ?? []);
    return g.band ? gutBandLevel(g.band) : null;
  };
  // Worst level over the day and the next one; skips an excluded or unscored neighbour.
  const outcome = (date: string): number | null => {
    const levels: number[] = [];
    const own = levelOf(date);
    if (own !== null) levels.push(own);
    const next = addDays(date, 1);
    if (!excluded.has(next)) {
      const nextLevel = levelOf(next);
      if (nextLevel !== null) levels.push(nextLevel);
    }
    return levels.length ? Math.max(...levels) : null;
  };

  const scored = new Map<string, number>(); // date -> outcome level, for every usable day in range
  for (const date of dateRange(from, to)) {
    if (excluded.has(date)) continue;
    const o = outcome(date);
    if (o !== null) scored.set(date, o);
  }

  const exposureByTrigger = new Map<string, Set<string>>();
  for (const meal of meals) {
    if (meal.date < from || meal.date > to || excluded.has(meal.date)) continue;
    for (const t of meal.triggers) {
      const set = exposureByTrigger.get(t) ?? new Set<string>();
      set.add(meal.date);
      exposureByTrigger.set(t, set);
    }
  }

  const rate = (bad: number, n: number) => (n ? Math.round((bad / n) * 100) : null);
  const triggers: TriggerInsight[] = [];
  for (const [trigger, exposureDates] of exposureByTrigger) {
    let exposureDays = 0;
    let exposureBad = 0;
    let otherDays = 0;
    let otherBad = 0;
    for (const [date, level] of scored) {
      if (exposureDates.has(date)) {
        exposureDays++;
        if (level >= 2) exposureBad++;
      } else if (!exposureDates.has(addDays(date, -1)) && !exposureDates.has(addDays(date, 1))) {
        // A clean comparison day: no exposure the day before (its effect would carry over), none on the day
        // itself and none the day after (the outcome window reaches into it). Days next to an exposure are
        // ambiguous, so they count on neither side.
        otherDays++;
        if (level >= 2) otherBad++;
      }
    }
    const exposureRate = rate(exposureBad, exposureDays);
    const otherRate = rate(otherBad, otherDays);
    const gapPts = exposureRate !== null && otherRate !== null ? exposureRate - otherRate : null;
    let label: InsightLabel = 'not_enough_data';
    if (exposureDays >= INSIGHT_MIN_DAYS && otherDays >= INSIGHT_MIN_DAYS && gapPts !== null) {
      label = gapPts >= INSIGHT_MIN_GAP ? 'possible_link' : 'no_clear_link';
    }
    const confidence = label === 'not_enough_data' ? null : exposureDays >= INSIGHT_SOLID_DAYS && otherDays >= INSIGHT_SOLID_DAYS ? 'solid' : 'low';
    triggers.push({ trigger, exposureDays, exposureBad, exposureRate, otherDays, otherBad, otherRate, gapPts, label, confidence });
  }

  const order: Record<InsightLabel, number> = { possible_link: 0, no_clear_link: 1, not_enough_data: 2 };
  triggers.sort((a, b) => order[a.label] - order[b.label] || (b.gapPts ?? -999) - (a.gapPts ?? -999) || a.trigger.localeCompare(b.trigger));

  return {
    excluded: { total: excluded.size, byReason: excludedByReason },
    daysConsidered: scored.size,
    tagsTested: exposureByTrigger.size,
    triggers,
  };
}

export { bristolBand };
export type { BristolBand };

// ─── Automatic food habits ──────────────────────────────────
// Some habits tick themselves from the meal log instead of by hand. Computed on read, never stored.

export const HABIT_AUTO_RULES = ['ALL_MEALS', 'EARLY_DINNER', 'NO_OUTSIDE_FOOD', 'NO_SPICY_OILY'] as const;
export type HabitAuto = (typeof HABIT_AUTO_RULES)[number];

// A dinner counts as early when it was eaten before this time (HH:mm).
export const EARLY_DINNER_BEFORE = '20:00';

// Trigger tags (matched by name, ignoring case) that break the two "no ..." habits. Renaming a tag in Settings
// takes it out of the rule.
export const OUTSIDE_FOOD_TAGS = ['Outside food', 'Fast food'];
export const SPICY_OILY_TAGS = ['Spicy food', 'Oily food', 'Fatty or fried food'];

export const HABIT_AUTO_LABEL: Record<HabitAuto, string> = {
  ALL_MEALS: 'Breakfast, lunch and dinner all logged',
  EARLY_DINNER: 'Dinner logged before 8 pm',
  NO_OUTSIDE_FOOD: `Meals logged, none tagged ${OUTSIDE_FOOD_TAGS.join(' or ')}`,
  NO_SPICY_OILY: `Meals logged, none tagged ${SPICY_OILY_TAGS.join(', ')}`,
};

export interface AutoMeal {
  kind: string;
  time: string | null;
  tags: string[]; // trigger tag names
}

const hasTag = (m: AutoMeal, names: string[]) => m.tags.some((t) => names.some((n) => n.toLowerCase() === t.toLowerCase()));

export function autoHabitDone(rule: HabitAuto, meals: AutoMeal[]): boolean {
  if (rule === 'ALL_MEALS') {
    const kinds = new Set(meals.map((m) => m.kind));
    return kinds.has('BREAKFAST') && kinds.has('LUNCH') && kinds.has('DINNER');
  }
  if (rule === 'EARLY_DINNER') {
    // Needs a dinner, and every dinner must have a time before the cut-off (no time = can't tell).
    const dinners = meals.filter((m) => m.kind === 'DINNER');
    return dinners.length > 0 && dinners.every((m) => m.time !== null && m.time < EARLY_DINNER_BEFORE);
  }
  // The two "no ..." rules need at least one logged meal: a day with nothing logged is unknown, not clean.
  if (meals.length === 0) return false;
  return !meals.some((m) => hasTag(m, rule === 'NO_OUTSIDE_FOOD' ? OUTSIDE_FOOD_TAGS : SPICY_OILY_TAGS));
}
