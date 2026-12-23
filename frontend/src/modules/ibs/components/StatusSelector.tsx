import { Box, ButtonBase, FormControlLabel, MenuItem, Switch, TextField, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { useSaveDayMutation } from '../store/ibsApi';
import { SICK_REASON_LABEL, STATUS_ORDER, STATUS_STYLE } from '../utils/ibsStyle';
import type { IbsDay, SickReason, Status } from '../types/ibs.types';

const REASONS = Object.keys(SICK_REASON_LABEL) as SickReason[];

interface StatusSelectorProps {
  day: IbsDay;
}

// The four-button daily status (Good, Okay, Flare, Sick) with the reason dropdown for Flare and Sick, and the
// fever, vomiting and medication toggles. It is a manual mark: it never changes the computed gut score, and the
// score never changes it.
export function StatusSelector({ day }: StatusSelectorProps) {
  const [saveDay] = useSaveDayMutation();
  const save = (data: Parameters<typeof saveDay>[0]['data']) => saveDay({ date: day.date, data });

  const needsReason = day.status === 'FLARE' || day.status === 'SICK';

  return (
    <Box>
      <Box
        role="radiogroup"
        aria-label="How was the day"
        sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}
      >
        {STATUS_ORDER.map((status: Status) => {
          const s = STATUS_STYLE[status];
          const selected = day.status === status;
          return (
            <ButtonBase
              key={status}
              role="radio"
              aria-checked={selected}
              onClick={() => save({ status: selected ? null : status })}
              sx={{
                position: 'relative',
                flexDirection: 'column',
                gap: 0.5,
                py: 2,
                borderRadius: 3,
                border: '3px solid',
                borderColor: s.color,
                bgcolor: selected ? s.color : 'background.paper',
                color: selected ? s.text : 'text.primary',
                transition: 'transform 0.1s',
                '&:hover': { transform: 'translateY(-1px)', bgcolor: selected ? s.color : `${s.color}22` },
                '&:focus-visible': { outline: '3px solid #1976d2', outlineOffset: 2 },
                '& svg': { fontSize: 40, color: selected ? s.text : s.color === '#9ccc65' ? '#689f38' : s.color },
              }}
            >
              {selected && <CheckIcon sx={{ position: 'absolute', top: 6, right: 6, fontSize: '20px !important' }} />}
              {s.icon}
              <Typography variant="subtitle1" fontWeight={800}>{s.label}</Typography>
            </ButtonBase>
          );
        })}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2, mt: 2 }}>
        {needsReason && (
          <TextField
            select
            size="small"
            label="Reason"
            value={day.sickReason ?? ''}
            onChange={(e) => save({ sickReason: (e.target.value || null) as SickReason | null })}
            sx={{ minWidth: 200 }}
            helperText={day.sickReason && day.sickReason !== 'IBS_FLARE' ? 'Left out of the trigger insights' : ' '}
          >
            <MenuItem value="">Not specified</MenuItem>
            {REASONS.map((r) => (
              <MenuItem key={r} value={r}>{SICK_REASON_LABEL[r]}</MenuItem>
            ))}
          </TextField>
        )}
        <FormControlLabel control={<Switch checked={day.fever} onChange={(e) => save({ fever: e.target.checked })} />} label="Fever" />
        <FormControlLabel control={<Switch checked={day.vomiting} onChange={(e) => save({ vomiting: e.target.checked })} />} label="Vomiting" />
        <FormControlLabel
          control={<Switch checked={day.tookMedication} disabled={day.medications.length > 0} onChange={(e) => save({ tookMedication: e.target.checked })} />}
          label={day.medications.length > 0 ? 'Took medication (see the log below)' : 'Took medication'}
        />
      </Box>
    </Box>
  );
}
