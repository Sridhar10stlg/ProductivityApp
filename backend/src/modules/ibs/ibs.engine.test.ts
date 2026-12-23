import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bandForScore, gutScore, disagrees, dayRedFlags, statusStreak, statusCounts, bristolStats, dayBristolValue,
  trendNote, triggerInsights, autoHabitDone, dateRange,
  Status, MovementFields, AutoMeal,
} from './ibs.engine';

const mv = (date: string, bristol: number, extra: Partial<MovementFields> = {}): MovementFields => ({
  date, time: null, bristol, urgency: 0, pain: null, blood: false, mucus: false, ...extra,
});

// ─── gut score ───

test('bands switch exactly at 80, 60 and 35', () => {
  assert.equal(bandForScore(100), 'GOOD');
  assert.equal(bandForScore(80), 'GOOD');
  assert.equal(bandForScore(79), 'OKAY');
  assert.equal(bandForScore(60), 'OKAY');
  assert.equal(bandForScore(59), 'ROUGH');
  assert.equal(bandForScore(35), 'ROUGH');
  assert.equal(bandForScore(34), 'SEVERE');
  assert.equal(bandForScore(0), 'SEVERE');
});

test('a day with no data has no score', () => {
  assert.deepEqual(gutScore(null, []), { score: null, band: null, components: [] });
  assert.equal(gutScore({ bloating: null, painMax: null }, []).score, null);
});

test('one healthy movement scores 100', () => {
  const g = gutScore(null, [mv('2027-01-04', 4)]);
  assert.equal(g.score, 100);
  assert.equal(g.band, 'GOOD');
});

test('everything at its worst scores 0', () => {
  const g = gutScore({ bloating: 10, painMax: 10 }, [mv('2027-01-04', 7, { urgency: 3, blood: true })]);
  assert.equal(g.score, 0);
  assert.equal(g.band, 'SEVERE');
});

test('missing parts are left out, not treated as good: only a type 6 movement scores 59 (ROUGH)', () => {
  // bristol 0.7 * 35 = 24.5 over the 60 weight that had data (bristol 35 + urgency 10 + blood 15) -> 59
  const g = gutScore(null, [mv('2027-01-04', 6)]);
  assert.equal(g.score, 59);
  assert.equal(g.band, 'ROUGH');
  assert.equal(g.components.length, 3);
});

test('bloating alone is scored on its own weight', () => {
  assert.equal(gutScore({ bloating: 5, painMax: null }, []).score, 50);
});

test('the worst movement of the day counts, and pain is the highest of day and movements', () => {
  assert.equal(gutScore(null, [mv('d', 4), mv('d', 7)]).components.find((c) => c.name === 'bristol')?.badness, 1);
  const g = gutScore({ bloating: null, painMax: 2 }, [mv('d', 4, { pain: 8 })]);
  assert.equal(g.components.find((c) => c.name === 'pain')?.badness, 0.8);
});

test('mucus counts as half of blood', () => {
  const g = gutScore(null, [mv('d', 4, { mucus: true })]);
  assert.equal(g.components.find((c) => c.name === 'blood')?.badness, 0.5);
  assert.equal(g.score, 88); // 7.5 of 60 weight bad -> 87.5, rounded
});

// ─── manual status vs computed band ───

test('manual status and computed band disagree only when their levels differ', () => {
  assert.equal(disagrees('GOOD', null, 'GOOD'), false);
  assert.equal(disagrees('GOOD', null, 'ROUGH'), true);
  assert.equal(disagrees('FLARE', null, 'ROUGH'), false); // FLARE lines up with ROUGH
  assert.equal(disagrees('SICK', null, 'SEVERE'), false);
  assert.equal(disagrees(null, null, 'ROUGH'), false);
  assert.equal(disagrees('GOOD', null, null), false);
});

test('a cold or food poisoning day is never flagged as disagreeing, an IBS flare is', () => {
  assert.equal(disagrees('SICK', 'COLD_FEVER', 'GOOD'), false);
  assert.equal(disagrees('SICK', 'IBS_FLARE', 'GOOD'), true);
});

// ─── red flags ───

