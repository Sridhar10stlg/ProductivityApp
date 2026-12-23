import { useNavigate } from 'react-router-dom';
import { Box, Button, Chip, Divider, Drawer, IconButton, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import dayjs from 'dayjs';
import { useGetDayQuery } from '../store/ibsApi';
import { GutScoreChip } from './GutScoreChip';
import { MealItem, MedicationItem, MovementItem } from './LogItems';
import { RedFlagChips } from './Notes';
import { SICK_REASON_LABEL, STATUS_STYLE } from '../utils/ibsStyle';
import type { IbsDay, Meal, Movement } from '../types/ibs.types';

type Entry = { kind: 'meal'; time: string | null; meal: Meal } | { kind: 'movement'; time: string | null; movement: Movement };

// What happened that day in time order: meals next to the Bristol types, so the connection can be eyeballed.
function timeline(day: IbsDay): Entry[] {
  const entries: Entry[] = [
    ...day.meals.map((meal): Entry => ({ kind: 'meal', time: meal.time, meal })),
    ...day.movements.map((movement): Entry => ({ kind: 'movement', time: movement.time, movement })),
  ];
  return entries.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
}

interface DayDrawerProps {
  date: string | null;
  onClose: () => void;
}

export function DayDrawer({ date, onClose }: DayDrawerProps) {
  const navigate = useNavigate();
  const { data: day } = useGetDayQuery(date ?? '', { skip: !date });

  return (
    <Drawer anchor="right" open={!!date} onClose={onClose} PaperProps={{ sx: { width: { xs: '100%', sm: 420 } } }}>
      {day && date && (
        <Box sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="h6" fontWeight={700}>{dayjs(date).format('dddd, D MMMM YYYY')}</Typography>
            <IconButton aria-label="Close" onClick={onClose}><CloseIcon /></IconButton>
          </Box>

          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
            {day.status ? (
              <Chip
                icon={STATUS_STYLE[day.status].icon}
                label={`${STATUS_STYLE[day.status].label}${day.sickReason ? ` · ${SICK_REASON_LABEL[day.sickReason]}` : ''}`}
                sx={{ bgcolor: STATUS_STYLE[day.status].color, color: STATUS_STYLE[day.status].text, fontWeight: 700, '& .MuiChip-icon': { color: 'inherit' } }}
              />
            ) : (
              <Chip variant="outlined" label="Not marked" />
            )}
            {day.fever && <Chip size="small" variant="outlined" label="Fever" />}
            {day.vomiting && <Chip size="small" variant="outlined" label="Vomiting" />}
            {day.tookMedication && <Chip size="small" variant="outlined" label="Took medication" />}
          </Box>

          <GutScoreChip day={day} />
          {day.excludedFromInsights && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              This day is left out of the trigger insights because it was not an IBS flare.
            </Typography>
          )}

          {day.redFlags.length > 0 && (
            <Box sx={{ mt: 1.5 }}>
              <RedFlagChips flags={day.redFlags} />
            </Box>
          )}

          {(day.bloating !== null || day.painMax !== null) && (
            <Typography variant="body2" sx={{ mt: 1.5 }}>
              {day.bloating !== null ? `Bloating ${day.bloating}/10` : ''}
              {day.bloating !== null && day.painMax !== null ? ' · ' : ''}
              {day.painMax !== null ? `Peak pain ${day.painMax}/10` : ''}
            </Typography>
          )}

          {day.habitsTotal > 0 && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                Food habits · {day.habitsDone} of {day.habitsTotal}
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {day.habits.map((h) => (
                  <Chip
                    key={h.id}
                    size="small"
                    variant={h.done ? 'filled' : 'outlined'}
                    color={h.done ? 'success' : 'default'}
                    icon={h.done ? <CheckIcon /> : undefined}
                    label={h.name}
                    sx={h.done ? undefined : { color: 'text.secondary' }}
                  />
                ))}
              </Box>
            </>
          )}

          <Divider sx={{ my: 2 }} />
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Meals and movements</Typography>
          {timeline(day).length === 0 ? (
            <Typography variant="body2" color="text.secondary">Nothing logged for this day.</Typography>
          ) : (
            timeline(day).map((e) =>
              e.kind === 'meal' ? <MealItem key={`m${e.meal.id}`} meal={e.meal} /> : <MovementItem key={`b${e.movement.id}`} movement={e.movement} />
            )
          )}

          {day.medications.length > 0 && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Medication</Typography>
              {day.medications.map((m) => <MedicationItem key={m.id} medication={m} />)}
            </>
          )}

          {day.notes && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2">Notes</Typography>
              <Typography variant="body2">{day.notes}</Typography>
            </>
          )}

          <Button sx={{ mt: 3 }} variant="outlined" onClick={() => { onClose(); navigate(`/ibs?date=${date}`); }}>
            Open this day to edit
          </Button>
        </Box>
      )}
    </Drawer>
  );
}
