import dayjs from 'dayjs';
import prisma from '../../shared/db/prisma';
import { todayDay } from '../../shared/utils/dateText';
import { mailSettings, sendMail } from '../../shared/utils/mailer';
import { dueMails, minutesOf, slotLabel, type SlotTask } from './reminders.engine';

const leadMinutes = () => {
  const n = parseInt(process.env.REMINDER_MINUTES ?? '', 10);
  return Number.isFinite(n) && n >= 0 && n <= 240 ? n : 10;
};

let running = false;

// One check: e-mails what is due and marks it as sent (only after the mail went out, so a failure is tried again next minute).
export async function checkReminders(now: Date = new Date()): Promise<{ reminded: number; missed: number }> {
  if (running || !mailSettings().configured) return { reminded: 0, missed: 0 };
  running = true;
  try {
    const today = todayDay();
    const rows = (await prisma.task.findMany({
      where: { completed: false, myDay: true, myDayDate: today, startTime: { not: null } },
    })) as SlotTask[];
    const { remind, missed } = dueMails(rows, today, now.getHours() * 60 + now.getMinutes(), leadMinutes());
    const list = (ts: SlotTask[]) => ts.map((t) => `  ${slotLabel(t)}  ${t.title}`).join('\n');

    if (remind.length) {
      const soon = remind.length === 1 ? `${remind[0].title} at ${remind[0].startTime}` : `${remind.length} tasks`;
      await sendMail(`Coming up: ${soon}`, `Starting soon in My Day:\n\n${list(remind)}\n\nSent ${dayjs(now).format('HH:mm')} by ProductivityApp.`);
      await prisma.task.updateMany({ where: { id: { in: remind.map((t) => t.id) } }, data: { reminderSentAt: now } });
    }
    if (missed.length) {
      const what = missed.length === 1 ? `${missed[0].title} (${slotLabel(missed[0])})` : `${missed.length} tasks`;
      await sendMail(`Not done: ${what}`, `The time is over and these My Day tasks are still open:\n\n${list(missed)}\n\nSent ${dayjs(now).format('HH:mm')} by ProductivityApp.`);
      // a task whose reminder was never needed (set after the start) is marked too, so it is not reminded afterwards
      await prisma.task.updateMany({ where: { id: { in: missed.map((t) => t.id) } }, data: { missedSentAt: now, reminderSentAt: now } });
    }
    return { reminded: remind.length, missed: missed.length };
  } catch (e) {
    console.error('Reminder e-mail failed:', e instanceof Error ? e.message : e);
    return { reminded: 0, missed: 0 };
  } finally {
    running = false;
  }
}

// Checks every minute while the server runs. REMINDERS_DISABLED=true switches it off.
export function startReminders(): void {
  if (process.env.REMINDERS_DISABLED === 'true') return;
  if (!mailSettings().configured) console.log('Reminder e-mails are off: GMAIL_USER and GMAIL_APP_PASSWORD are not set in backend/.env');
  void checkReminders();
  setInterval(() => void checkReminders(), 60 * 1000).unref();
}

export function reminderStatus() {
  const m = mailSettings();
  return { configured: m.configured, to: m.configured ? m.to.replace(/^(.).*(@.*)$/, '$1***$2') : null, leadMinutes: leadMinutes() };
}

export async function sendTestMail() {
  await sendMail('ProductivityApp test', 'This is a test e-mail from ProductivityApp. Reminders for timed My Day tasks will arrive like this.');
}
