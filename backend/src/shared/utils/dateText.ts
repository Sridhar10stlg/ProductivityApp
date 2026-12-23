import dayjs from 'dayjs';
import { z } from 'zod';

// "2026-02-31" matches \d{4}-\d{2}-\d{2} but is not a day. Check the calendar, not just the shape.
export function isRealYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

// A "YYYY-MM-DD" day that exists
export const ymdSchema = z.string().refine(isRealYmd, 'Date must be a real day in the form YYYY-MM-DD');

// Finance, To-Do and Worklog store days as "YYYY-MM-DD" text, like Streaks and IBS, so a day never shifts with a time zone.
// Everything coming in (a plain day, an ISO time from an older client, a Date) is turned into that day in local time.
export function toDay(value: string | Date): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return dayjs(value).format('YYYY-MM-DD');
}

export const todayDay = () => dayjs().format('YYYY-MM-DD');

// Any date string JavaScript can read (a plain day or a full ISO time)
export const dateStringSchema = z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');
