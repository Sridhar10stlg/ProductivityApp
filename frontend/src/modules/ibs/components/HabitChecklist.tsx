import { Box, Card, CardContent, Checkbox, Chip, FormControlLabel, LinearProgress, Tooltip, Typography } from '@mui/material';
import { useSetHabitCheckMutation } from '../store/ibsApi';
import { HABIT_AUTO_LABEL } from '../utils/ibsStyle';
import type { IbsDay } from '../types/ibs.types';

// The day's food habits as a checklist. A tick means done; an untick clears it. Progress is shown as a count
// ("5 of 8") rather than a score, so a partly done day never reads as a failure.
export function HabitChecklist({ day }: { day: IbsDay }) {
  const [setCheck, { isLoading }] = useSetHabitCheckMutation();
  if (day.habitsTotal === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No food habits yet. Add some under IBS Settings.
      </Typography>
    );
  }
  const pct = Math.round((day.habitsDone / day.habitsTotal) * 100);

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
        <LinearProgress
          variant="determinate"
          value={pct}
          aria-label="Food habits done"
          sx={{ flex: 1, height: 8, borderRadius: 4 }}
        />
        <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>
          {day.habitsDone} of {day.habitsTotal}
        </Typography>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 2 }}>
        {day.habits.map((h) => (
          <FormControlLabel
            key={h.id}
            control={
              <Checkbox
                checked={h.done}
                disabled={isLoading}
                onChange={(e) => setCheck({ date: day.date, habitId: h.id, done: e.target.checked })}
              />
            }
            label={
              <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
                {h.archived ? `${h.name} (archived)` : h.name}
                {h.auto && (
                  <Tooltip
                    title={`${HABIT_AUTO_LABEL[h.auto]}. The meal log says: ${h.autoValue ? 'ticked' : 'not ticked'}.${
                      h.overridden ? ' You changed this day; set it back to match the meal log to return to automatic.' : ' Tick or untick it to change it for this day.'
                    }`}
                  >
                    <Chip size="small" variant={h.overridden ? 'filled' : 'outlined'} label={h.overridden ? 'Edited' : 'Auto'} sx={{ height: 20 }} />
                  </Tooltip>
                )}
              </Box>
            }
          />
        ))}
      </Box>
    </Box>
  );
}

export function HabitChecklistCard({ day }: { day: IbsDay }) {
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Food habits</Typography>
        <HabitChecklist day={day} />
      </CardContent>
    </Card>
  );
}
