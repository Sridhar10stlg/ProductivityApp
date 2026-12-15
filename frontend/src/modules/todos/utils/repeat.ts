import type { RepeatUnit, Task } from '../types/todo.types';

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_VALUE = '1,2,3,4,5';

export const parseDays = (value: string | null | undefined): number[] =>
  value ? value.split(',').map((s) => parseInt(s, 10)).filter((n) => n >= 0 && n <= 6) : [];

// "Every day", "Every weekday", "Every 2 weeks on Mon, Wed", "Every 3 months" (mirrors the backend wording)
export function describeRepeat(task: Pick<Task, 'repeatUnit' | 'repeatEvery' | 'repeatDays'>): string | null {
  if (!task.repeatUnit) return null;
  const unit = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }[task.repeatUnit];
  const base = task.repeatEvery === 1 ? `Every ${unit}` : `Every ${task.repeatEvery} ${unit}s`;
  if (task.repeatUnit === 'WEEKLY' && task.repeatDays) {
    if (task.repeatEvery === 1 && task.repeatDays === WEEKDAYS_VALUE) return 'Every weekday';
    return `${base} on ${parseDays(task.repeatDays).map((d) => WEEKDAY_LABELS[d]).join(', ')}`;
  }
  return base;
}

export type RepeatPreset = 'NONE' | 'DAILY' | 'WEEKDAYS' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export function presetOf(task: Pick<Task, 'repeatUnit' | 'repeatEvery' | 'repeatDays'>): RepeatPreset {
  if (!task.repeatUnit) return 'NONE';
  if (task.repeatUnit === 'WEEKLY' && task.repeatEvery === 1 && task.repeatDays === WEEKDAYS_VALUE) return 'WEEKDAYS';
  return task.repeatUnit;
}

export const unitOfPreset = (p: Exclude<RepeatPreset, 'NONE'>): RepeatUnit => (p === 'WEEKDAYS' ? 'WEEKLY' : p);
