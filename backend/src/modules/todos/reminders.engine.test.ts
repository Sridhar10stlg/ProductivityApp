import test from 'node:test';
import assert from 'node:assert/strict';
import { dueMails, minutesOf, slotLabel, type SlotTask } from './reminders.engine';

const TODAY = '2026-12-29';
const task = (over: Partial<SlotTask> = {}): SlotTask => ({
  id: 1, title: 'Important meeting', completed: false, myDay: true, myDayDate: TODAY,
  startTime: '14:00', endTime: '14:30', reminderSentAt: null, missedSentAt: null, ...over,
});
const at = (hhmm: string) => minutesOf(hhmm);

test('a reminder is due in the lead window before the start, not earlier and not after the start', () => {
  assert.equal(dueMails([task()], TODAY, at('13:49'), 10).remind.length, 0);
  assert.equal(dueMails([task()], TODAY, at('13:50'), 10).remind.length, 1);
  assert.equal(dueMails([task()], TODAY, at('13:59'), 10).remind.length, 1);
  assert.equal(dueMails([task()], TODAY, at('14:00'), 10).remind.length, 0);
});

test('"missed" is due once the end time has passed and the task is still open', () => {
  assert.equal(dueMails([task()], TODAY, at('14:29'), 10).missed.length, 0);
  assert.equal(dueMails([task()], TODAY, at('14:30'), 10).missed.length, 1);
  assert.equal(dueMails([task()], TODAY, at('18:00'), 10).missed.length, 1);
});

test('a slot with no end counts as over when it starts', () => {
  const t = task({ endTime: null });
  assert.equal(dueMails([t], TODAY, at('13:59'), 10).missed.length, 0);
  assert.equal(dueMails([t], TODAY, at('14:00'), 10).missed.length, 1);
  assert.equal(slotLabel(t), '14:00');
  assert.equal(slotLabel(task()), '14:00-14:30');
});

test('completed tasks, sent mails, other days and untimed tasks are left alone', () => {
  const none = (t: SlotTask, now: string) => {
    const r = dueMails([t], TODAY, at(now), 10);
    return r.remind.length + r.missed.length;
  };
  assert.equal(none(task({ completed: true }), '14:40'), 0);
  assert.equal(none(task({ missedSentAt: new Date() }), '14:40'), 0);
  assert.equal(none(task({ reminderSentAt: new Date() }), '13:55'), 0);
  assert.equal(none(task({ myDayDate: '2026-12-28' }), '14:40'), 0); // yesterday's My Day
  assert.equal(none(task({ myDay: false }), '14:40'), 0);
  assert.equal(none(task({ startTime: null, endTime: null }), '14:40'), 0);
});
