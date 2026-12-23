// First and last day of a month or year as "YYYY-MM-DD" text. Days are plain text everywhere (see dateText.ts), so these are
// pure calendar arithmetic: no clock, no time zone, and an inclusive range for `gte` / `lte`.
const pad = (n: number) => String(n).padStart(2, '0');

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate(); // day 0 of the next month
}

export function getMonthRange(year: number, month: number) {
  return { start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(daysInMonth(year, month))}` };
}

export function getYearRange(year: number) {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}
