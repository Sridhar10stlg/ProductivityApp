import { Alert, Box, Chip, Typography } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DISCLAIMER, RED_FLAG_HINT, RED_FLAG_LABEL } from '../utils/ibsStyle';
import type { RedFlag } from '../types/ibs.types';

// "Tracking, not medical advice" note, kept visible on the Today and Trends pages.
export function Disclaimer() {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary', mb: 2 }}>
      <InfoOutlinedIcon fontSize="small" />
      <Typography variant="caption">{DISCLAIMER}</Typography>
    </Box>
  );
}

// Red-flag fields highlighted in the log (blood, mucus, severe pain, fever).
export function RedFlagChips({ flags }: { flags: RedFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
      {flags.map((f) => (
        <Chip
          key={f}
          size="small"
          icon={<WarningAmberIcon />}
          label={RED_FLAG_LABEL[f]}
          sx={{ border: '2px solid #c62828', bgcolor: '#fdecea', color: '#7f1d1d', fontWeight: 700, '& .MuiChip-icon': { color: '#c62828' } }}
        />
      ))}
    </Box>
  );
}

// Shown when a red flag appeared on several of the last 14 days. Calm, no diagnosis.
export function RedFlagHint({ show, flaggedDays, windowDays }: { show: boolean; flaggedDays: number; windowDays: number }) {
  if (!show) return null;
  return (
    <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mb: 2 }}>
      {RED_FLAG_HINT} <Typography component="span" variant="caption">({flaggedDays} of the last {windowDays} days had a flagged item.)</Typography>
    </Alert>
  );
}
