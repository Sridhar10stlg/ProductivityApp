import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboard, EngineEntry, isoWeek, missingDetails, monthOf, splitTools, weekdayIndex } from './worklog.engine';
import { isGreenRgb, isGreenFill } from '../../shared/utils/xlsxFills';
import { toDayOrNull } from './worklogImportExport.service';

let nextId = 1;
const entry = (over: Partial<EngineEntry>): EngineEntry => ({
  id: nextId++, date: '2026-05-18', natureOfWork: null, account: null, projectWork: null, importantTasksFeatures: 'x',
  toolsTechSkills: null, remarks: null, status: null, achievement: false, ...over,
});

test('isoWeek follows ISO 8601 around year boundaries', () => {
  assert.equal(isoWeek('2026-05-18'), 21);
  assert.equal(isoWeek('2024-12-30'), 1); // belongs to week 1 of 2025
  assert.equal(isoWeek('2021-01-03'), 53); // still week 53 of 2020
  assert.equal(isoWeek('2026-01-01'), 1);
  assert.equal(isoWeek(null), null);
  assert.equal(isoWeek('nope'), null);
});

test('monthOf, weekdayIndex and splitTools', () => {
  assert.equal(monthOf('2026-05-18'), '2026-05');
  assert.equal(monthOf(null), null);
  assert.equal(weekdayIndex('2026-05-18'), 0); // Monday
  assert.equal(weekdayIndex('2026-05-24'), 6); // Sunday
  assert.deepEqual(splitTools('Python, Agentfield;  QA\nDocker'), ['Python', 'Agentfield', 'QA', 'Docker']);
  assert.deepEqual(splitTools(null), []);
});

test('missingDetails lists what the Workbook still wants', () => {
  assert.deepEqual(missingDetails({ natureOfWork: null, account: 'A', projectWork: null, status: 'Completed' }), ['Nature of Work', 'Project / Work']);
  assert.deepEqual(missingDetails({ natureOfWork: 'Delivery', account: 'A', projectWork: 'P', status: 'Pending' }), []);
});

test('dashboard counts the view, and the month chart ignores the month filter', () => {
  const rows = [
    entry({ date: '2026-05-18', account: 'GTF', natureOfWork: 'Delivery', projectWork: 'Tableau', status: 'Completed', toolsTechSkills: 'Python, QA', achievement: true }),
    entry({ date: '2026-05-17', account: 'GTF', projectWork: 'Tableau', toolsTechSkills: 'QA' }),
    entry({ date: '2026-04-10', account: 'TAC', natureOfWork: 'Delivery', projectWork: 'Copilot', status: 'Pending' }),
    entry({ date: null, account: 'TAC' }),
  ];
  const all = buildDashboard(rows);
  assert.equal(all.totals.entries, 4);
  assert.equal(all.totals.noDate, 1);
  assert.equal(all.totals.achievements, 1);
  assert.equal(all.totals.projects, 2);
  assert.equal(all.totals.activeDays, 3);
  assert.equal(all.totals.latestDate, '2026-05-18');
  assert.deepEqual(all.months, ['2026-05', '2026-04']);
  assert.equal(all.byMonth.length, 18);
  assert.deepEqual(all.byMonth.slice(-2), [{ month: '2026-04', count: 1 }, { month: '2026-05', count: 2 }]);
  assert.deepEqual(all.byNature, [{ name: '(Untagged)', count: 2 }, { name: 'Delivery', count: 2 }]);
  assert.deepEqual(all.byTool, [{ name: 'QA', count: 2 }, { name: 'Python', count: 1 }]);
  assert.equal(all.totals.incomplete, 2); // rows 1 and 3 have all four details
  assert.equal(all.totals.longestStreak, 2); // 17th and 18th May
  assert.equal(all.totals.currentStreak, 2);

  const may = buildDashboard(rows, { month: '2026-05', account: 'GTF' });
  assert.equal(may.totals.entries, 2);
  assert.equal(may.byAccount.length, 1);
  const aprilByAccount = buildDashboard(rows, { month: '2026-04', account: 'GTF' });
  assert.equal(aprilByAccount.totals.entries, 0);
  assert.equal(aprilByAccount.byMonth.slice(-1)[0].count, 2); // account filter applies to the chart, month does not
  assert.deepEqual(buildDashboard([]).byMonth, []);
});

test('green detection accepts light and dark greens and rejects other colours', () => {
  assert.equal(isGreenRgb('FFC6EFCE'), true); // Excel "good" green
  assert.equal(isGreenRgb('70AD47'), true);
  assert.equal(isGreenRgb('70AD47', 0.4), true); // the lighter tint used in the workbook
  assert.equal(isGreenRgb('FFFFF2CC'), false); // pale yellow
  assert.equal(isGreenRgb('1F4E78'), false); // dark blue
  assert.equal(isGreenRgb('FFFFFF'), false);
  assert.equal(isGreenRgb('808080'), false);
  // theme colour 9 is accent 6
  assert.equal(isGreenFill({ theme: 9, tint: 0.4 }, ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47']), true);
  assert.equal(isGreenFill({ theme: 4 }, ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4']), false);
});

test('dates in an import file: Excel numbers, ISO text, nothing', () => {
  assert.equal(toDayOrNull(46160), '2026-05-18');
  assert.equal(toDayOrNull('2026-05-18'), '2026-05-18');
  assert.equal(toDayOrNull('2026-05-18T10:00:00'), '2026-05-18');
  assert.equal(toDayOrNull(''), null);
  assert.equal(toDayOrNull(null), null);
  assert.equal(toDayOrNull('not a date'), null);
});
