import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import dayjs from 'dayjs';
import { getMonthRange, getYearRange } from './dateUtils';

afterEach(() => mock.timers.reset());

// The helpers start from "now", so the awkward case is a run on the 29th-31st: setting a shorter month must not roll over
const clocks = ['2026-01-31T12:00:00', '2026-03-31T23:59:00', '2026-05-30T08:00:00', '2028-02-29T10:00:00', '2026-12-31T23:30:00', '2026-12-22T09:00:00'];

for (const clock of clocks) {
  test(`month ranges are exact when the clock reads ${clock}`, () => {
    mock.timers.enable({ apis: ['Date'], now: new Date(clock) });
    for (const year of [2026, 2027, 2028]) {
      for (let month = 1; month <= 12; month++) {
        const { start, end } = getMonthRange(year, month);
        const first = dayjs(new Date(year, month - 1, 1));
        assert.equal(dayjs(start).format('YYYY-MM-DD HH:mm:ss.SSS'), first.format('YYYY-MM-DD') + ' 00:00:00.000', `${year}-${month} start`);
        assert.equal(dayjs(end).format('YYYY-MM-DD HH:mm:ss.SSS'), first.endOf('month').format('YYYY-MM-DD') + ' 23:59:59.999', `${year}-${month} end`);
      }
    }
  });

  test(`year ranges are exact when the clock reads ${clock}`, () => {
    mock.timers.enable({ apis: ['Date'], now: new Date(clock) });
    for (const year of [2024, 2026, 2027, 2100]) {
      const { start, end } = getYearRange(year);
      assert.equal(dayjs(start).format('YYYY-MM-DD HH:mm:ss.SSS'), `${year}-01-01 00:00:00.000`);
      assert.equal(dayjs(end).format('YYYY-MM-DD HH:mm:ss.SSS'), `${year}-12-31 23:59:59.999`);
    }
  });
}

test('February has 29 days in a leap year and 28 otherwise', () => {
  assert.equal(dayjs(getMonthRange(2028, 2).end).date(), 29);
  assert.equal(dayjs(getMonthRange(2026, 2).end).date(), 28);
  assert.equal(dayjs(getMonthRange(2100, 2).end).date(), 28, '2100 is not a leap year');
});

test('a transaction on the last millisecond of a month is inside that month and not the next', () => {
  const lastMoment = new Date(2026, 0, 31, 23, 59, 59, 999);
  const jan = getMonthRange(2026, 1);
  const feb = getMonthRange(2026, 2);
  assert.ok(lastMoment >= jan.start && lastMoment <= jan.end);
  assert.ok(!(lastMoment >= feb.start && lastMoment <= feb.end));
});
