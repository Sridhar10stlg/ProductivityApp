import * as XLSX from 'xlsx';
import prisma from '../../shared/db/prisma';
import { gutScore, dateRange } from './ibs.engine';
import { BRISTOL_TYPES } from './ibs.bristol';

// A readable spreadsheet of the IBS log for a date range (all of it when no range is given): one sheet per kind of entry, plus
// the computed gut score and band for every day, so it can be filtered, charted or shown to a doctor. JSON stays the full backup.

const bristolName = (n: number) => BRISTOL_TYPES.find((t) => t.number === n)?.name ?? '';

export interface SheetRange {
  from?: string;
  to?: string;
}

export async function buildSheets(range: SheetRange) {
  const inRange = range.from || range.to ? { ...(range.from && { gte: range.from }), ...(range.to && { lte: range.to }) } : undefined;
  const where = inRange ? { date: inRange } : {};

  const [days, movements, meals, medications] = await Promise.all([
    prisma.ibsDay.findMany({ where, orderBy: { date: 'asc' } }),
    prisma.ibsMovement.findMany({ where, orderBy: [{ date: 'asc' }, { time: 'asc' }] }),
    prisma.ibsMeal.findMany({ where, orderBy: [{ date: 'asc' }, { time: 'asc' }], include: { triggers: { include: { trigger: true } } } }),
    prisma.ibsMedication.findMany({ where, orderBy: [{ date: 'asc' }, { time: 'asc' }, { id: 'asc' }] }),
  ]);

  // One row per date that has anything logged
  const dates = new Set<string>([...days.map((d) => d.date), ...movements.map((m) => m.date), ...meals.map((m) => m.date), ...medications.map((m) => m.date)]);
  const dayByDate = new Map(days.map((d) => [d.date, d]));
  const movesByDate = new Map<string, typeof movements>();
  for (const m of movements) movesByDate.set(m.date, [...(movesByDate.get(m.date) ?? []), m]);
  const mealsByDate = new Map<string, number>();
  for (const m of meals) mealsByDate.set(m.date, (mealsByDate.get(m.date) ?? 0) + 1);

  const medsByDate = new Map<string, string[]>();
  for (const m of medications) medsByDate.set(m.date, [...(medsByDate.get(m.date) ?? []), m.dose ? `${m.name} ${m.dose}` : m.name]);

  const daySheet = [...dates].sort().map((date) => {
    const d = dayByDate.get(date);
    const ms = movesByDate.get(date) ?? [];
    const g = gutScore(d ?? null, ms);
    return {
      Date: date,
      Status: d?.status ?? '',
      'Sick reason': d?.sickReason ?? '',
      Fever: d?.fever ? 'Yes' : '',
      Vomiting: d?.vomiting ? 'Yes' : '',
      Medication: medsByDate.get(date)?.join('; ') || (d?.tookMedication ? 'Yes' : ''),
      Bloating: d?.bloating ?? '',
      'Peak pain': d?.painMax ?? '',
      Movements: ms.length,
      Meals: mealsByDate.get(date) ?? 0,
      'Gut score': g.score ?? '',
      'Gut band': g.band ?? '',
      Notes: d?.notes ?? '',
    };
  });

  const medicationSheet = medications.map((m) => ({ Date: m.date, Time: m.time ?? '', Medicine: m.name, Dose: m.dose ?? '', Notes: m.notes ?? '' }));

  const movementSheet = movements.map((m) => ({
    Date: m.date,
    Time: m.time ?? '',
    'Bristol type': m.bristol,
    'Bristol name': bristolName(m.bristol),
    Urgency: m.urgency,
    Pain: m.pain ?? '',
    Blood: m.blood ? 'Yes' : '',
    Mucus: m.mucus ? 'Yes' : '',
    Notes: m.notes ?? '',
  }));

  const mealSheet = meals.map((m) => ({
    Date: m.date,
    Time: m.time ?? '',
    Meal: m.kind,
    Description: m.description,
    Tags: m.triggers.map((t) => t.trigger.name).sort().join(', '),
  }));

  return { daySheet, movementSheet, mealSheet, medicationSheet, dayCount: dates.size, rangeDays: range.from && range.to ? dateRange(range.from, range.to).length : null };
}

export async function exportXlsx(range: SheetRange): Promise<Buffer> {
  const { daySheet, movementSheet, mealSheet, medicationSheet } = await buildSheets(range);
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[], header: string[], widths: number[]) => {
    const ws = XLSX.utils.json_to_sheet(rows, { header });
    ws['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add('Days', daySheet, ['Date', 'Status', 'Sick reason', 'Fever', 'Vomiting', 'Medication', 'Bloating', 'Peak pain', 'Movements', 'Meals', 'Gut score', 'Gut band', 'Notes'], [12, 9, 16, 7, 9, 11, 9, 10, 10, 7, 10, 10, 40]);
  add('Movements', movementSheet, ['Date', 'Time', 'Bristol type', 'Bristol name', 'Urgency', 'Pain', 'Blood', 'Mucus', 'Notes'], [12, 7, 12, 20, 9, 6, 7, 7, 40]);
  add('Medication', medicationSheet, ['Date', 'Time', 'Medicine', 'Dose', 'Notes'], [12, 7, 28, 18, 40]);
  add('Meals', mealSheet, ['Date', 'Time', 'Meal', 'Description', 'Tags'], [12, 7, 11, 40, 40]);
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

// CSV holds one table, so it is the day-by-day summary
export async function exportCsv(range: SheetRange): Promise<Buffer> {
  const { daySheet } = await buildSheets(range);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(daySheet), 'Days');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'csv' }));
}
