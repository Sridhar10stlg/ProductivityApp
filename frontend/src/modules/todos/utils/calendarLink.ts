// "Add to calendar" for a timed My Day task: a Google Calendar link (prefilled) and an .ics file (any calendar app, with an
// alert before the start). Times are floating local times, so the event lands at the same clock time in your calendar.
import type { Task } from '../types/todo.types';

export const ALERT_MINUTES = 10;
const DEFAULT_LENGTH_MIN = 30; // a task with only a start time becomes a 30 minute event

const stamp = (day: string, time: string) => `${day.replace(/-/g, '')}T${time.replace(':', '')}00`;

function endTimeOf(start: string, end: string | null): string {
  if (end) return end;
  const [h, m] = start.split(':').map(Number);
  const total = Math.min(h * 60 + m + DEFAULT_LENGTH_MIN, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export interface CalendarEvent { title: string; details: string; start: string; end: string }

// null when the task has no start time or is not in a My Day
export function calendarEvent(task: Pick<Task, 'title' | 'note' | 'ticketKey' | 'startTime' | 'endTime' | 'myDayDate'>): CalendarEvent | null {
  if (!task.startTime || !task.myDayDate) return null;
  const details = [task.ticketKey, task.note].filter(Boolean).join('\n');
  return { title: task.title, details, start: stamp(task.myDayDate, task.startTime), end: stamp(task.myDayDate, endTimeOf(task.startTime, task.endTime)) };
}

export const googleCalendarUrl = (e: CalendarEvent) =>
  'https://calendar.google.com/calendar/render?' +
  new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${e.start}/${e.end}`, details: e.details }).toString();

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

export function icsFile(e: CalendarEvent, uid: string): string {
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ProductivityApp//To-Do//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${uid}@productivityapp`, `DTSTAMP:${now}`, `DTSTART:${e.start}`, `DTEND:${e.end}`,
    `SUMMARY:${esc(e.title)}`, ...(e.details ? [`DESCRIPTION:${esc(e.details)}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${ALERT_MINUTES}M`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export function downloadIcs(e: CalendarEvent, uid: string, name: string) {
  const url = URL.createObjectURL(new Blob([icsFile(e, uid)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\w-]+/g, '_').slice(0, 40) || 'task'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