test('red flags: blood, mucus, pain 7 or more, fever', () => {
  assert.deepEqual(dayRedFlags(null, []), []);
  assert.deepEqual(dayRedFlags(null, [mv('d', 4, { blood: true, mucus: true })]), ['BLOOD', 'MUCUS']);
  assert.deepEqual(dayRedFlags({ fever: false, painMax: 6 }, []), []);
  assert.deepEqual(dayRedFlags({ fever: false, painMax: 7 }, []), ['SEVERE_PAIN']);
  assert.deepEqual(dayRedFlags({ fever: false, painMax: null }, [mv('d', 4, { pain: 9 })]), ['SEVERE_PAIN']);
  assert.deepEqual(dayRedFlags({ fever: true, painMax: null }, []), ['FEVER']);
});

// ─── streak and counts ───

const marks = (entries: [string, Status | null][]) => new Map<string, Status | null>(entries);

test('good-day streak: an unmarked today does not break it, a marked-worse today does', () => {
  const m = marks([['2027-01-04', 'GOOD'], ['2027-01-05', 'GOOD'], ['2027-01-06', 'OKAY'], ['2027-01-07', 'GOOD'], ['2027-01-08', 'GOOD'], ['2027-01-09', null]]);
  assert.deepEqual(statusStreak(m, '2027-01-09'), { current: 2, best: 2 });
  m.set('2027-01-09', 'OKAY');
  assert.deepEqual(statusStreak(m, '2027-01-09'), { current: 0, best: 2 });
});

test('a past day with no mark breaks the streak', () => {
  const m = marks([['2027-01-04', 'GOOD'], ['2027-01-06', 'GOOD']]); // the 5th is missing
  assert.deepEqual(statusStreak(m, '2027-01-06'), { current: 1, best: 1 });
  assert.deepEqual(statusStreak(new Map(), '2027-01-06'), { current: 0, best: 0 });
});

test('status counts stay inside the date range and tally reasons for flares and sick days', () => {
  const days = [
    { date: '2027-01-03', status: 'GOOD' as const, sickReason: null },
    { date: '2027-01-05', status: 'GOOD' as const, sickReason: null },
    { date: '2027-01-06', status: 'FLARE' as const, sickReason: 'IBS_FLARE' as const },
    { date: '2027-01-07', status: 'SICK' as const, sickReason: 'COLD_FEVER' as const },
    { date: '2027-01-08', status: 'OKAY' as const, sickReason: null },
    { date: '2027-01-09', status: null, sickReason: null },
  ];
  const c = statusCounts(days, '2027-01-04', '2027-01-31');
  assert.deepEqual([c.good, c.okay, c.flare, c.sick], [1, 1, 1, 1]);
  assert.deepEqual(c.sickByReason, { IBS_FLARE: 1, COLD_FEVER: 1 });
});

// ─── Bristol statistics ───

test('bristolStats: distribution, healthy share, average and days since healthy', () => {
  const ms = [
    { date: '2027-01-04', time: '08:00', bristol: 4 },
    { date: '2027-01-05', time: '22:00', bristol: 6 },
    { date: '2027-01-08', time: '08:00', bristol: 3 },
  ];
  const s = bristolStats(ms, 3, '2027-01-10');
  assert.equal(s.total, 3);
  assert.equal(s.healthyPct, 67);
  assert.equal(s.avgType, 4.3);
  assert.equal(s.perLoggedDay, 1);
  assert.equal(s.daysSinceHealthy, 2);
  assert.deepEqual(s.distribution, [0, 0, 1, 1, 0, 1, 0]);
  assert.equal(s.longestGapHours, 58); // 5th 22:00 to 8th 08:00
});

test('the longest gap ignores stretches where nothing was logged on a day in between', () => {
  const ms = [
    { date: '2027-01-04', time: '08:00', bristol: 4 },
    { date: '2027-01-05', time: '22:00', bristol: 4 },
    { date: '2027-01-08', time: '08:00', bristol: 4 },
  ];
  // 6th and 7th have no log at all: a break in logging, not constipation
  assert.equal(bristolStats(ms, 3, '2027-01-10', new Set(['2027-01-04', '2027-01-05', '2027-01-08'])).longestGapHours, 38);
  assert.equal(bristolStats(ms, 3, '2027-01-10', new Set(['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'])).longestGapHours, 58);
});

