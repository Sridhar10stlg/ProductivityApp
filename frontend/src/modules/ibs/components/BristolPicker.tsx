import { useState } from 'react';
import { Box, ButtonBase, Chip, Tooltip, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useGetReferenceQuery } from '../store/ibsApi';
import { BristolGlyph } from './BristolGlyph';
import { BAND_LABEL, BRISTOL_STYLE } from '../utils/ibsStyle';
import type { BristolType } from '../types/ibs.types';

interface BristolPickerProps {
  value: number | null;
  onChange: (type: number) => void;
}

function details(t: BristolType) {
  return `${t.description}. ${t.meaning}. Transit about ${t.transitHours} h (approximate).`;
}

// A visual 1-7 selector. Each type has a drawing, its number, its name and a band colour; the selected one is
// marked with a thick outline AND a check mark. The full description shows on hover or focus (and under the
// picker, which also works on touch screens).
export function BristolPicker({ value, onChange }: BristolPickerProps) {
  const { data: reference } = useGetReferenceQuery();
  const [focused, setFocused] = useState<number | null>(null);
  const types = reference?.bristol ?? [];

  const shown = types.find((t) => t.number === (focused ?? value));

  return (
    <Box>
      <Box role="radiogroup" aria-label="Bristol stool type" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {types.map((t) => {
          const selected = value === t.number;
          const style = BRISTOL_STYLE[t.number];
          return (
            <Tooltip key={t.number} title={details(t)} arrow placement="top">
              <ButtonBase
                role="radio"
                aria-checked={selected}
                aria-label={`Type ${t.number}: ${t.name}. ${t.description}`}
                onClick={() => onChange(t.number)}
                onMouseEnter={() => setFocused(t.number)}
                onMouseLeave={() => setFocused(null)}
                onFocus={() => setFocused(t.number)}
                onBlur={() => setFocused(null)}
                sx={{
                  position: 'relative',
                  width: 92,
                  px: 0.5,
                  py: 1,
                  flexDirection: 'column',
                  gap: 0.25,
                  borderRadius: 2,
                  border: selected ? '3px solid' : '1px solid',
                  borderColor: selected ? 'text.primary' : 'divider',
                  borderBottom: `5px solid ${style.color}`,
                  bgcolor: selected ? 'action.selected' : 'background.paper',
                  '&:focus-visible': { outline: '3px solid #1976d2', outlineOffset: 2 },
                }}
              >
                {selected && (
                  <CheckCircleIcon sx={{ position: 'absolute', top: 2, right: 2, fontSize: 18, color: 'text.primary' }} />
                )}
                <BristolGlyph type={t.number} width={56} />
                <Box
                  sx={{
                    px: 1,
                    borderRadius: 1,
                    bgcolor: style.color,
                    color: style.text,
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    lineHeight: 1.5,
                  }}
                >
                  {t.number}
                </Box>
                <Typography variant="caption" sx={{ lineHeight: 1.15, textAlign: 'center' }}>
                  {t.name}
                </Typography>
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>

      <Box sx={{ minHeight: 44, mt: 1 }}>
        {shown ? (
          <Typography variant="body2">
            <strong>Type {shown.number}, {shown.name}.</strong> {shown.description}. <em>{shown.meaning}.</em>{' '}
            <Typography component="span" variant="caption" color="text.secondary">
              Transit about {shown.transitHours} h (an approximate average).
            </Typography>
          </Typography>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Pick the type that looks closest. Hover or tap a type to read its description.
          </Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {(['CONSTIPATED', 'HEALTHY', 'WATCH', 'LOOSE'] as const).map((band) => (
          <Chip key={band} size="small" variant="outlined" label={BAND_LABEL[band]} />
        ))}
      </Box>
    </Box>
  );
}
