import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patternStats } from './leetcode.stats';

const e = (pattern: string | null, difficulty: string, over: Partial<{ date: string; minutes: number | null; solvedSolo: boolean }> = {}) => ({
  date: '2026-12-01',
  pattern,
  difficulty,
  minutes: null as number | null,
  solvedSolo: true,
  ...over,
});

test('empty log gives no rows', () => {
  assert.deepEqual(patternStats([]), []);
});

test('counts by difficulty and solo rate per pattern', () => {
  const rows = patternStats([
    e('Graphs', 'EASY'),
    e('Graphs', 'MEDIUM', { solvedSolo: false }),
    e('Graphs', 'HARD'),
    e('Graphs', 'MEDIUM'),
  ]);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].total, rows[0].easy, rows[0].medium, rows[0].hard], [4, 1, 2, 1]);
  assert.equal(rows[0].solo, 3);
  assert.equal(rows[0].soloRate, 0.75);
});

test('names that differ only in case or spaces are one pattern, shown with the most used spelling', () => {
  const rows = patternStats([e('Two pointers', 'EASY'), e('two pointers ', 'EASY'), e('Two pointers', 'EASY'), e('TWO POINTERS', 'EASY')]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].total, 4);
  assert.equal(rows[0].pattern, 'Two pointers');
});

test('average minutes ignores problems without minutes and rounds', () => {
  const rows = patternStats([e('DP', 'HARD', { minutes: 20 }), e('DP', 'HARD', { minutes: 25 }), e('DP', 'EASY'), e('Stack', 'EASY')]);
  const dp = rows.find((r) => r.pattern === 'DP')!;
  assert.equal(dp.avgMinutes, 23); // 22.5 rounds up
  assert.equal(rows.find((r) => r.pattern === 'Stack')!.avgMinutes, null);
});

test('problems without a pattern (null, empty or spaces) share one bucket that sorts last', () => {
  const rows = patternStats([e(null, 'EASY'), e('', 'EASY'), e('  ', 'EASY'), e('Heap', 'EASY')]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].pattern, 'Heap');
  assert.equal(rows[1].pattern, null);
  assert.equal(rows[1].total, 3);
});

test('sorted by most practised, ties by name; last date is the newest', () => {
  const rows = patternStats([
    e('Zeta', 'EASY'),
    e('Alpha', 'EASY', { date: '2026-12-05' }),
    e('Alpha', 'EASY', { date: '2026-12-09' }),
    e('Beta', 'EASY'),
    e('Beta', 'EASY'),
    e('Mid', 'EASY'),
  ]);
  assert.deepEqual(rows.map((r) => r.pattern), ['Alpha', 'Beta', 'Mid', 'Zeta']);
  assert.equal(rows[0].lastDate, '2026-12-09');
});