test('bristolStats with nothing logged is all null', () => {
  const s = bristolStats([], 0, '2027-01-10');
  assert.equal(s.total, 0);
  assert.equal(s.healthyPct, null);
  assert.equal(s.avgType, null);
  assert.equal(s.longestGapHours, null);
  assert.equal(s.daysSinceHealthy, null);
});

test('heatmap value per day: worst is the type furthest from 3-4, avg is the mean', () => {
  assert.equal(dayBristolValue([], 'worst'), null);
  assert.equal(dayBristolValue([3, 4, 7, 1], 'worst'), 7);
  assert.equal(dayBristolValue([5, 2], 'worst'), 5); // equally far: the looser one
  assert.equal(dayBristolValue([3, 4, 6], 'avg'), 4.3);
});

// ─── trend note ───

const many = (spec: [number, number][]) => spec.flatMap(([type, n]) => Array(n).fill(type) as number[]);

test('trend note stays quiet with fewer than 8 movements in either period', () => {
  assert.equal(trendNote(many([[4, 7]]), many([[4, 20]]), 14).kind, 'not_enough_data');
  assert.equal(trendNote(many([[4, 20]]), many([[4, 7]]), 14).kind, 'not_enough_data');
});

test('trend note: about the same when no share moves by 15 points', () => {
  assert.equal(trendNote(many([[4, 10]]), many([[4, 10]]), 14).kind, 'same');
  assert.equal(trendNote(many([[4, 9], [6, 1]]), many([[4, 10]]), 14).kind, 'same'); // 10 points
});

test('trend note names the biggest change', () => {
  assert.equal(trendNote(many([[6, 5], [1, 2], [4, 3]]), many([[4, 10]]), 14).kind, 'fewer_healthy');
  assert.equal(trendNote(many([[4, 10]]), many([[4, 4], [7, 4], [1, 2]]), 14).kind, 'more_healthy');
  assert.equal(trendNote(many([[7, 4], [4, 6]]), many([[4, 4], [3, 6]]), 14).kind, 'more_loose');
});

// ─── trigger insights ───

const FROM = '2027-01-01';
const TO = '2027-01-28';
const BAD = { urgency: 3, blood: true };

// One movement every day; the days in `badDates` are severe, all others perfectly healthy.
const movementsFor = (badDates: string[]) => dateRange(FROM, TO).map((d) => mv(d, badDates.includes(d) ? 7 : 4, badDates.includes(d) ? BAD : {}));
const mealsOn = (dates: string[]) => dates.map((date) => ({ date, triggers: ['Spicy'] }));
const EXPOSED = ['2027-01-03', '2027-01-07', '2027-01-11', '2027-01-15', '2027-01-19', '2027-01-23'];

test('a trigger always followed by a bad day, with clean comparison days that are fine, is a possible link', () => {
  const r = triggerInsights([], movementsFor(EXPOSED), mealsOn(EXPOSED), FROM, TO);
  const t = r.triggers[0];
  assert.equal(t.trigger, 'Spicy');
  assert.equal(t.exposureDays, 6);
  assert.equal(t.exposureBad, 6);
  // 28 days less 6 exposure days less the 12 days next to them
  assert.equal(t.otherDays, 10);
  assert.equal(t.otherBad, 0);
  assert.equal(t.gapPts, 100);
  assert.equal(t.label, 'possible_link');
  assert.equal(t.confidence, 'low', 'only 6 exposure days: a hint, not a finding');
  assert.equal(r.daysConsidered, 28);
  assert.equal(r.tagsTested, 1);
});

test('a verdict from 10+ days on both sides is solid; fewer than 10 is low confidence', () => {
  const from = '2027-01-01';
  const to = '2027-03-31';
  const days = dateRange(from, to);
  const exposed = days.filter((_, i) => i % 5 === 2); // every 5th day: 18 exposure days, 36 clean days
  const moves = days.map((d) => mv(d, exposed.includes(d) ? 7 : 4, exposed.includes(d) ? BAD : {}));
  const r = triggerInsights([], moves, exposed.map((date) => ({ date, triggers: ['Spicy'] })), from, to);
  assert.equal(r.triggers[0].exposureDays, 18);
  assert.ok(r.triggers[0].otherDays >= 10);
  assert.equal(r.triggers[0].label, 'possible_link');
  assert.equal(r.triggers[0].confidence, 'solid');
});

