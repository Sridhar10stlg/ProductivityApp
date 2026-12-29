import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  scoreDay, overallStreak, habitStreak, overallChain, habitChain, weekStats, weeklyGoalStreak,
  weekOf, dateRange, addDays,
  EngineContext, EngineHabit, DayRecord, EntryStatus, DayScore,
} from './streaks.engine';

// The plan starts on Monday 2027-01-04, so week 1 is 4-10 Jan, week 2 is 11-17 Jan.
const START = '2027-01-04';

const habit = (id: number, group: string, extra: Partial<EngineHabit> = {}): EngineHabit => ({
  id, name: `h${id}`, group, startDate: null, weekdays: null, weeklyTarget: null, ...extra,
});

// 4 anchors (1-4), 3 body (5-7), 2 brain (8-9)
const baseHabits = (): EngineHabit[] => [
  habit(1, 'ANCHOR'), habit(2, 'ANCHOR'), habit(3, 'ANCHOR'), habit(4, 'ANCHOR'),
  habit(5, 'BODY'), habit(6, 'BODY'), habit(7, 'BODY'),
  habit(8, 'BRAIN'), habit(9, 'BRAIN'),
];

const ctxOf = (habits = baseHabits(), settings: Partial<EngineContext['settings']> = {}): EngineContext => ({
  settings: { startDate: START, productiveThreshold: 0.5, planCThreshold: 0.25, weeklyGoal: 5, foodNeeded: 3, bodyNeeded: 2, brainNeeded: 1, ...settings },
  habits,
});

const record = (date: string, done: number[], extra: Partial<DayRecord> = {}, na: number[] = []): DayRecord => {
  const entries: Record<number, EntryStatus> = {};
  for (const id of done) entries[id] = 'DONE';
  for (const id of na) entries[id] = 'NA';
  return { date, plan: 'A', notes: null, entries, ...extra };
};

const score = (rec: DayRecord | undefined, ctx = ctxOf(), date = rec?.date ?? START) => scoreDay(date, rec, ctx);

// ─── dates and phases ───

test('weeks count from the start date and change on Mondays when the plan starts on a Monday', () => {
  assert.equal(weekOf('2027-01-04', START), 1);
  assert.equal(weekOf('2027-01-10', START), 1);
  assert.equal(weekOf('2027-01-11', START), 2);
});

