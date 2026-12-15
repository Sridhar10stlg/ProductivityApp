import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useCreateMovementMutation, useUpdateMovementMutation } from '../store/ibsApi';
import { BristolPicker } from './BristolPicker';
import { ScaleSelect } from './ScaleSelect';
import { URGENCY_LABEL } from '../utils/ibsStyle';
import type { Movement } from '../types/ibs.types';

interface MovementDialogProps {
  open: boolean;
  onClose: () => void;
  date: string;
  movement?: Movement | null;
}

export function MovementDialog({ open, onClose, date, movement }: MovementDialogProps) {
  const [createMovement, { isLoading: creating }] = useCreateMovementMutation();
  const [updateMovement, { isLoading: updating }] = useUpdateMovementMutation();

  const [bristol, setBristol] = useState<number | null>(null);
  const [time, setTime] = useState('');
  const [urgency, setUrgency] = useState(0);
  const [pain, setPain] = useState<number | null>(null);
  const [blood, setBlood] = useState(false);
  const [mucus, setMucus] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBristol(movement?.bristol ?? null);
    // A new movement on today's page defaults to the current time; on another day the time is left empty.
    setTime(movement ? movement.time ?? '' : date === dayjs().format('YYYY-MM-DD') ? dayjs().format('HH:mm') : '');
    setUrgency(movement?.urgency ?? 0);
    setPain(movement?.pain ?? null);
    setBlood(movement?.blood ?? false);
    setMucus(movement?.mucus ?? false);
    setNotes(movement?.notes ?? '');
    setError(null);
  }, [open, movement, date]);

  const submit = async () => {
    if (bristol === null) {
      setError('Pick a Bristol type first.');
      return;
    }
    const payload = { date, time: time || null, bristol, urgency, pain, blood, mucus, notes: notes.trim() || null };
    try {
      if (movement) await updateMovement({ id: movement.id, data: payload }).unwrap();
      else await createMovement(payload).unwrap();
      onClose();
    } catch {
      setError('Could not save the movement.');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{movement ? 'Edit movement' : 'Log a movement'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Bristol type</Typography>
            <BristolPicker value={bristol} onChange={(n) => { setBristol(n); setError(null); }} />
            {error && <Typography variant="caption" color="error">{error}</Typography>}
          </Box>

          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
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
            <TextField select label="Urgency" size="small" value={urgency} onChange={(e) => setUrgency(Number(e.target.value))} sx={{ minWidth: 190 }}>
              {URGENCY_LABEL.map((label, i) => (
                <MenuItem key={i} value={i}>{label}</MenuItem>
              ))}
            </TextField>
          </Box>

          <ScaleSelect label="Pain with this movement (0 none, 10 worst)" value={pain} onChange={setPain} />

          <Box>
            <FormControlLabel control={<Switch checked={blood} onChange={(e) => setBlood(e.target.checked)} />} label="Blood" />
            <FormControlLabel control={<Switch checked={mucus} onChange={(e) => setMucus(e.target.checked)} />} label="Mucus" />
            {(blood || mucus) && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Noted. If this keeps happening, consider speaking to a doctor.
              </Typography>
            )}
          </Box>

          <TextField label="Notes" size="small" value={notes} onChange={(e) => setNotes(e.target.value)} multiline minRows={2} />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={creating || updating}>
          {movement ? 'Update' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
