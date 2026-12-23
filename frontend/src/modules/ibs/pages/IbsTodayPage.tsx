import { useToday } from '../../../shared/hooks/useToday';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Card, CardContent, IconButton, TextField, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import dayjs from 'dayjs';
import { PageHeader } from '../../../shared/components/PageHeader';
import { LoadingSpinner } from '../../../shared/components/LoadingSpinner';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { StatusSelector } from '../components/StatusSelector';
import { GutScoreChip } from '../components/GutScoreChip';
import { ScaleSelect } from '../components/ScaleSelect';
import { MovementDialog } from '../components/MovementDialog';
import { MealDialog } from '../components/MealDialog';
import { MedicationDialog } from '../components/MedicationDialog';
import { MealItem, MedicationItem, MovementItem } from '../components/LogItems';
import { HabitChecklistCard } from '../components/HabitChecklist';
import { Disclaimer, RedFlagChips, RedFlagHint } from '../components/Notes';
import {
  useDeleteMealMutation,
  useDeleteMedicationMutation,
  useDeleteMovementMutation,
  useGetDayQuery,
  useGetSummaryQuery,
  useSaveDayMutation,
} from '../store/ibsApi';
import type { Meal, Medication, Movement } from '../types/ibs.types';

export function IbsTodayPage() {
  const todayStr = useToday();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') && /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') as string) ? (params.get('date') as string) : todayStr;
  const setDate = (d: string) => (d === todayStr ? setParams({}) : setParams({ date: d }));

  const { data: day } = useGetDayQuery(date);
  const { data: summary } = useGetSummaryQuery({ from: date, to: date });
  const [saveDay] = useSaveDayMutation();
  const [deleteMovement] = useDeleteMovementMutation();
  const [deleteMeal] = useDeleteMealMutation();
  const [deleteMedication] = useDeleteMedicationMutation();

  const [notes, setNotes] = useState('');
  const [movementDialog, setMovementDialog] = useState<{ open: boolean; movement: Movement | null }>({ open: false, movement: null });
  const [mealDialog, setMealDialog] = useState<{ open: boolean; meal: Meal | null }>({ open: false, meal: null });
  const [medDialog, setMedDialog] = useState<{ open: boolean; medication: Medication | null }>({ open: false, medication: null });
  const [confirm, setConfirm] = useState<{ kind: 'movement' | 'meal' | 'medication'; id: number } | null>(null);

  useEffect(() => {
    setNotes(day?.notes ?? '');
  }, [day?.date, day?.notes]);

  if (!day || day.date !== date) return <LoadingSpinner />;

  const isToday = date === todayStr;
  const shift = (delta: number) => setDate(dayjs(date).add(delta, 'day').format('YYYY-MM-DD'));

  return (
    <Box>
      <PageHeader title="IBS Tracker" subtitle="Log how the day went, what you ate and each movement" />
      <Disclaimer />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <IconButton aria-label="Previous day" onClick={() => shift(-1)}><ChevronLeftIcon /></IconButton>
        <TextField
          type="date"
          size="small"
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ max: todayStr }}
        />
        <IconButton aria-label="Next day" onClick={() => shift(1)} disabled={isToday}><ChevronRightIcon /></IconButton>
        {!isToday && <Button onClick={() => setDate(todayStr)}>Today</Button>}
        <Typography variant="subtitle1" fontWeight={600} sx={{ ml: 1 }}>
          {dayjs(date).format('dddd, D MMMM YYYY')}
        </Typography>
      </Box>

      {summary && <RedFlagHint {...summary.redFlag} />}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" fontWeight={700} sx={{ mb: 1.5 }}>How was the day?</Typography>
          <StatusSelector day={day} />
          <Box sx={{ mt: 2.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
            <GutScoreChip day={day} />
            <RedFlagChips flags={day.redFlags} />
          </Box>
        </CardContent>
      </Card>

      <HabitChecklistCard day={day} />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3, mb: 3 }}>
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="h6" fontWeight={700}>Movements</Typography>
              <Button startIcon={<AddIcon />} onClick={() => setMovementDialog({ open: true, movement: null })}>
                Log movement
              </Button>
            </Box>
            {day.movements.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No movements logged for this day.</Typography>
            ) : (
              day.movements.map((m) => (
                <MovementItem
                  key={m.id}
                  movement={m}
                  onEdit={() => setMovementDialog({ open: true, movement: m })}
                  onDelete={() => setConfirm({ kind: 'movement', id: m.id })}
                />
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="h6" fontWeight={700}>Meals</Typography>
              <Button startIcon={<AddIcon />} onClick={() => setMealDialog({ open: true, meal: null })}>
                Log meal
              </Button>
            </Box>
            {day.meals.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No meals logged for this day.</Typography>
            ) : (
              day.meals.map((m) => (
                <MealItem
                  key={m.id}
                  meal={m}
                  onEdit={() => setMealDialog({ open: true, meal: m })}
                  onDelete={() => setConfirm({ kind: 'meal', id: m.id })}
                />
              ))
            )}
          </CardContent>
        </Card>
      </Box>

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
            <Typography variant="h6" fontWeight={700}>Medication</Typography>
            <Button startIcon={<AddIcon />} onClick={() => setMedDialog({ open: true, medication: null })}>
              Log medication
            </Button>
          </Box>
          {day.medications.length === 0 ? (
            <Typography variant="body2" color="text.secondary">No medication logged for this day.</Typography>
          ) : (
            day.medications.map((m) => (
              <MedicationItem
                key={m.id}
                medication={m}
                onEdit={() => setMedDialog({ open: true, medication: m })}
                onDelete={() => setConfirm({ kind: 'medication', id: m.id })}
              />
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Typography variant="h6" fontWeight={700}>Symptoms and notes</Typography>
          <ScaleSelect
            label="Bloating today (0 none, 10 worst)"
            value={day.bloating}
            onChange={(v) => saveDay({ date, data: { bloating: v } })}
          />
          <ScaleSelect
            label="Peak pain today (0 none, 10 worst)"
            value={day.painMax}
            onChange={(v) => saveDay({ date, data: { painMax: v } })}
            helper="Use this for pain that was not tied to a movement. Pain noted on a movement is counted too."
          />
          <TextField
            label="Notes"
            multiline
            minRows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (day.notes ?? '') && saveDay({ date, data: { notes: notes || null } })}
          />
        </CardContent>
      </Card>

      <MovementDialog
        open={movementDialog.open}
        onClose={() => setMovementDialog({ open: false, movement: null })}
        date={date}
        movement={movementDialog.movement}
      />
      <MealDialog open={mealDialog.open} onClose={() => setMealDialog({ open: false, meal: null })} date={date} meal={mealDialog.meal} />
      <MedicationDialog open={medDialog.open} onClose={() => setMedDialog({ open: false, medication: null })} date={date} medication={medDialog.medication} />
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.kind === 'movement' ? 'Delete movement' : confirm?.kind === 'medication' ? 'Delete medication' : 'Delete meal'}
        message={`Delete this ${confirm?.kind ?? 'entry'}? This cannot be undone.`}
        onConfirm={async () => {
          if (confirm?.kind === 'movement') await deleteMovement(confirm.id);
          if (confirm?.kind === 'meal') await deleteMeal(confirm.id);
          if (confirm?.kind === 'medication') await deleteMedication(confirm.id);
          setConfirm(null);
        }}
        onCancel={() => setConfirm(null)}
      />
    </Box>
  );
}