test('dateRange is inclusive and crosses month ends', () => {
  assert.deepEqual(dateRange('2027-01-30', '2027-02-02'), ['2027-01-30', '2027-01-31', '2027-02-01', '2027-02-02']);
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

// ─── a day's result ───

test('a day with no record is not logged and has no result', () => {
  const s = score(undefined);
  assert.equal(s.logged, false);
  assert.equal(s.result, null);
});

test('productive day: half the anchors, 2 body, 1 brain', () => {
  const s = score(record(START, [1, 2, 5, 6, 8]));
  assert.equal(s.result, 'PRODUCTIVE');
  assert.equal(s.anchorNeeded, 2);
});

test('missing any one of the three checks makes the day NOT_YET', () => {
  assert.equal(score(record(START, [1, 5, 6, 8])).result, 'NOT_YET'); // only 1 of 4 anchors
  assert.equal(score(record(START, [1, 2, 5, 8])).result, 'NOT_YET'); // only 1 body
  assert.equal(score(record(START, [1, 2, 5, 6])).result, 'NOT_YET'); // no brain
});

test('anchor share rounds up but float error does not push it over: 28% of 25 anchors is 7, not 8', () => {
  // 0.28 * 25 is 7.000000000000001 in floating point, so a plain Math.ceil would ask for 8
  const many = Array.from({ length: 25 }, (_, i) => habit(i + 1, 'ANCHOR'));
  const s = scoreDay(START, record(START, [1]), ctxOf(many, { productiveThreshold: 0.28 }));
  assert.equal(s.anchorNeeded, 7);
  // and 50% of 3 anchors rounds up to 2
  const three = Array.from({ length: 3 }, (_, i) => habit(i + 1, 'ANCHOR'));
  assert.equal(scoreDay(START, record(START, [1]), ctxOf(three)).anchorNeeded, 2);
});

test('Body and Brain minimums are capped at what the group has that day', () => {
  const habits = [habit(1, 'ANCHOR'), habit(5, 'BODY'), habit(8, 'BRAIN')]; // only 1 body, 1 brain exist
  const s = scoreDay(START, record(START, [1, 5, 8]), ctxOf(habits));
  assert.equal(s.bodyNeeded, 1);
  assert.equal(s.result, 'PRODUCTIVE');
});

test('a not-applicable habit drops out of what is required', () => {
  // 4 anchors, 2 are N/A -> need ceil(0.5 * 2) = 1
  const s = score(record(START, [1, 5, 6, 8], {}, [3, 4]));
  assert.equal(s.anchorNeeded, 1);
  assert.equal(s.result, 'PRODUCTIVE');
});

test('a day where everything is not applicable is neutral: not logged, no result', () => {
  const s = score(record(START, [], {}, [1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.equal(s.done, 0);
  assert.equal(s.neutral, true);
  assert.equal(s.logged, false);
  assert.equal(s.result, null);
});

test('all not applicable but marked well spent is a well spent day, not neutral', () => {
  const s = score(record(START, [], { wellSpent: true }, [1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.equal(s.neutral, false);
  assert.equal(s.result, 'WELL_SPENT');
});

test('a day with one habit done and the rest not applicable is not neutral', () => {
  const s = score(record(START, [1], {}, [2, 3, 4, 5, 6, 7, 8, 9]));
  assert.equal(s.neutral, false);
  assert.equal(s.logged, true);
});

test('well spent marks a day good with nothing ticked, and counts as logged', () => {
  const s = score(record(START, [], { wellSpent: true }));
  assert.equal(s.logged, true);
  assert.equal(s.result, 'WELL_SPENT');
});

test('a productive day stays PRODUCTIVE even if also marked well spent', () => {
  assert.equal(score(record(START, [1, 2, 5, 6, 8], { wellSpent: true })).result, 'PRODUCTIVE');
});

test('Plan C day needs only the Plan C share of anchors; the same ticks on plan A are NOT_YET', () => {
  const ticks = [1]; // 1 of 4 anchors = 25% = planCThreshold
  assert.equal(score(record(START, ticks, { plan: 'C' })).result, 'PLAN_C_OK');
  assert.equal(score(record(START, ticks, { plan: 'A' })).result, 'NOT_YET');
  assert.equal(score(record(START, [5], { plan: 'C' })).result, 'NOT_YET'); // no anchor at all
});

test('score is done divided by applicable habits', () => {
  const s = score(record(START, [1, 2, 3]));
  assert.equal(s.applicable, 9);
  assert.equal(s.score, 3 / 9);
});

// ─── schedules, start dates, weekly targets ───

test('a habit not scheduled today is not required, but doing it still counts', () => {
  // habit 4 only on Mondays; 2027-01-05 is a Tuesday. Anchors required: 3 -> need 2.
  const habits = baseHabits().map((h) => (h.id === 4 ? { ...h, weekdays: [1] } : h));
  const tue = '2027-01-05';
  const s = scoreDay(tue, record(tue, [1, 2, 5, 6, 8]), ctxOf(habits));
  assert.equal(s.anchorTotal, 3);
  assert.equal(s.result, 'PRODUCTIVE');
  // a one-off tick on the unscheduled day adds to the total
  const s2 = scoreDay(tue, record(tue, [1, 2, 4, 5, 6, 8]), ctxOf(habits));
  assert.equal(s2.done, 6);
  assert.ok(s2.inPlay.includes(4));
});

test('a habit with a start date is not part of days before it', () => {
  const habits = baseHabits().map((h) => (h.id === 4 ? { ...h, startDate: '2027-01-08' } : h));
  assert.equal(scoreDay(START, record(START, [1, 2, 5, 6, 8]), ctxOf(habits)).anchorTotal, 3);
  assert.equal(scoreDay('2027-01-08', record('2027-01-08', [1, 2, 5, 6, 8]), ctxOf(habits)).anchorTotal, 4);
});

test('a weekly-target habit is a bonus: not required, counted when done, tracked per week', () => {
  const habits = [...baseHabits(), habit(10, 'BODY', { weeklyTarget: 3 })];
  const ctx = ctxOf(habits);
  const without = scoreDay(START, record(START, [1, 2, 5, 6, 8]), ctx);
  assert.equal(without.result, 'PRODUCTIVE');
  assert.equal(without.inPlay.includes(10), false);
  const withIt = scoreDay(START, record(START, [1, 2, 5, 6, 8, 10]), ctx, { 10: 2 });
  assert.equal(withIt.weeklyDone[10], 3);
  assert.ok(withIt.inPlay.includes(10));
});

// ─── streaks ───

const run = (ctx: EngineContext, days: { date: string; done: number[]; extra?: Partial<DayRecord> }[], from = START, to = days[days.length - 1].date) => {
  const map = new Map(days.map((d) => [d.date, record(d.date, d.done, d.extra)]));
  return dateRange(from, to).map((d) => scoreDay(d, map.get(d), ctx));
};
const GOOD = [1, 2, 5, 6, 8];

test('overall streak counts good days and a missed past day resets it, keeping the best', () => {
  const scores = run(ctxOf(), [
    { date: '2027-01-04', done: GOOD }, { date: '2027-01-05', done: GOOD }, { date: '2027-01-06', done: GOOD },
    // 07 blank -> missed
    { date: '2027-01-08', done: GOOD }, { date: '2027-01-09', done: GOOD },
  ]);
  assert.deepEqual(overallStreak(scores, '2027-01-12'), { current: 2, best: 3 });
});

test('today never breaks the streak, even when not logged yet', () => {
  const scores = run(ctxOf(), [{ date: '2027-01-04', done: GOOD }, { date: '2027-01-05', done: GOOD }], START, '2027-01-06');
  assert.deepEqual(overallStreak(scores, '2027-01-06'), { current: 2, best: 2 });
  // but once the day is over and still blank, it is missed
  assert.deepEqual(overallStreak(scores, '2027-01-07'), { current: 0, best: 2 });
});

test('well spent and Plan C ok days keep the overall streak alive', () => {
  const scores = run(ctxOf(), [
    { date: '2027-01-04', done: GOOD },
    { date: '2027-01-05', done: [], extra: { wellSpent: true } },
    { date: '2027-01-06', done: [1], extra: { plan: 'C' } },
  ]);
  assert.equal(overallStreak(scores, '2027-01-10').current, 3);
});

test('a NOT_YET past day breaks the streak', () => {
  const scores = run(ctxOf(), [{ date: '2027-01-04', done: GOOD }, { date: '2027-01-05', done: [1] }, { date: '2027-01-06', done: GOOD }]);
  assert.deepEqual(overallStreak(scores, '2027-01-10'), { current: 1, best: 1 });
});

test('habit streak: not-applicable days are skipped, unscheduled days neither extend nor break', () => {
  const h = habit(1, 'ANCHOR', { weekdays: [1, 2, 3, 4, 5] }); // weekdays only; 09-10 Jan is a weekend
  const ctx = ctxOf([h, ...baseHabits().slice(1)]);
  const map = new Map<string, DayRecord>();
  map.set('2027-01-08', record('2027-01-08', [1])); // Fri done
  map.set('2027-01-11', record('2027-01-11', [1])); // Mon done (weekend in between not scheduled)
  const scores = dateRange('2027-01-08', '2027-01-11').map((d) => scoreDay(d, map.get(d), ctx));
  assert.deepEqual(habitStreak(h, scores, '2027-01-20'), { current: 2, best: 2 });
});

test('habit streak: a missed scheduled past day breaks it; NA does not', () => {
  const h = habit(1, 'ANCHOR');
  const ctx = ctxOf();
  const map = new Map<string, DayRecord>([
    ['2027-01-04', record('2027-01-04', [1])],
    ['2027-01-05', record('2027-01-05', [], {}, [1])], // NA
    ['2027-01-06', record('2027-01-06', [1])],
    ['2027-01-07', record('2027-01-07', [2])], // habit 1 missed
    ['2027-01-08', record('2027-01-08', [1])],
  ]);
  const scores = dateRange('2027-01-04', '2027-01-08').map((d) => scoreDay(d, map.get(d), ctx));
  assert.deepEqual(habitStreak(h, scores, '2027-01-20'), { current: 1, best: 2 });
});

test('weekly-target habit streak counts weeks, and the open week never breaks it', () => {
  const h = habit(10, 'BODY', { weeklyTarget: 2 });
  const ctx = ctxOf([...baseHabits(), h]);
  const map = new Map<string, DayRecord>([
    ['2027-01-04', record('2027-01-04', [10])], ['2027-01-06', record('2027-01-06', [10])], // week 1: 2 of 2
    ['2027-01-11', record('2027-01-11', [10])], ['2027-01-13', record('2027-01-13', [10])], // week 2: 2 of 2
    ['2027-01-18', record('2027-01-18', [10])], // week 3: only 1 so far
  ]);
  const scores = dateRange('2027-01-04', '2027-01-20').map((d) => scoreDay(d, map.get(d), ctx));
  assert.deepEqual(habitStreak(h, scores, '2027-01-20'), { current: 2, best: 2 }); // week 3 still open
  assert.deepEqual(habitStreak(h, scores, '2027-01-27'), { current: 0, best: 2 }); // week 3 over and short
});

test('chains: today is OPEN, past blanks are MISSED, results pass through', () => {
  const scores = run(ctxOf(), [{ date: '2027-01-04', done: GOOD }, { date: '2027-01-06', done: [1] }], START, '2027-01-07');
  const chain = overallChain(scores, '2027-01-07', 4).map((c) => c.state);
  assert.deepEqual(chain, ['PRODUCTIVE', 'MISSED', 'NOT_YET', 'OPEN']);
});

test('habit chain: INACTIVE before the start date, MISSED after', () => {
  const h = habit(1, 'ANCHOR', { startDate: '2027-01-06' });
  const ctx = ctxOf([h]);
  const scores = dateRange('2027-01-04', '2027-01-07').map((d) => scoreDay(d, undefined, ctx));
  assert.deepEqual(habitChain(h, scores, '2027-01-07', 4).map((c) => c.state), ['INACTIVE', 'INACTIVE', 'MISSED', 'OPEN']);
});

// ─── weekly review ───

const weekScores = (ctx: EngineContext, week: number, days: { offset: number; done: number[]; extra?: Partial<DayRecord> }[]): DayScore[] => {
  const start = addDays(START, (week - 1) * 7);
  const map = new Map(days.map((d) => [addDays(start, d.offset), record(addDays(start, d.offset), d.done, d.extra)]));
  return dateRange(start, addDays(start, 6)).map((d) => scoreDay(d, map.get(d), ctx));
};

test('weekStats counts good days (productive + well spent) against the weekly goal', () => {
  const ctx = ctxOf(undefined, { weeklyGoal: 2 });
  const scores = weekScores(ctx, 1, [
    { offset: 0, done: GOOD }, { offset: 1, done: [], extra: { wellSpent: true } }, { offset: 2, done: [1] },
  ]);
  const w = weekStats(1, scores, ctx);
  assert.equal(w.productive, 2);
  assert.equal(w.notYet, 1);
  assert.equal(w.goalMet, true);
  assert.equal(w.start, '2027-01-04');
  assert.equal(w.end, '2027-01-10');
});

test('weekStats: nothing logged gives goalMet null; Plan C ok days are counted apart', () => {
  const ctx = ctxOf();
  assert.equal(weekStats(1, weekScores(ctx, 1, []), ctx).goalMet, null);
  const w = weekStats(1, weekScores(ctx, 1, [{ offset: 0, done: [1], extra: { plan: 'C' } }]), ctx);
  assert.equal(w.planCOk, 1);
  assert.equal(w.productive, 0);
  assert.equal(w.goalMet, false); // 1 of 5
});

test('Plan C ok days count toward the weekly goal', () => {
  const ctx = ctxOf(undefined, { weeklyGoal: 3 });
  const w = weekStats(1, weekScores(ctx, 1, [
    { offset: 0, done: GOOD }, { offset: 1, done: GOOD }, { offset: 2, done: [1], extra: { plan: 'C' } },
  ]), ctx);
  assert.equal(w.productive, 2);
  assert.equal(w.planCOk, 1);
  assert.equal(w.goalMet, true);
});

test('weekStats names the weakest habit and ignores days with nothing ticked in rates', () => {
  const ctx = ctxOf();
  const scores = weekScores(ctx, 1, [
    { offset: 0, done: GOOD }, { offset: 1, done: GOOD }, { offset: 2, done: [], extra: { wellSpent: true } },
  ]);
  const w = weekStats(1, scores, ctx);
  assert.equal(w.habitRates[1], 1); // done on both days that had ticks
  assert.equal(w.habitRates[3], 0);
  assert.ok(['h3', 'h4', 'h7', 'h9'].includes(w.weakestHabit ?? ''));
});

test('weekly goal streak: weeks meeting the goal in a row, the current week never breaks it', () => {
  const mk = (week: number, productive: number) => ({ week, productive } as never);
  const weeks = [mk(1, 5), mk(2, 5), mk(3, 2), mk(4, 5), mk(5, 1)];
  assert.deepEqual(weeklyGoalStreak(weeks, 5, 5), { current: 1, best: 2 }); // week 5 is open: keeps run from week 4
  assert.deepEqual(weeklyGoalStreak(weeks, 6, 5), { current: 0, best: 2 });
});

test('weekly goal streak counts Plan C ok days like good days', () => {
  const mk = (week: number, productive: number, planCOk: number) => ({ week, productive, planCOk } as never);
  const weeks = [mk(1, 3, 1), mk(2, 3, 2), mk(3, 4, 1)];
  assert.deepEqual(weeklyGoalStreak(weeks, 4, 5), { current: 2, best: 2 }); // week 1 has 4 of 5 and breaks nothing yet; weeks 2 and 3 make 5
});

test('a neutral (all not applicable) past day neither extends nor breaks the overall streak, and shows as NA in the chain', () => {
  const ctx = ctxOf();
  const scores = [0, 1, 2].map((i) => {
    const date = addDays(START, i);
    return scoreDay(date, i === 1 ? record(date, [], {}, [1, 2, 3, 4, 5, 6, 7, 8, 9]) : record(date, GOOD), ctx);
  });
  assert.deepEqual(overallStreak(scores, addDays(START, 3)), { current: 2, best: 2 });
  assert.deepEqual(overallChain(scores, addDays(START, 3), 3).map((c) => c.state), ['PRODUCTIVE', 'NA', 'PRODUCTIVE']);
});

test('Food is its own check: 3 of 4 food habits, and Anchor is counted without them', () => {
  const habits = [...baseHabits(), habit(10, 'FOOD'), habit(11, 'FOOD'), habit(12, 'FOOD'), habit(13, 'FOOD')];
  const ctx = ctxOf(habits);
  const ok = score(record(START, [1, 2, 5, 6, 8, 10, 11, 12]), ctx);
  assert.equal(ok.result, 'PRODUCTIVE');
  assert.equal(ok.foodNeeded, 3);
  assert.equal(ok.foodDone, 3);
  assert.equal(ok.anchorTotal, 4, 'food habits are not part of the Anchor count');
  const short = score(record(START, [1, 2, 5, 6, 8, 10, 11]), ctx);
  assert.equal(short.result, 'NOT_YET');
  assert.equal(short.foodDone, 2);
  // Food habits marked not applicable lower what is needed (never more than the group has that day)
  const fewer = score(record(START, [1, 2, 5, 6, 8, 10], {}, [11, 12]), ctx);
  assert.equal(fewer.foodNeeded, 2);
  assert.equal(fewer.result, 'NOT_YET');
});
