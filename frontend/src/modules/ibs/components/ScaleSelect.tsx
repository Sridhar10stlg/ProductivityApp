import { Box, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';

interface ScaleSelectProps {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  helper?: string;
}

// A 0-10 selector where "not noted" (null) is different from 0. Click the selected value again to clear it.
export function ScaleSelect({ label, value, onChange, helper }: ScaleSelectProps) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {label}
        {value === null ? ' (not noted)' : ''}
      </Typography>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={value}
        onChange={(_, v: number | null) => onChange(v)}
        aria-label={label}
        sx={{ flexWrap: 'wrap' }}
      >
        {Array.from({ length: 11 }, (_, i) => (
          <ToggleButton key={i} value={i} sx={{ px: 1.1, minWidth: 34 }}>
            {i}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {helper && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
          {helper}
        </Typography>
      )}
    </Box>
  );
}
