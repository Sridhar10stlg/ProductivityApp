// Recurring tasks: the date rule, as pure functions on "YYYY-MM-DD" strings (no timezones, no hours, so a daylight-saving
// change or the server's timezone can never shift a date). Completing a repeating task creates the next occurrence as a
// new Task; this file only works out when that next one is due.

export const REPEAT_UNITS = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];

export interface RepeatRule {
  unit: RepeatUnit;
  every: number; // every N units, 1 or more
  days: number[] | null; // weekly only: 0 = Sunday ... 6 = Saturday; null = the weekday of the due date
}

const MS_DAY = 86_400_000;
const MAX_STEPS = 5000; // guard against a runaway loop (a daily task overdue for years still finishes well inside this)

const toUtc = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
};
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (d: string, n: number) => fromUtc(toUtc(d) + n * MS_DAY);
const weekday = (d: string) => new Date(toUtc(d)).getUTCDay(); // 0 = Sunday
const mondayIndex = (wd: number) => (wd + 6) % 7; // Monday = 0 ... Sunday = 6
const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

// "1,3,5" -> [1, 3, 5]; null or empty -> null. Ignores anything that is not 0-6.
export function parseRepeatDays(value: string | null | undefined): number[] | null {
  if (!value) return null;
  const days = Array.from(new Set(value.split(',').map((s) => parseInt(s, 10)).filter((n) => n >= 0 && n <= 6))).sort((a, b) => a - b);
  return days.length ? days : null;
}

// The first scheduled date strictly after `d`.
export function nextAfter(rule: RepeatRule, d: string): string {
  const every = Math.max(1, Math.floor(rule.every) || 1);

  if (rule.unit === 'DAILY') return addDays(d, every);

  if (rule.unit === 'WEEKLY') {
    const wanted = (rule.days ?? [weekday(d)]).map(mondayIndex).sort((a, b) => a - b);
    const here = mondayIndex(weekday(d));
    const later = wanted.find((w) => w > here);
    if (later !== undefined) return addDays(d, later - here); // another chosen day later in the same week
    // Otherwise the first chosen day of the week `every` weeks on (weeks run Monday to Sunday).
    return addDays(d, 7 * every - here + wanted[0]);
  }

  const [y, m, day] = d.split('-').map(Number);
  if (rule.unit === 'MONTHLY') {
    const total = y * 12 + (m - 1) + every;
    const ny = Math.floor(total / 12);
    const nm = total % 12;
    // A day that the new month does not have (the 31st) lands on its last day.
    return fromUtc(Date.UTC(ny, nm, Math.min(day, daysInMonth(ny, nm))));
  }

  // YEARLY: 29 February becomes 28 February in a year that has no leap day.
  const ny = y + every;
  return fromUtc(Date.UTC(ny, m - 1, Math.min(day, daysInMonth(ny, m - 1))));
}

// When the next occurrence is due, given the due date of the one just completed and today's date.
// It is the first scheduled date after that due date AND after today: a task finished late does not come back already
// overdue or on the very day it was finished, and missed days are not backfilled. Finishing early still gives the next
// date after the due date.
export function nextDueDate(rule: RepeatRule, dueDate: string, today: string): string {
  let next = nextAfter(rule, dueDate);
  for (let i = 0; next <= today && i < MAX_STEPS; i++) next = nextAfter(rule, next);
  return next;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// A short description for the UI and logs: "Every day", "Every 2 weeks on Mon, Wed", "Every month", ...
export function describeRule(rule: RepeatRule): string {
  const n = rule.every;
  const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[rule.unit];
  const base = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
  if (rule.unit === 'WEEKLY' && rule.days) {
    if (n === 1 && rule.days.join(',') === '1,2,3,4,5') return 'Every weekday';
    return `${base} on ${rule.days.map((d) => DAY_NAMES[d]).join(', ')}`;
  }
  return base;
}
