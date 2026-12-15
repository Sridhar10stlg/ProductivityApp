import { Box, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useUpdateTaskMutation } from '../store/todoApi';
import { WEEKDAYS_VALUE, WEEKDAY_LABELS, parseDays, presetOf, unitOfPreset, type RepeatPreset } from '../utils/repeat';
import type { Task } from '../types/todo.types';

const PRESETS: { value: RepeatPreset; label: string }[] = [
  { value: 'NONE', label: 'Does not repeat' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKDAYS', label: 'Weekdays' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
];
const UNIT_WORD = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' } as const;

// Repeat settings for a task. A repeating task needs a due date, so picking a repeat on a task without one sets it to today.
export function RepeatControl({ task }: { task: Task }) {
  const [updateTask] = useUpdateTaskMutation();
  const preset = presetOf(task);

  const choose = (next: RepeatPreset) => {
    if (next === 'NONE') {
      updateTask({ id: task.id, data: { repeatUnit: null } });
      return;
    }
    updateTask({
      id: task.id,
      data: {
        repeatUnit: unitOfPreset(next),
        repeatEvery: 1,
        repeatDays: next === 'WEEKDAYS' ? WEEKDAYS_VALUE : null,
        ...(task.dueDate ? {} : { dueDate: dayjs().format('YYYY-MM-DD') }),
      },
    });
  };

  const days = parseDays(task.repeatDays);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <TextField select label="Repeat" size="small" value={preset} onChange={(e) => choose(e.target.value as RepeatPreset)}>
        {PRESETS.map((p) => (
          <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>
        ))}
      </TextField>

      {task.repeatUnit && preset !== 'WEEKDAYS' && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" color="text.secondary">Every</Typography>
          <TextField
            key={`${task.id}-${task.repeatEvery}`}
            type="number"
            size="small"
            defaultValue={task.repeatEvery}
            inputProps={{ min: 1, max: 99, 'aria-label': 'Repeat every' }}
            sx={{ width: 80 }}
            onBlur={(e) => {
              const n = Math.min(99, Math.max(1, parseInt(e.target.value, 10) || 1));
              if (n !== task.repeatEvery) updateTask({ id: task.id, data: { repeatEvery: n } });
            }}
          />
          <Typography variant="body2" color="text.secondary">
            {UNIT_WORD[task.repeatUnit]}{task.repeatEvery === 1 ? '' : 's'}
          </Typography>
        </Box>
      )}

      {task.repeatUnit === 'WEEKLY' && preset !== 'WEEKDAYS' && (
        <Box>
          <Typography variant="caption" color="text.secondary">On (none selected = the due date's weekday)</Typography>
          <ToggleButtonGroup
            size="small"
            value={days}
            onChange={(_, next: number[]) => updateTask({ id: task.id, data: { repeatDays: next.length ? [...next].sort((a, b) => a - b).join(',') : null } })}
            sx={{ display: 'flex', flexWrap: 'wrap', mt: 0.5 }}
          >
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <ToggleButton key={d} value={d} aria-label={WEEKDAY_LABELS[d]} sx={{ px: 1, flex: 1 }}>
                {WEEKDAY_LABELS[d].slice(0, 2)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
      )}
    </Box>
  );
}
