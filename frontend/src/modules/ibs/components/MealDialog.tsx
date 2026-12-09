import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import { useCreateMealMutation, useGetTriggersQuery, useUpdateMealMutation } from '../store/ibsApi';
import { MEAL_KIND_LABEL } from '../utils/ibsStyle';
import type { Meal, MealKind, TriggerTag } from '../types/ibs.types';

interface MealDialogProps {
  open: boolean;
  onClose: () => void;
  date: string;
  meal?: Meal | null;
}

const KINDS = Object.keys(MEAL_KIND_LABEL) as MealKind[];

// A sensible default kind from the time of day.
function kindForNow(): MealKind {
  const h = dayjs().hour();
  if (h < 11) return 'BREAKFAST';
  if (h < 16) return 'LUNCH';
  if (h < 22) return 'DINNER';
  return 'SNACK';
}

export function MealDialog({ open, onClose, date, meal }: MealDialogProps) {
  const { data: triggers = [] } = useGetTriggersQuery();
  const [createMeal, { isLoading: creating }] = useCreateMealMutation();
  const [updateMeal, { isLoading: updating }] = useUpdateMealMutation();

  const [kind, setKind] = useState<MealKind>('BREAKFAST');
  const [time, setTime] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<TriggerTag[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const isToday = date === dayjs().format('YYYY-MM-DD');
    setKind(meal?.kind ?? (isToday ? kindForNow() : 'BREAKFAST'));
    setTime(meal ? meal.time ?? '' : isToday ? dayjs().format('HH:mm') : '');
    setDescription(meal?.description ?? '');
    setError(null);
  }, [open, meal, date]);

  // Keep the selected tags in step with the tag list (it may load after the dialog opens).
  useEffect(() => {
    if (!open) return;
    const ids = new Set((meal?.triggers ?? []).map((t) => t.id));
    setSelected(triggers.filter((t) => ids.has(t.id)));
  }, [open, meal, triggers]);

  // Archived tags stay selectable only for a meal that already has them.
  const options = triggers.filter((t) => !t.archived || selected.some((s) => s.id === t.id));

  const submit = async () => {
    const payload = {
      date,
      time: time || null,
      kind,
      description: description.trim(),
      triggerIds: selected.map((t) => t.id),
    };
    try {
      if (meal) await updateMeal({ id: meal.id, data: payload }).unwrap();
      else await createMeal(payload).unwrap();
      onClose();
    } catch {
      setError('Could not save the meal.');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{meal ? 'Edit meal' : 'Log a meal'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField select label="Meal" size="small" value={kind} onChange={(e) => setKind(e.target.value as MealKind)} sx={{ minWidth: 160 }}>
              {KINDS.map((k) => (
                <MenuItem key={k} value={k}>{MEAL_KIND_LABEL[k]}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Time"
              type="time"
              size="small"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
              helperText="Optional"
              sx={{ width: 140 }}
            />
          </Box>
          <TextField
            label="What did you have?"
            size="small"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            minRows={2}
            autoFocus
          />
          <Autocomplete
            multiple
            size="small"
            options={options}
            value={selected}
            onChange={(_, v) => setSelected(v)}
            getOptionLabel={(t) => t.name}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            renderTags={(value, getTagProps) =>
              value.map((t, index) => <Chip {...getTagProps({ index })} key={t.id} size="small" label={t.name} />)
            }
            renderInput={(params) => (
              <TextField {...params} label="Possible triggers" placeholder="Tag what might matter" helperText="Used by the trigger insights. Manage the list in Settings." />
            )}
          />
          {error && <Typography color="error" variant="caption">{error}</Typography>}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={creating || updating}>
          {meal ? 'Update' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