test('five exposure days is not enough data (the minimum is 6) and has no confidence', () => {
  const five = EXPOSED.slice(0, 5);
  const r = triggerInsights([], movementsFor(five), mealsOn(five), FROM, TO);
  assert.equal(r.triggers[0].label, 'not_enough_data');
  assert.equal(r.triggers[0].confidence, null);
});

test('when comparison days are just as bad there is no clear link', () => {
  const clean = dateRange(FROM, TO).filter((d) => !EXPOSED.includes(d));
  const r = triggerInsights([], movementsFor([...EXPOSED, ...clean.filter((_, i) => i % 2 === 0)]), mealsOn(EXPOSED), FROM, TO);
  assert.equal(r.triggers[0].label, 'no_clear_link');
});

test('fewer than 6 exposure days is not enough data', () => {
  const two = EXPOSED.slice(0, 2);
  const r = triggerInsights([], movementsFor(two), mealsOn(two), FROM, TO);
  assert.equal(r.triggers[0].label, 'not_enough_data');
});

test('days with a non-IBS sick reason are excluded, with the reason counted; IBS flares stay in', () => {
  const days = [
    { date: '2027-01-20', sickReason: 'COLD_FEVER' as const, bloating: null, painMax: null },
    { date: '2027-01-21', sickReason: 'IBS_FLARE' as const, bloating: null, painMax: null },
  ];
  const r = triggerInsights(days, movementsFor([]), mealsOn([...EXPOSED, '2027-01-20']), FROM, TO);
  assert.deepEqual(r.excluded, { total: 1, byReason: { COLD_FEVER: 1 } });
  assert.equal(r.daysConsidered, 27);
  assert.equal(r.triggers[0].exposureDays, 6); // the meal on the excluded day does not count
});

// ─── automatic food habits ───

const meal = (kind: string, time: string | null = null, tags: string[] = []): AutoMeal => ({ kind, time, tags });

test('ALL_MEALS needs breakfast, lunch and dinner', () => {
  assert.equal(autoHabitDone('ALL_MEALS', [meal('BREAKFAST'), meal('LUNCH'), meal('DINNER')]), true);
  assert.equal(autoHabitDone('ALL_MEALS', [meal('BREAKFAST'), meal('DINNER'), meal('SNACK')]), false);
});

test('EARLY_DINNER: a dinner before 20:00; no time, no dinner, or one late dinner fails', () => {
  assert.equal(autoHabitDone('EARLY_DINNER', [meal('DINNER', '19:30')]), true);
  assert.equal(autoHabitDone('EARLY_DINNER', [meal('DINNER', '20:00')]), false);
  assert.equal(autoHabitDone('EARLY_DINNER', [meal('DINNER', null)]), false);
  assert.equal(autoHabitDone('EARLY_DINNER', [meal('LUNCH', '13:00')]), false);
  assert.equal(autoHabitDone('EARLY_DINNER', [meal('DINNER', '19:00'), meal('DINNER', '21:00')]), false);
});

test('the two "no ..." habits need a logged meal, and match tag names ignoring case', () => {
  assert.equal(autoHabitDone('NO_OUTSIDE_FOOD', []), false); // nothing logged is unknown, not clean
  assert.equal(autoHabitDone('NO_OUTSIDE_FOOD', [meal('LUNCH', null, ['Spicy food'])]), true);
  assert.equal(autoHabitDone('NO_OUTSIDE_FOOD', [meal('LUNCH', null, ['fast food'])]), false);
  assert.equal(autoHabitDone('NO_SPICY_OILY', [meal('LUNCH', null, ['Oily food'])]), false);
  assert.equal(autoHabitDone('NO_SPICY_OILY', [meal('LUNCH', null, ['Outside food'])]), true);
});
