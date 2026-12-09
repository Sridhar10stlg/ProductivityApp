import { Box, Chip, Tooltip, Typography } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { GUT_BAND_STYLE, SICK_REASON_LABEL, STATUS_STYLE } from '../utils/ibsStyle';
import type { IbsDay } from '../types/ibs.types';

const COMPONENT_LABEL: Record<string, string> = {
  bristol: 'Worst Bristol type',
  pain: 'Pain',
  bloating: 'Bloating',
  urgency: 'Urgency',
  blood: 'Blood or mucus',
};

// The computed gut score, shown next to the manual status. When the two disagree both are shown, and a short
// note says so; neither overrides the other.
export function GutScoreChip({ day }: { day: IbsDay }) {
  const { gut } = day;
  const band = gut.band ? GUT_BAND_STYLE[gut.band] : null;

  const tip = gut.components.length ? (
    <Box>
      <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>What went into the score</Typography>
      {gut.components.map((c) => (
        <Typography key={c.name} variant="caption" sx={{ display: 'block' }}>
          {COMPONENT_LABEL[c.name]}: {Math.round((1 - c.badness) * 100)}% fine (weight {c.weight})
        </Typography>
      ))}
    </Box>
  ) : (
    ''
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, alignItems: 'flex-start' }}>
      <Tooltip title={tip} arrow disableHoverListener={!gut.components.length}>
        <Chip
          label={band && gut.score !== null ? `Gut score ${gut.score} · ${band.label}` : 'Gut score: nothing to score yet'}
          sx={band ? { bgcolor: band.color, color: band.text, fontWeight: 700 } : undefined}
          variant={band ? 'filled' : 'outlined'}
        />
      </Tooltip>
      {day.disagrees && day.status && band && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <WarningAmberIcon fontSize="small" sx={{ color: '#b26a00' }} />
          <Typography variant="caption">
            You marked this <strong>{STATUS_STYLE[day.status].label}</strong>
            {day.sickReason ? ` (${SICK_REASON_LABEL[day.sickReason]})` : ''}; the log scores it <strong>{band.label}</strong>. Both are shown.
          </Typography>
        </Box>
      )}
    </Box>
  );
}
