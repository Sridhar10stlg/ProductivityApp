import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getMonthRange, getYearRange } from './dateUtils';

// Days are "YYYY-MM-DD" text, so the ranges are plain strings and independent of the clock and the time zone
test('month ranges run from the first to the last day', () => {
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  for (let month = 1; month <= 12; month++) {
    const { start, end } = getMonthRange(2027, month);
    const mm = String(month).padStart(2, '0');
    assert.equal(start, `2027-${mm}-01`);
    assert.equal(end, `2027-${mm}-${days[month - 1]}`);
  }
});

test('February has 29 days in a leap year and 28 otherwise', () => {
  assert.equal(getMonthRange(2028, 2).end, '2028-02-29');
  assert.equal(getMonthRange(2026, 2).end, '2026-02-28');
  assert.equal(getMonthRange(2100, 2).end, '2100-02-28', '2100 is not a leap year');
  assert.equal(getMonthRange(2000, 2).end, '2000-02-29', '2000 is a leap year');
});

test('year ranges run from 1 January to 31 December', () => {
  for (const year of [2024, 2026, 2027, 2100]) {
    assert.deepEqual(getYearRange(year), { start: `${year}-01-01`, end: `${year}-12-31` });
  }
});

test('a transaction on the last day of a month is inside that month and not the next', () => {
  const inRange = (day: string, r: { start: string; end: string }) => day >= r.start && day <= r.end;
  const jan = getMonthRange(2026, 1);
  const feb = getMonthRange(2026, 2);
  assert.ok(inRange('2026-01-31', jan));
  assert.ok(!inRange('2026-01-31', feb));
  assert.ok(inRange('2026-02-01', feb));
  assert.ok(!inRange('2026-02-01', jan));
});
