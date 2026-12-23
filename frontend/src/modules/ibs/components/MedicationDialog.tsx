import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { useCreateMedicationMutation, useGetMedicationNamesQuery, useUpdateMedicationMutation } from '../store/ibsApi';
import type { Medication } from '../types/ibs.types';

interface MedicationDialogProps {
  open: boolean;
  onClose: () => void;
  date: string;
  medication?: Medication | null;
}

// Log one dose of a medicine: name (suggestions come from what you logged before), optional dose and time.
export function MedicationDialog({ open, onClose, date, medication }: MedicationDialogProps) {
  const { data: names = [] } = useGetMedicationNamesQuery();
  const [createMedication, { isLoading: creating }] = useCreateMedicationMutation();
  const [updateMedication, { isLoading: updating }] = useUpdateMedicationMutation();

  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const isToday = date === dayjs().format('YYYY-MM-DD');
    setName(medication?.name ?? '');
    setDose(medication?.dose ?? '');
    setTime(medication ? medication.time ?? '' : isToday ? dayjs().format('HH:mm') : '');
    setNotes(medication?.notes ?? '');
    setError(null);
  }, [open, medication, date]);

  const pickName = (value: string) => {
    setName(value);
    // Offer the dose last used for a medicine you have logged before
    const known = names.find((n) => n.name.toLowerCase() === value.trim().toLowerCase());
    if (known?.lastDose && !dose) setDose(known.lastDose);
  };

  const submit = async () => {
    if (!name.trim()) {
      setError('Enter the name of the medicine.');
      return;
    }
    const payload = { date, time: time || null, name: name.trim(), dose: dose.trim() || null, notes: notes.trim() || null };
    try {
      if (medication) await updateMedication({ id: medication.id, data: payload }).unwrap();
      else await createMedication(payload).unwrap();
      onClose();
    } catch {
      setError('Could not save the medication.');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{medication ? 'Edit medication' : 'Log medication'}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          <Autocomplete
            freeSolo
            size="small"
            options={names.map((n) => n.name)}
            inputValue={name}
            onInputChange={(_, v, reason) => reason !== 'reset' && setName(v)}
            onChange={(_, v) => typeof v === 'string' && pickName(v)}
            renderInput={(params) => <TextField {...params} label="Medicine" autoFocus />}
          />
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField label="Dose" size="small" value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 2 tablets, 200 mg" helperText="Optional" sx={{ flex: 1, minWidth: 180 }} />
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
          <TextField label="Notes" size="small" value={notes} onChange={(e) => setNotes(e.target.value)} helperText="Optional, for example why you took it" />
          {error && <Typography color="error" variant="caption">{error}</Typography>}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={creating || updating}>
          {medication ? 'Update' : 'Add'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
