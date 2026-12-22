import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextAfter, nextDueDate, parseRepeatDays, describeRule, addDays, RepeatRule } from './recurrence';

const rule = (unit: RepeatRule['unit'], every = 1, days: number[] | null = null): RepeatRule => ({ unit, every, days });

// 2027-01-04 is a Monday, 2027-01-08 a Friday, 2027-01-10 a Sunday.

test('addDays crosses month, year and leap-day boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});

test('daily: every day and every N days', () => {
  assert.equal(nextAfter(rule('DAILY'), '2027-01-04'), '2027-01-05');
  assert.equal(nextAfter(rule('DAILY', 3), '2027-01-30'), '2027-02-02');
});

test('weekly with no chosen days repeats on the same weekday', () => {
  assert.equal(nextAfter(rule('WEEKLY'), '2027-01-04'), '2027-01-11');
  assert.equal(nextAfter(rule('WEEKLY', 2), '2027-01-04'), '2027-01-18');
});

test('weekly on several days picks the next chosen day in the same week', () => {
  const monWedFri = rule('WEEKLY', 1, [1, 3, 5]);
  assert.equal(nextAfter(monWedFri, '2027-01-04'), '2027-01-06'); // Mon -> Wed
  assert.equal(nextAfter(monWedFri, '2027-01-06'), '2027-01-08'); // Wed -> Fri
  assert.equal(nextAfter(monWedFri, '2027-01-08'), '2027-01-11'); // Fri -> next Mon
});

test('weekly on several days every 2 weeks skips the off week', () => {
  const r = rule('WEEKLY', 2, [1, 3]);
  assert.equal(nextAfter(r, '2027-01-04'), '2027-01-06'); // Mon -> Wed same week
  assert.equal(nextAfter(r, '2027-01-06'), '2027-01-18'); // Wed -> Mon two weeks on
});

test('weekly: weeks run Monday to Sunday, so a Sunday task moves on a full week cycle', () => {
  assert.equal(nextAfter(rule('WEEKLY', 1, [0]), '2027-01-10'), '2027-01-17');
  assert.equal(nextAfter(rule('WEEKLY', 1, [1, 0]), '2027-01-10'), '2027-01-11'); // Sun -> Mon of next week
});

test('weekdays rule (Mon-Fri) jumps over the weekend', () => {
  const weekdays = rule('WEEKLY', 1, [1, 2, 3, 4, 5]);
  assert.equal(nextAfter(weekdays, '2027-01-08'), '2027-01-11'); // Fri -> Mon
  assert.equal(nextAfter(weekdays, '2027-01-09'), '2027-01-11'); // Sat -> Mon
  assert.equal(nextAfter(weekdays, '2027-01-10'), '2027-01-11'); // Sun -> Mon
});

test('monthly: ordinary day, year rollover and every N months', () => {
  assert.equal(nextAfter(rule('MONTHLY'), '2027-03-15'), '2027-04-15');
  assert.equal(nextAfter(rule('MONTHLY'), '2026-12-15'), '2027-01-15');
  assert.equal(nextAfter(rule('MONTHLY', 3), '2026-11-10'), '2027-02-10');
  assert.equal(nextAfter(rule('MONTHLY', 12), '2026-11-10'), '2027-11-10');
});

test('monthly: a day the next month does not have lands on its last day', () => {
  assert.equal(nextAfter(rule('MONTHLY'), '2027-01-31'), '2027-02-28');
  assert.equal(nextAfter(rule('MONTHLY'), '2028-01-31'), '2028-02-29'); // leap year
  assert.equal(nextAfter(rule('MONTHLY'), '2027-03-31'), '2027-04-30');
  assert.equal(nextAfter(rule('MONTHLY'), '2027-01-30'), '2027-02-28');
});

test('monthly does not drift: it is worked out from the date given, so a clamped date stays clamped', () => {
  // 31 Jan -> 28 Feb -> 28 Mar (documented behaviour: each step starts from the previous due date)
  const feb = nextAfter(rule('MONTHLY'), '2027-01-31');
  assert.equal(nextAfter(rule('MONTHLY'), feb), '2027-03-28');
});

test('yearly: leap day becomes 28 Feb in a normal year and returns in a leap year', () => {
  assert.equal(nextAfter(rule('YEARLY'), '2028-02-29'), '2029-02-28');
  assert.equal(nextAfter(rule('YEARLY', 4), '2028-02-29'), '2032-02-29');
  assert.equal(nextAfter(rule('YEARLY'), '2027-06-01'), '2028-06-01');
});

test('every of 0 or a fraction is treated as at least 1', () => {
  assert.equal(nextAfter(rule('DAILY', 0), '2027-01-04'), '2027-01-05');
  assert.equal(nextAfter(rule('DAILY', 1.9), '2027-01-04'), '2027-01-05');
});

test('nextDueDate: finishing on time gives the next scheduled date', () => {
  assert.equal(nextDueDate(rule('DAILY'), '2027-01-04', '2027-01-04'), '2027-01-05');
});

test('nextDueDate: finishing early still goes after the due date', () => {
  assert.equal(nextDueDate(rule('WEEKLY'), '2027-01-11', '2027-01-05'), '2027-01-18');
});

test('nextDueDate: a late task never comes back overdue or on the day it was finished', () => {
  // daily task due on the 1st, finished on the 5th: next is the 6th, not the 2nd
  assert.equal(nextDueDate(rule('DAILY'), '2027-01-01', '2027-01-05'), '2027-01-06');
  // weekly Monday task, due 4 Jan, finished Wednesday 13 Jan: next Monday is 18 Jan
  assert.equal(nextDueDate(rule('WEEKLY'), '2027-01-04', '2027-01-13'), '2027-01-18');
  // monthly task finished on its next due day: skips to the month after
  assert.equal(nextDueDate(rule('MONTHLY'), '2027-01-15', '2027-02-15'), '2027-03-15');
});

test('nextDueDate: years overdue still finishes quickly and lands after today', () => {
  const next = nextDueDate(rule('DAILY'), '2019-01-01', '2027-01-04');
  assert.equal(next, '2027-01-05');
});

test('parseRepeatDays keeps only 0-6, removes repeats and sorts', () => {
  assert.deepEqual(parseRepeatDays('5,1,3,1'), [1, 3, 5]);
  assert.deepEqual(parseRepeatDays('0,6,7,-1,x'), [0, 6]);
  assert.equal(parseRepeatDays(''), null);
  assert.equal(parseRepeatDays(null), null);
  assert.equal(parseRepeatDays('9,10'), null);
});

test('describeRule words', () => {
  assert.equal(describeRule(rule('DAILY')), 'Every day');
  assert.equal(describeRule(rule('MONTHLY', 2)), 'Every 2 months');
  assert.equal(describeRule(rule('WEEKLY', 1, [1, 2, 3, 4, 5])), 'Every weekday');
  assert.equal(describeRule(rule('WEEKLY', 2, [1, 3])), 'Every 2 weeks on Mon, Wed');
  assert.equal(describeRule(rule('YEARLY')), 'Every year');
});
