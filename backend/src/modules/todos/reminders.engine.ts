// Which timed My Day tasks need an e-mail right now. Pure: the caller passes the tasks, today and the time.

export interface SlotTask {
  id: number;
  title: string;
  completed: boolean;
  myDay: boolean;
  myDayDate: string | null;
  startTime: string | null; // "HH:mm"
  endTime: string | null;
  reminderSentAt: Date | null;
  missedSentAt: Date | null;
}

export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// A slot without an end counts as ending when it starts.
const endOf = (t: SlotTask) => minutesOf(t.endTime ?? (t.startTime as string));

export function slotLabel(t: Pick<SlotTask, 'startTime' | 'endTime'>) {
  return t.endTime ? `${t.startTime}-${t.endTime}` : `${t.startTime}`;
}

// remind: not started yet, starting within `leadMinutes`, reminder not sent.
// missed: the slot is over today and the task is still open, e-mail not sent.
// Only today's My Day counts, so a server that was off yesterday never sends yesterday's mail.
export function dueMails(tasks: SlotTask[], today: string, nowMinutes: number, leadMinutes: number) {
  const open = tasks.filter((t) => !t.completed && t.myDay && t.myDayDate === today && t.startTime);
  const remind = open.filter((t) => !t.reminderSentAt && nowMinutes < minutesOf(t.startTime as string) && nowMinutes >= minutesOf(t.startTime as string) - leadMinutes);
  const missed = open.filter((t) => !t.missedSentAt && nowMinutes >= endOf(t));
  return { remind, missed };
}
