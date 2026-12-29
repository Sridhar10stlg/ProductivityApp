import { useEffect, useRef, useState } from 'react';
import { Box, Button, TextField, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { useUpdateTaskMutation, useGetReminderStatusQuery, useSendTestEmailMutation } from '../store/todoApi';
import EventIcon from '@mui/icons-material/Event';
import type { Task } from '../types/todo.types';
import { ALERT_MINUTES, calendarEvent, downloadIcs, googleCalendarUrl } from '../utils/calendarLink';

// The time slot of a My Day task ("Important meeting 14:00 to 14:30"). The server e-mails a reminder before the start and a
// message when the end has passed and the task is still open.
export function TimeSlotSection({ task }: { task: Task }) {
  const [updateTask] = useUpdateTaskMutation();
  const { data: mail } = useGetReminderStatusQuery();
  const [sendTest, { isLoading: sending }] = useSendTestEmailMutation();
  const [start, setStart] = useState(task.startTime ?? '');
  const [end, setEnd] = useState(task.endTime ?? '');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Follow the server (another tab, clearing the time), but never overwrite a field the user is typing in: saving the start
  // refetches the task while the end is still being typed.
  const typing = useRef(false);
  useEffect(() => { typing.current = false; setStart(task.startTime ?? ''); setEnd(task.endTime ?? ''); }, [task.id]);
  useEffect(() => { if (!typing.current) { setStart(task.startTime ?? ''); setEnd(task.endTime ?? ''); } }, [task.startTime, task.endTime]);
  const field = { onFocus: () => { typing.current = true; }, onBlur: () => { typing.current = false; save(start, end); } };

  const endBeforeStart = !!start && !!end && end <= start;
  const save = (s: string, e: string) => {
    if (e && !s) return; // an end needs a start
    if (s && e && e <= s) return; // shown as an error under the fields
    if (s === (task.startTime ?? '') && e === (task.endTime ?? '')) return;
    updateTask({ id: task.id, data: { startTime: s || null, endTime: e || null } });
  };

  const test = async () => {
    try {
      await sendTest().unwrap();
      setNote({ ok: true, text: 'Test e-mail sent. Check your inbox.' });
    } catch (err) {
      const msg = (err as { data?: { error?: string } })?.data?.error;
      setNote({ ok: false, text: msg ?? 'Could not send the test e-mail.' });
    }
  };

  // only for the saved slot (what the server has), not a half-typed one
  const event = calendarEvent(task);

  return (
    <Box data-testid="time-slot">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <AccessTimeIcon fontSize="small" color="action" />
        <TextField
          size="small" type="time" label="From" value={start} InputLabelProps={{ shrink: true }}
          onChange={(e) => setStart(e.target.value)} {...field}
          inputProps={{ 'data-testid': 'slot-start' }} sx={{ width: 130 }}
        />
        <TextField
          size="small" type="time" label="To" value={end} InputLabelProps={{ shrink: true }} disabled={!start}
          error={endBeforeStart} onChange={(e) => setEnd(e.target.value)} {...field}
          inputProps={{ 'data-testid': 'slot-end' }} sx={{ width: 130 }}
        />
        {(start || end) && (
          <Button size="small" onClick={() => { setStart(''); setEnd(''); save('', ''); }} data-testid="slot-clear">Clear time</Button>
        )}
      </Box>
      {endBeforeStart && <Typography variant="caption" color="error">The end time must be after the start time.</Typography>}
      {(start || end) && (
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
          {mail?.configured
            ? `E-mail to ${mail.to}: a reminder ${mail.leadMinutes} minutes before, and a message if it is not done when the time is over (while the app is running).`
            : 'E-mail reminders are off: add GMAIL_USER and GMAIL_APP_PASSWORD to backend/.env and restart.'}
          {mail?.configured && (
            <Button size="small" onClick={test} disabled={sending} sx={{ ml: 1 }} data-testid="slot-test-mail">Send test e-mail</Button>
          )}
        </Typography>
      )}
      {event && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          <EventIcon fontSize="small" color="action" />
          <Button size="small" component="a" href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" data-testid="slot-gcal">Add to Google Calendar</Button>
          <Button size="small" onClick={() => downloadIcs(event, task.ticketKey, task.title)} data-testid="slot-ics">Download .ics</Button>
          <Typography variant="caption" color="text.secondary">Your phone then alerts you even when this laptop is off. The .ics file carries a {ALERT_MINUTES}-minute alert; Google uses your calendar's default.</Typography>
        </Box>
      )}
      {note && <Typography variant="caption" color={note.ok ? 'success.main' : 'error'} display="block">{note.text}</Typography>}
    </Box>
  );
}
